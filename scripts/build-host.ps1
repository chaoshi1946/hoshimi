param(
  [string]$Runtime = "win-x64",
  [string]$Configuration = "Release"
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $root

$dotnet = Get-Command dotnet.exe -ErrorAction SilentlyContinue
if (-not $dotnet) {
  throw "dotnet not found. Install .NET 9 SDK to rebuild Hoshimi.exe."
}

$publish = Join-Path $root "host\publish"
if (Test-Path $publish) {
  Remove-Item -LiteralPath $publish -Recurse -Force
}

& dotnet publish (Join-Path $root "host\Hoshimi.csproj") `
  -c $Configuration `
  -r $Runtime `
  --self-contained true `
  -p:PublishSingleFile=true `
  -p:EnableCompressionInSingleFile=true `
  -p:DebugType=none `
  -o $publish

if ($LASTEXITCODE -ne 0) {
  throw "dotnet publish failed with exit code $LASTEXITCODE"
}

$exe = Join-Path $publish "Hoshimi.exe"
if (-not (Test-Path $exe)) {
  throw "Hoshimi.exe was not produced under $publish"
}

Copy-Item -LiteralPath $exe -Destination (Join-Path $root "Hoshimi.exe") -Force
Get-Item (Join-Path $root "Hoshimi.exe") | Select-Object FullName, Length
