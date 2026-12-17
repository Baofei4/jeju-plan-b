# AI 역할을 맡은 하위 에이전트가 쓰는 스크립트: 다음 요청이 올 때까지 기다렸다가 내용을 보여 줍니다.
#
# 출력
#   REQUEST_ID: <번호>
#   ANSWER_FILE: <답을 쓸 파일 경로>
#   REQUEST_JSON:
#   {화면이 보낸 요청}
# 기다리는 동안 요청이 없으면 IDLE, queue\STOP 파일이 있으면 STOP 을 출력합니다.
param([int]$TimeoutSec = 540)
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$q = Join-Path $PSScriptRoot 'queue'
New-Item -ItemType Directory -Force $q | Out-Null
$hb = Join-Path $q 'agent.heartbeat'
$deadline = (Get-Date).AddSeconds($TimeoutSec)
while ((Get-Date) -lt $deadline) {
  [IO.File]::WriteAllText($hb, (Get-Date -Format o))      # 테스트 서버에 '하위 에이전트가 있음'을 알림
  if (Test-Path (Join-Path $q 'STOP')) { 'STOP'; exit }
  $next = Get-ChildItem $q -Filter 'req-*.json' -File | Sort-Object Name | Where-Object {
    $id = $_.BaseName.Substring(4)
    -not (Test-Path (Join-Path $q "res-$id.json")) -and -not (Test-Path (Join-Path $q "req-$id.taken"))
  } | Select-Object -First 1
  if ($next) {
    $id = $next.BaseName.Substring(4)
    [IO.File]::WriteAllText((Join-Path $q "req-$id.taken"), (Get-Date -Format o))
    "REQUEST_ID: $id"
    "ANSWER_FILE: " + (Join-Path $q "res-$id.json")
    'REQUEST_JSON:'
    [IO.File]::ReadAllText($next.FullName, [Text.Encoding]::UTF8)
    exit
  }
  Start-Sleep -Milliseconds 300
}
'IDLE'
