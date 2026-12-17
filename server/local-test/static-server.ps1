# 제주 플랜B 화면을 내 컴퓨터에서 여는 간단한 서버 (http://127.0.0.1:8767/app/mobile.html)
# docs 폴더를 그대로 보여 줍니다. 내 컴퓨터(127.0.0.1)에서만 열립니다.
param([int]$Port = 8767)
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\docs'))
$l = New-Object Net.HttpListener; $l.Prefixes.Add("http://127.0.0.1:$Port/"); $l.Start()
$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8';
  '.md' = 'text/plain; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.svg' = 'image/svg+xml' }
while ($l.IsListening) {
  $c = $l.GetContext()
  try {
    $rel = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath.TrimStart('/'))
    if ($rel -eq '' -or $rel.EndsWith('/')) { $rel += 'index.html' }
    $f = [IO.Path]::GetFullPath((Join-Path $root $rel))
    if (-not $f.StartsWith($root) -or -not (Test-Path $f -PathType Leaf)) { $c.Response.StatusCode = 404; $c.Response.Close(); continue }
    $b = [IO.File]::ReadAllBytes($f); $ext = [IO.Path]::GetExtension($f).ToLower()
    $c.Response.ContentType = $(if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' })
    $c.Response.Headers['Cache-Control'] = 'no-store'
    $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close()
  } catch { try { $c.Response.Close() } catch {} }
}
