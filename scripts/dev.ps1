param(
  [int]$Port = 0
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $root

$runtimeNode = Join-Path $root "runtime\node.exe"
if (Test-Path $runtimeNode) {
  $node = $runtimeNode
} else {
  $command = Get-Command node.exe -ErrorAction SilentlyContinue
  if (-not $command) {
    throw "没有找到 Node.js 20+。请安装 Node.js，或把 runtime\node.exe 放回项目目录。"
  }
  $node = $command.Source
}

$version = & $node --version
if ($version -notmatch '^v(2[0-9]|[3-9][0-9])\.') {
  Write-Warning "当前 Node 版本是 $version，建议使用 Node.js 20 或更高版本。"
}

$arguments = @("server.js", "--no-open")
if ($Port -gt 0) {
  $arguments += "--port=$Port"
}

& $node @arguments
