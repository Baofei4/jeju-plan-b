# 전체대본.txt 를 고친 뒤 실행하면, 글이 바뀐 장의 음성만 다시 만들어요.
#   실행: powershell -ExecutionPolicy Bypass -File "영상\음성만들기.ps1"
#   [01_인사] 처럼 대괄호 줄이 장 이름(파일 이름)이고, 그 아래 글이 읽을 문장이에요.
#   대괄호 줄은 지우거나 이름을 바꾸지 마세요.
param([string]$Voice = 'ko-KR-HyunsuMultilingualNeural')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$utf8 = New-Object Text.UTF8Encoding $false
$py  = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'
$src = Join-Path $PSScriptRoot '대본'
$out = Join-Path $PSScriptRoot '음성'
New-Item -ItemType Directory -Force $out | Out-Null

$all = [IO.File]::ReadAllText((Join-Path $src '전체대본.txt'), [Text.Encoding]::UTF8)
$parts = [regex]::Matches($all, '(?ms)^\[([^\]\r\n]+)\]\s*\r?\n(.*?)(?=^\[|\z)')
if ($parts.Count -eq 0) { throw '전체대본.txt 에서 [장 이름] 줄을 찾지 못했어요.' }

$changed = 0
foreach ($m in $parts) {
  $name = $m.Groups[1].Value.Trim()
  $text = ($m.Groups[2].Value -replace '\s+', ' ').Trim()
  if (-not $text) { Write-Output "$name : 글이 비어 있어 건너뜀"; continue }
  $txt = Join-Path $src "$name.txt"; $mp3 = Join-Path $out "$name.mp3"
  $old = if (Test-Path $txt) { [IO.File]::ReadAllText($txt, [Text.Encoding]::UTF8).Trim() } else { '' }
  if ($old -eq $text -and (Test-Path $mp3)) { continue }
  [IO.File]::WriteAllText($txt, $text, $utf8)
  & $py -m edge_tts --voice $Voice -f $txt --write-media $mp3 --write-subtitles (Join-Path $out "$name.srt") 2>&1 | Out-Null
  Write-Output ('{0} : 다시 만듦 (약 {1:N1}초)' -f $name, ((Get-Item $mp3).Length / 6000))
  $changed++
}
if ($changed -eq 0) { Write-Output '바뀐 장이 없어요. 음성은 그대로예요.' } else { Write-Output "모두 $changed 개 장을 다시 만들었어요." }
# 발표 슬라이드(음성과 함께 재생)가 쓰는 음성·시간표도 함께 맞춰요.
if ($changed -gt 0) { & (Join-Path $PSScriptRoot '슬라이드에맞추기.ps1') }
