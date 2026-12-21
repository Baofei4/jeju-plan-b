# 영상\음성 의 mp3·자막(srt)을 발표 슬라이드(docs\발표_2분20초.html)가 쓰는 곳으로 옮겨요.
#   docs\발표음성\01.mp3 … 10.mp3  와  docs\발표음성\timing.js (문장별 시작·끝 시각)
#   음성만들기.ps1 이 끝날 때 이 파일도 자동으로 실행돼요.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$src = Join-Path $PSScriptRoot '음성'
$dst = Join-Path (Split-Path $PSScriptRoot -Parent) 'docs\발표음성'
New-Item -ItemType Directory -Force $dst | Out-Null
$list = @()
foreach ($srt in (Get-ChildItem $src -Filter '*.srt' | Sort-Object Name)) {
  $no = $srt.Name.Substring(0, 2)
  Copy-Item ($srt.FullName -replace '\.srt$', '.mp3') (Join-Path $dst "$no.mp3") -Force
  $cues = @()
  $blocks = ([IO.File]::ReadAllText($srt.FullName, [Text.Encoding]::UTF8) -replace "`r", '') -split "`n`n"
  foreach ($b in $blocks) {
    $m = [regex]::Match($b, '(\d+):(\d+):(\d+),(\d+) --> (\d+):(\d+):(\d+),(\d+)\n([\s\S]+)')
    if (-not $m.Success) { continue }
    $g = $m.Groups
    $t0 = [int]$g[1].Value*3600 + [int]$g[2].Value*60 + [int]$g[3].Value + [int]$g[4].Value/1000
    $t1 = [int]$g[5].Value*3600 + [int]$g[6].Value*60 + [int]$g[7].Value + [int]$g[8].Value/1000
    $cues += ,@([math]::Round($t0, 3), [math]::Round($t1, 3), ($g[9].Value -replace '\s+', ' ').Trim())
  }
  $list += [pscustomobject]@{ no = $no; name = $srt.BaseName; file = "발표음성/$no.mp3"; cues = $cues }
}
$json = ConvertTo-Json -InputObject $list -Depth 5 -Compress
$js = "// 자동으로 만든 파일이에요. 고치지 말고 영상\슬라이드에맞추기.ps1 을 다시 실행하세요.`nwindow.NARRATION = $json;`n"
[IO.File]::WriteAllText((Join-Path $dst 'timing.js'), $js, (New-Object Text.UTF8Encoding $false))
Write-Output "슬라이드용 음성 $($list.Count)개와 timing.js 를 docs\발표음성 에 저장했어요."
