param([string]$Name)
$root = Join-Path $PSScriptRoot '.'
agent-browser --session faip-review screenshot --full (Join-Path $root "screenshots/$Name.png")
agent-browser --session faip-review snapshot -i -u | Out-File (Join-Path $root "snapshots/$Name.txt") -Encoding utf8
agent-browser --session faip-review get url | Out-File (Join-Path $root "snapshots/$Name.url.txt") -Encoding utf8
agent-browser --session faip-review get text body | Out-File (Join-Path $root "snapshots/$Name.body.txt") -Encoding utf8
