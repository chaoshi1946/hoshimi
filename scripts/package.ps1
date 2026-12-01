param(
  [string]$Output = "",
  [switch]$NoZip
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
if (-not $Output) { $Output = Join-Path $root "dist\Hoshimi" }
$Output = [IO.Path]::GetFullPath($Output)

$expectedParent = [IO.Path]::GetFullPath((Join-Path $root "dist"))
if (-not $Output.StartsWith($expectedParent, [StringComparison]::OrdinalIgnoreCase)) {
  throw "Output must stay inside $expectedParent (got $Output)"
}

if (Test-Path $Output) { Remove-Item -LiteralPath $Output -Recurse -Force }
New-Item -ItemType Directory -Force -Path $Output | Out-Null

$include = @(
  "Hoshimi.exe",
  "hoshimi.ico",
  "package.json",
  "server.js",
  "README.md",
  "start-debug.bat",
  "启动星见.vbs",
  "停止星见.bat"
)
foreach ($item in $include) {
  $source = Join-Path $root $item
  if (Test-Path $source) { Copy-Item -LiteralPath $source -Destination $Output -Force }
}
foreach ($required in @("Hoshimi.exe", "hoshimi.ico")) {
  if (-not (Test-Path (Join-Path $Output $required))) {
    throw "Missing $required. Run 'npm run build:host' first, or copy it from an installed release."
  }
}
Get-ChildItem -LiteralPath $root -File |
  Where-Object { $_.Extension -in @(".bat", ".vbs") } |
  ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $Output -Force }
foreach ($dir in @("public", "src", "runtime", "tools")) {
  $source = Join-Path $root $dir
  if (-not (Test-Path $source)) { throw "Missing required directory: $dir" }
  Copy-Item -LiteralPath $source -Destination $Output -Recurse -Force
}
if (-not (Test-Path (Join-Path $Output "runtime\node.exe"))) {
  throw "Missing runtime\node.exe. Run 'npm run prepare:runtime' first."
}

# Keep user data out of releases; the host creates data/ on first run.
$data = Join-Path $Output "data"
if (Test-Path $data) { Remove-Item -LiteralPath $data -Recurse -Force }

Write-Output "Package directory: $Output"
if (-not $NoZip) {
  $zip = Join-Path (Split-Path $Output -Parent) "Hoshimi-portable.zip"
  if (Test-Path $zip) { Remove-Item -LiteralPath $zip -Force }
  Compress-Archive -Path (Join-Path $Output "*") -DestinationPath $zip -CompressionLevel Optimal
  Write-Output "Archive: $zip"
}
