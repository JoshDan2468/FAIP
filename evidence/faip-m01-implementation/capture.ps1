param([string]$Name)
$evidenceDirectory = $PSScriptRoot
agent-browser --session faip-m01-impl screenshot --full (Join-Path $evidenceDirectory "$Name.png")
agent-browser --session faip-m01-impl snapshot -i -u | Out-File (Join-Path $evidenceDirectory "$Name.actions.txt") -Encoding utf8
agent-browser --session faip-m01-impl get url | Out-File (Join-Path $evidenceDirectory "$Name.url.txt") -Encoding utf8
