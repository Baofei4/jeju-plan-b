# 제주 플랜B 내 컴퓨터용 테스트 서버: 화면 + 가입·로그인 + 내 기록 (http://127.0.0.1:8770/app/mobile.html)
#
# 하는 일
#   1) docs 폴더의 화면 파일을 그대로 보여 줍니다 (static-server.ps1 과 같음).
#   2) /api/... 로 가입, 로그인, 로그아웃, 추천 기록 저장·목록·열기·지우기를 처리합니다.
#
# 저장 파일 (GitHub에 올리지 않음: .gitignore 의 server/local-test/data/)
#   data\users.json   가입자. 비밀번호는 PBKDF2-SHA256 해시와 salt만 저장하고, 원래 비밀번호는 어디에도 남기지 않습니다.
#   data\records.json 추천 기록. 기록마다 userId가 있고, 서버는 로그인 토큰으로 찾은 사람의 기록만 돌려줍니다.
#
# 로그인 토큰은 이 서버의 메모리에만 있습니다. 서버를 다시 켜면 다시 로그인해야 합니다.
# 내 컴퓨터(127.0.0.1)에서만 열립니다. 실제로 인터넷에 올릴 때는 HTTPS가 꼭 있어야 합니다.
#
# 실행: powershell -NoProfile -ExecutionPolicy Bypass -File server\local-test\app-server.ps1
param([int]$Port = 8770)
$ErrorActionPreference = 'Stop'

$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\docs'))
$dataDir = Join-Path $PSScriptRoot 'data'
New-Item -ItemType Directory -Force $dataDir | Out-Null
$usersFile = Join-Path $dataDir 'users.json'
$recordsFile = Join-Path $dataDir 'records.json'
$utf8 = New-Object Text.UTF8Encoding $false

$ITER = 100000            # 해시 반복 횟수
$SESSION_HOURS = 12       # 로그인 유지 시간
$MAX_RECORDS = 100        # 한 사람당 보관하는 기록 수 (넘으면 가장 오래된 것부터 지움)
$MAX_BODY = 32768         # 요청 크기 한도 (바이트)
$WEATHERS = @('비', '강풍', '안개', '폭염', '폭설', '황사', '태풍')
$COMPANIONS = @('', '혼자', '커플', '아이', '부모님', '단체')

# ---------- 파일 읽기·쓰기 ----------
function Read-Store([string]$path, [string]$key) {
  if (-not (Test-Path $path)) { return New-Object Collections.ArrayList }
  $obj = [IO.File]::ReadAllText($path, $utf8) | ConvertFrom-Json
  $list = New-Object Collections.ArrayList
  foreach ($x in @($obj.$key)) { if ($null -ne $x) { [void]$list.Add($x) } }
  return , $list
}
function Save-Store([string]$path, [string]$key, $list) {
  $json = ConvertTo-Json -InputObject @{ $key = @($list) } -Depth 8 -Compress
  $tmp = "$path.tmp"
  [IO.File]::WriteAllText($tmp, $json, $utf8)
  Move-Item -Force $tmp $path   # 다 쓴 다음에 바꿔 끼워서, 쓰다 멈춰도 파일이 깨지지 않게
}
$users = Read-Store $usersFile 'users'
$records = Read-Store $recordsFile 'records'

# ---------- 암호 ----------
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
function New-Bytes([int]$n) { $b = New-Object byte[] $n; $rng.GetBytes($b); return , $b }
function New-Id([string]$prefix) { $prefix + (([BitConverter]::ToString((New-Bytes 6))) -replace '-', '').ToLower() }
function Get-Hash([string]$pw, [byte[]]$salt, [int]$iter) {
  $k = [Security.Cryptography.Rfc2898DeriveBytes]::new($pw, $salt, $iter, [Security.Cryptography.HashAlgorithmName]::SHA256)
  try { return , $k.GetBytes(32) } finally { $k.Dispose() }
}
function Test-Same([byte[]]$a, [byte[]]$b) {   # 걸리는 시간으로 값을 짐작하지 못하게 끝까지 비교해요
  if ($a.Length -ne $b.Length) { return $false }
  $d = 0; for ($i = 0; $i -lt $a.Length; $i++) { $d = $d -bor ($a[$i] -bxor $b[$i]) }
  return $d -eq 0
}
$dummySalt = New-Bytes 16

# ---------- 로그인 상태 (메모리) ----------
$sessions = @{}   # token -> @{ uid; exp }
$fails = @{}      # username -> @{ n; until }   비밀번호 5번 틀리면 1분 쉬어요
function New-Session([string]$uid) {
  $tok = [Convert]::ToBase64String((New-Bytes 32)).TrimEnd('=').Replace('+', '-').Replace('/', '_')
  $sessions[$tok] = @{ uid = $uid; exp = (Get-Date).AddHours($SESSION_HOURS) }
  return $tok
}
function Get-Uid($req) {
  $h = $req.Headers['Authorization']
  if (-not $h -or -not $h.StartsWith('Bearer ')) { return $null }
  $tok = $h.Substring(7)
  $s = $sessions[$tok]
  if (-not $s) { return $null }
  if ($s.exp -lt (Get-Date)) { $sessions.Remove($tok); return $null }
  return $s.uid
}

# ---------- 응답 ----------
function Send-Json($ctx, [int]$code, $obj) {
  try {
    $b = $utf8.GetBytes((ConvertTo-Json -InputObject $obj -Depth 8 -Compress))
    $ctx.Response.StatusCode = $code
    $ctx.Response.ContentType = 'application/json; charset=utf-8'
    $ctx.Response.Headers['Cache-Control'] = 'no-store'
    $ctx.Response.OutputStream.Write($b, 0, $b.Length); $ctx.Response.Close()
  } catch { try { $ctx.Response.Close() } catch {} }
}
function Send-Err($ctx, [int]$code, [string]$err) { Send-Json $ctx $code @{ ok = $false; error = $err } }
function Read-Body($req) {
  if ($req.ContentLength64 -gt $MAX_BODY) { throw 'too_big' }
  $sr = New-Object IO.StreamReader($req.InputStream, $utf8)
  $txt = $sr.ReadToEnd(); $sr.Close()
  if ($txt.Length -gt $MAX_BODY) { throw 'too_big' }
  if (-not $txt) { return $null }
  return ($txt | ConvertFrom-Json)
}
function Now-Iso { (Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz') }

# ---------- 기록 검사: 정해진 모양과 값만 받아요 ----------
function Str($v, [int]$max) { if ($v -is [string] -and $v.Length -le $max) { return $v }; return $null }
function Get-CleanRecord($b) {
  if ($null -eq $b) { return $null }
  $lang = Str $b.lang 2; if ($lang -notin @('ko', 'en')) { return $null }
  $mode = Str $b.mode 3; if ($mode -notin @('car', 'bus')) { return $null }
  $w = Str $b.weather 4; if ($w -notin $WEATHERS) { return $null }
  $c = $b.companion; if ($null -eq $c) { $c = '' }; $c = Str $c 4; if ($c -notin $COMPANIONS) { return $null }
  $oid = Str $b.origin.id 4; if ($oid -notmatch '^(o\d{1,3}|here)$') { return $null }
  if ($oid -eq 'here') { $oname = '지금 위치' } else { $oname = Str $b.origin.name 60; if (-not $oname) { return $null } }
  $picks = @($b.picks)
  if ($picks.Count -lt 1 -or $picks.Count -gt 8) { return $null }
  $cp = @()
  foreach ($p in $picks) {
    $xid = Str $p.id 4; $pn = Str $p.name 60; $pm = $p.min
    if ($xid -notmatch '^p\d{1,3}$' -or -not $pn -or -not ($pm -is [int] -or $pm -is [long]) -or $pm -lt 0 -or $pm -gt 600) { return $null }
    $cp += [ordered]@{ id = $xid; name = $pn; min = [int]$pm }
  }
  $plan = $null
  if ($null -ne $b.plan) {
    $pl = @($b.plan)
    if ($pl.Count -gt 4) { return $null }
    foreach ($id in $pl) { if ((Str $id 4) -notmatch '^p\d{1,3}$') { return $null } }
    if ($pl.Count -ge 2) { $plan = @($pl | Select-Object -Unique) }
  }
  return [ordered]@{ lang = $lang; mode = $mode; origin = [ordered]@{ id = $oid; name = $oname }; weather = $w; companion = $c; picks = $cp; plan = $plan }
}
function Get-Summary($r) {
  [ordered]@{ id = $r.id; createdAt = $r.createdAt; updatedAt = $r.updatedAt; origin = $r.origin; weather = $r.weather; companion = $r.companion; mode = $r.mode
    count = @($r.picks).Count; planCount = $(if ($r.plan) { @($r.plan).Count } else { 0 }) }
}
function Find-Mine([string]$uid, [string]$id) { foreach ($r in $records) { if ($r.id -eq $id -and $r.userId -eq $uid) { return $r } }; return $null }

# ---------- API ----------
function Invoke-Api($ctx, [string]$path, [string]$method) {
  $req = $ctx.Request
  if ($method -ne 'GET' -and $method -ne 'DELETE' -and -not ($req.ContentType -like 'application/json*')) { return Send-Err $ctx 415 'json_only' }

  if ($path -eq '/api/health' -and $method -eq 'GET') { return Send-Json $ctx 200 @{ ok = $true } }

  if (($path -eq '/api/signup' -or $path -eq '/api/login') -and $method -eq 'POST') {
    $b = Read-Body $req
    $un = Str $b.username 20; $pw = Str $b.password 64
    if (-not $un -or $un -notmatch '^[a-z0-9_]{4,20}$') { return Send-Err $ctx 400 'bad_username' }
    if (-not $pw -or $pw.Length -lt 8) { return Send-Err $ctx 400 'bad_password' }
    $u = $null; foreach ($x in $users) { if ($x.username -eq $un) { $u = $x; break } }

    if ($path -eq '/api/signup') {
      if ($u) { return Send-Err $ctx 409 'taken' }
      $salt = New-Bytes 16
      $u = [pscustomobject][ordered]@{ id = (New-Id 'u_'); username = $un; passwordHash = [Convert]::ToBase64String((Get-Hash $pw $salt $ITER))
        salt = [Convert]::ToBase64String($salt); iterations = $ITER; createdAt = (Now-Iso) }
      [void]$users.Add($u); Save-Store $usersFile 'users' $users
      Write-Host "$(Get-Date -Format HH:mm:ss) 가입: $un"
      return Send-Json $ctx 200 @{ ok = $true; token = (New-Session $u.id); username = $un }
    }

    $f = $fails[$un]
    if ($f -and $f.until -gt (Get-Date)) { return Send-Err $ctx 429 'locked' }
    if ($u) { $good = Test-Same (Get-Hash $pw ([Convert]::FromBase64String($u.salt)) ([int]$u.iterations)) ([Convert]::FromBase64String($u.passwordHash)) }
    else { [void](Get-Hash $pw $dummySalt $ITER); $good = $false }   # 없는 아이디도 같은 시간이 걸리게
    if (-not $good) {
      if (-not $f) { $f = @{ n = 0; until = (Get-Date) }; $fails[$un] = $f }
      $f.n++; if ($f.n -ge 5) { $f.n = 0; $f.until = (Get-Date).AddMinutes(1) }
      return Send-Err $ctx 401 'wrong'   # 아이디가 없는지 비밀번호가 틀렸는지는 알려 주지 않아요
    }
    $fails.Remove($un)
    Write-Host "$(Get-Date -Format HH:mm:ss) 로그인: $un"
    return Send-Json $ctx 200 @{ ok = $true; token = (New-Session $u.id); username = $un }
  }

  # 여기부터는 로그인해야 해요
  $uid = Get-Uid $req
  if (-not $uid) { return Send-Err $ctx 401 'login' }

  if ($path -eq '/api/logout' -and $method -eq 'POST') {
    $sessions.Remove($req.Headers['Authorization'].Substring(7)); return Send-Json $ctx 200 @{ ok = $true }
  }
  if ($path -eq '/api/me' -and $method -eq 'GET') {
    $name = ($users | Where-Object { $_.id -eq $uid } | Select-Object -First 1).username
    return Send-Json $ctx 200 @{ ok = $true; username = $name }
  }

  if ($path -eq '/api/records') {
    if ($method -eq 'GET') {
      $mine = @($records | Where-Object { $_.userId -eq $uid } | Sort-Object createdAt -Descending | ForEach-Object { Get-Summary $_ })
      return Send-Json $ctx 200 @{ ok = $true; records = $mine }
    }
    if ($method -eq 'POST') {
      $clean = Get-CleanRecord (Read-Body $req)
      if (-not $clean) { return Send-Err $ctx 400 'bad_record' }
      $now = Now-Iso
      $r = [ordered]@{ id = (New-Id 'r_'); userId = $uid; createdAt = $now; updatedAt = $now }
      foreach ($k in $clean.Keys) { $r[$k] = $clean[$k] }
      [void]$records.Add([pscustomobject]$r)
      $mine = @($records | Where-Object { $_.userId -eq $uid } | Sort-Object createdAt)
      if ($mine.Count -gt $MAX_RECORDS) { foreach ($old in $mine[0..($mine.Count - $MAX_RECORDS - 1)]) { $records.Remove($old) } }
      Save-Store $recordsFile 'records' $records
      return Send-Json $ctx 200 @{ ok = $true; id = $r.id }
    }
    return Send-Err $ctx 405 'method'
  }

  if ($path -match '^/api/records/(r_[0-9a-f]{12})$') {
    $r = Find-Mine $uid $Matches[1]
    if (-not $r) { return Send-Err $ctx 404 'not_found' }   # 다른 사람의 기록도 '없음'으로 답해요
    if ($method -eq 'GET') {
      $out = [ordered]@{}; foreach ($p in $r.PSObject.Properties) { if ($p.Name -ne 'userId') { $out[$p.Name] = $p.Value } }
      return Send-Json $ctx 200 @{ ok = $true; record = $out }
    }
    if ($method -eq 'PUT') {
      $clean = Get-CleanRecord (Read-Body $req)
      if (-not $clean) { return Send-Err $ctx 400 'bad_record' }
      $i = $records.IndexOf($r)
      $n = [ordered]@{ id = $r.id; userId = $uid; createdAt = $r.createdAt; updatedAt = (Now-Iso) }
      foreach ($k in $clean.Keys) { $n[$k] = $clean[$k] }
      $records[$i] = [pscustomobject]$n
      Save-Store $recordsFile 'records' $records
      return Send-Json $ctx 200 @{ ok = $true; id = $r.id }
    }
    if ($method -eq 'DELETE') {
      $records.Remove($r); Save-Store $recordsFile 'records' $records
      return Send-Json $ctx 200 @{ ok = $true }
    }
    return Send-Err $ctx 405 'method'
  }
  return Send-Err $ctx 404 'no_api'
}

# ---------- 서버 ----------
$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8';
  '.md' = 'text/plain; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.svg' = 'image/svg+xml'; '.mp4' = 'video/mp4'; '.mp3' = 'audio/mpeg' }
$l = New-Object Net.HttpListener; $l.Prefixes.Add("http://127.0.0.1:$Port/"); $l.Start()
Write-Host "테스트 서버 시작: http://127.0.0.1:$Port/app/mobile.html  (가입자 $($users.Count)명, 기록 $($records.Count)건)"
while ($l.IsListening) {
  $c = $l.GetContext()
  try {
    $path = $c.Request.Url.AbsolutePath
    if ($path.StartsWith('/api/')) {
      try { Invoke-Api $c $path $c.Request.HttpMethod }
      catch { if ($_.Exception.Message -eq 'too_big') { Send-Err $c 413 'too_big' } else { Write-Host "API 오류: $($_.Exception.Message)"; Send-Err $c 500 'server' } }
      continue
    }
    $rel = [Uri]::UnescapeDataString($path.TrimStart('/'))
    if ($rel -eq '' -or $rel.EndsWith('/')) { $rel += 'index.html' }
    $f = [IO.Path]::GetFullPath((Join-Path $root $rel))
    if (-not $f.StartsWith($root) -or -not (Test-Path $f -PathType Leaf)) { $c.Response.StatusCode = 404; $c.Response.Close(); continue }
    $ext = [IO.Path]::GetExtension($f).ToLower()
    $c.Response.ContentType = $(if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' })
    $c.Response.Headers['Cache-Control'] = 'no-store'
    if ($ext -eq '.mp4' -or $ext -eq '.mp3') {
      # 영상·소리는 1MB씩 잘라 보냄: 브라우저가 조금씩 받아 가도 서버가 멈추지 않게
      $fs = [IO.File]::OpenRead($f); $len = $fs.Length; $start = 0
      $m = [regex]::Match([string]$c.Request.Headers['Range'], 'bytes=(\d+)-(\d*)')
      if ($m.Success) { $start = [long]$m.Groups[1].Value }
      $end = [Math]::Min($len - 1, $start + 1048575)
      if ($m.Success -and $m.Groups[2].Value) { $end = [Math]::Min($end, [long]$m.Groups[2].Value) }
      $n = [int]($end - $start + 1); $b = New-Object byte[] $n
      $fs.Position = $start; [void]$fs.Read($b, 0, $n); $fs.Close()
      $c.Response.StatusCode = 206
      $c.Response.Headers['Accept-Ranges'] = 'bytes'
      $c.Response.Headers['Content-Range'] = "bytes $start-$end/$len"
      $c.Response.ContentLength64 = $n
      $c.Response.OutputStream.Write($b, 0, $n); $c.Response.Close()
      continue
    }
    $b = [IO.File]::ReadAllBytes($f)
    $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close()
  } catch { try { $c.Response.Close() } catch {} }
}
