param(
  [string]$NodePath = ""
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$runtime = Join-Path $root "runtime"
$target = Join-Path $runtime "node.exe"

if (Test-Path $target) {
  $version = & $target --version
  Write-Output "runtime already exists: $target ($version)"
  exit 0
}

if (-not $NodePath) {
  $command = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($command) { $NodePath = $command.Source }
}
if (-not $NodePath) {
  throw "node.exe not found. Install Node.js 20+, or pass -NodePath <path to node.exe>."
}

$NodePath = (Resolve-Path $NodePath).Path
$version = & $NodePath --version
if ($version -notmatch '^v(2[0-9]|[3-9][0-9])\.') {
  Write-Warning "Node version is $version; Node.js 20+ is recommended."
}

New-Item -ItemType Directory -Force -Path $runtime | Out-Null
Copy-Item -LiteralPath $NodePath -Destination $target -Force
Write-Output "Copied $version to $target"
