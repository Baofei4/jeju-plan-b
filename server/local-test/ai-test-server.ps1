# 제주 플랜B 내 컴퓨터용 AI 테스트 서버 (http://127.0.0.1:8768/api/reason)
#
# 하는 일
#   화면(ai.js)이 보낸 요청을 queue\req-<번호>.json 으로 저장하고,
#   AI 역할을 맡은 하위 에이전트가 queue\res-<번호>.json 에 답을 쓰면 그 답을 화면에 돌려줍니다.
#   하위 에이전트가 없거나 시간 안에 답이 없으면 오류를 돌려주고, 화면은 미리 써 둔 문장을 보여 줍니다.
#
# 실행: powershell -NoProfile -ExecutionPolicy Bypass -File server\local-test\ai-test-server.ps1
# API 키를 쓰지 않습니다. 내 컴퓨터(127.0.0.1)에서만 열립니다.
param(
  [int]$Port = 8768,
  [int]$WaitSec = 115,          # 화면의 timeoutMs(120초)보다 조금 짧게
  [int]$AgentStaleSec = 150     # 하위 에이전트 신호가 이보다 오래되면 바로 '없음'으로 답함
)
$ErrorActionPreference = 'Stop'
$q = Join-Path $PSScriptRoot 'queue'
$done = Join-Path $q 'done'
New-Item -ItemType Directory -Force $q, $done | Out-Null
$utf8 = New-Object Text.UTF8Encoding $false
$log = Join-Path $q 'server.log'
function Write-Log([string]$m) { $line = (Get-Date -Format 'HH:mm:ss') + ' ' + $m; Add-Content -Path $log -Value $line -Encoding UTF8; $line }

# 지난번에 남은 요청은 치워 둡니다 (하위 에이전트가 옛 요청에 답하지 않게)
Get-ChildItem $q -File | Where-Object { $_.Name -match '^(req|res)-' } | Move-Item -Destination $done -Force

$allowed = @('http://127.0.0.1:8767', 'http://localhost:8767')
$l = New-Object Net.HttpListener
$l.Prefixes.Add("http://127.0.0.1:$Port/")
$l.Start()
Write-Log "AI 테스트 서버 시작: http://127.0.0.1:$Port/api/reason"
$n = 0

function Send-Json($ctx, [int]$code, [string]$json) {
  try {
    $b = $utf8.GetBytes($json)
    $ctx.Response.StatusCode = $code
    $ctx.Response.ContentType = 'application/json; charset=utf-8'
    $ctx.Response.OutputStream.Write($b, 0, $b.Length)
    $ctx.Response.Close()
  } catch { Write-Log "답을 보내지 못함 (화면이 이미 기다리기를 멈춤): $($_.Exception.Message)" | Out-Null }
}
function Test-AgentAlive {
  $hb = Join-Path $q 'agent.heartbeat'
  if (-not (Test-Path $hb)) { return $false }
  return ((Get-Date) - (Get-Item $hb).LastWriteTime).TotalSeconds -lt $AgentStaleSec
}

while ($l.IsListening) {
  $ctx = $l.GetContext()
  try {
    $req = $ctx.Request; $origin = $req.Headers['Origin']; $path = $req.Url.AbsolutePath
    if ($allowed -contains $origin) {
      $ctx.Response.Headers['Access-Control-Allow-Origin'] = $origin
      $ctx.Response.Headers['Vary'] = 'Origin'
    }
    $ctx.Response.Headers['Access-Control-Allow-Methods'] = 'POST, GET, OPTIONS'
    $ctx.Response.Headers['Access-Control-Allow-Headers'] = 'Content-Type'

    if ($req.HttpMethod -eq 'OPTIONS') { $ctx.Response.StatusCode = 204; $ctx.Response.Close(); continue }
    if ($req.HttpMethod -eq 'GET' -and $path -eq '/health') {
      Send-Json $ctx 200 ('{"ok":true,"agent":' + ((Test-AgentAlive).ToString().ToLower()) + '}'); continue
    }
    if ($req.HttpMethod -ne 'POST' -or $path -ne '/api/reason') { Send-Json $ctx 404 '{"error":"not found"}'; continue }
    if (-not ($allowed -contains $origin)) { Send-Json $ctx 403 '{"error":"origin not allowed"}'; continue }

    $body = (New-Object IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)).ReadToEnd()
    try { $parsed = $body | ConvertFrom-Json } catch { Send-Json $ctx 400 '{"error":"bad json"}'; continue }
    if (-not $parsed.request -or @('recommend_reasons', 'half_day_plan', 'chat') -notcontains $parsed.request.task) { Send-Json $ctx 400 '{"error":"bad request"}'; continue }
    if (-not (Test-AgentAlive)) { Write-Log 'AI 역할 하위 에이전트가 없어 바로 실패로 답함' | Out-Null; Send-Json $ctx 503 '{"error":"no agent"}'; continue }

    $n++; $id = (Get-Date -Format 'HHmmss') + '-' + $n.ToString('000')
    $reqFile = Join-Path $q "req-$id.json"; $resFile = Join-Path $q "res-$id.json"
    [IO.File]::WriteAllText($reqFile, $body, $utf8)
    $o = $parsed.request.choice.origin
    Write-Log "요청 $id ($($parsed.request.task), $($parsed.request.lang), $($o.name), $($parsed.request.choice.weather.name)) → 하위 에이전트를 기다림" | Out-Null

    $deadline = (Get-Date).AddSeconds($WaitSec); $answer = $null; $start = Get-Date
    while ((Get-Date) -lt $deadline) {
      if (Test-Path $resFile) {
        try { $txt = [IO.File]::ReadAllText($resFile, [Text.Encoding]::UTF8); $null = $txt | ConvertFrom-Json; $answer = $txt; break } catch { }  # 쓰는 중이면 다음에 다시 읽음
      }
      Start-Sleep -Milliseconds 250
    }
    $sec = [int]((Get-Date) - $start).TotalSeconds
    if ($answer) { Write-Log "답 $id (${sec}초)" | Out-Null; Send-Json $ctx 200 $answer }
    else { Write-Log "시간 초과 $id (${sec}초)" | Out-Null; Send-Json $ctx 504 '{"error":"timeout"}' }
    Get-ChildItem $q -File | Where-Object { $_.Name -like "*-$id.*" } | Move-Item -Destination $done -Force
  } catch {
    Write-Log "오류: $($_.Exception.Message)" | Out-Null
    Send-Json $ctx 500 '{"error":"server error"}'
  }
}
