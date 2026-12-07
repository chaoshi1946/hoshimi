param(
  [string]$Output = "",
  [switch]$NoZip,
  [string]$Version = "4.3.3",
  [string]$ZipName = ""
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
if (-not $Output) { $Output = Join-Path $root "dist\Hoshimi-4.3.3-Desktop" }
$Output = [IO.Path]::GetFullPath($Output)

$expectedParent = [IO.Path]::GetFullPath((Join-Path $root "dist"))
if (-not $Output.StartsWith($expectedParent, [StringComparison]::OrdinalIgnoreCase)) {
  throw "Output must stay inside $expectedParent (got $Output)"
}

$electron = Join-Path $root "node_modules\electron\dist"
$electronExe = Join-Path $electron "electron.exe"
if (-not (Test-Path $electronExe)) {
  throw "Electron 44.7 runtime is missing. Run 'npm install electron@44.7.0' first."
}

if (Test-Path $Output) { Remove-Item -LiteralPath $Output -Recurse -Force }
New-Item -ItemType Directory -Force -Path $Output | Out-Null

Write-Output "Copying Electron runtime..."
Get-ChildItem -LiteralPath $electron -Force | Copy-Item -Destination $Output -Recurse -Force
if (-not (Test-Path (Join-Path $Output "electron.exe"))) {
  throw "Electron runtime copy failed."
}
Rename-Item -LiteralPath (Join-Path $Output "electron.exe") -NewName "Hoshimi.exe"

$fileVersion = $Version
if ($fileVersion -match '^\d+\.\d+$') { $fileVersion += '.0.0' }
elseif ($fileVersion -match '^\d+\.\d+\.\d+$') { $fileVersion += '.0' }
$rcedit = Join-Path $root "node_modules\rcedit\bin\rcedit-x64.exe"
$icon = Join-Path $root "hoshimi.ico"
if (Test-Path $rcedit) {
  & $rcedit (Join-Path $Output "Hoshimi.exe") `
    --set-icon $icon `
    --set-file-version $fileVersion `
    --set-product-version $fileVersion `
    --set-version-string "ProductName" "Hoshimi" `
    --set-version-string "FileDescription" "Hoshimi - Galgame Library" `
    --set-version-string "CompanyName" "Hoshimi" `
    --set-version-string "LegalCopyright" "Hoshimi" `
    --set-version-string "OriginalFilename" "Hoshimi.exe"
  if ($LASTEXITCODE -ne 0) { throw "rcedit failed with exit code $LASTEXITCODE" }
}

$resources = Join-Path $Output "resources"
$defaultApp = Join-Path $resources "default_app.asar"
if (Test-Path $defaultApp) { Remove-Item -LiteralPath $defaultApp -Force }

$app = Join-Path $resources "app"
New-Item -ItemType Directory -Force -Path $app | Out-Null
Copy-Item -LiteralPath (Join-Path $root "electron") -Destination $app -Recurse -Force
foreach ($item in @("server.js", "src", "public", "tools", "hoshimi.ico")) {
  $source = Join-Path $root $item
  if (-not (Test-Path $source)) { throw "Missing required item: $item" }
  Copy-Item -LiteralPath $source -Destination $app -Recurse -Force
}
foreach ($tool in @("tools\7zip\7z.exe", "tools\7zip\7z.dll", "tools\aria2\aria2c.exe")) {
  if (-not (Test-Path (Join-Path $app $tool))) {
    throw "Bundled tool missing from package: $tool"
  }
}
Copy-Item -LiteralPath (Join-Path $root "hoshimi.ico") -Destination $Output -Force

$manifest = [ordered]@{
  name = "hoshimi-desktop"
  version = $Version
  description = "Hoshimi Galgame Library"
  main = "electron/main.js"
}
$manifestJson = $manifest | ConvertTo-Json -Depth 4
[IO.File]::WriteAllText((Join-Path $app "package.json"), $manifestJson, (New-Object System.Text.UTF8Encoding($false)))

# Keep user data out of releases.
$data = Join-Path $Output "data"
if (Test-Path $data) { Remove-Item -LiteralPath $data -Recurse -Force }

Write-Output "Package directory: $Output"
if (-not $NoZip) {
  if (-not $ZipName) { $ZipName = "Hoshimi-$Version-Green.zip" }
  $zip = Join-Path (Split-Path $Output -Parent) $ZipName
  if (Test-Path $zip) { Remove-Item -LiteralPath $zip -Force }
  Compress-Archive -Path (Join-Path $Output "*") -DestinationPath $zip -CompressionLevel Optimal
  Write-Output "Archive: $zip"
}
