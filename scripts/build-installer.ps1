param(
  [ValidateSet("4.3.4", "4.3.3", "4.3.2", "4.3.1", "4.3", "4.2", "4.1", "3.1", "2.1", "1.1", "0.1")]
  [string]$Version = "4.3.4",
  [string]$SourceDir = "",
  [string]$OutputDir = "",
  [string]$Iscc = ""
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

if (-not $OutputDir) {
  $OutputDir = Join-Path $root "dist\installers"
}
$OutputDir = [IO.Path]::GetFullPath($OutputDir)

if (-not $SourceDir) {
  if ($Version -eq "4.3.4") {
    $SourceDir = Join-Path $root "dist\Hoshimi-4.3.4-Desktop"
  } elseif ($Version -eq "4.1") {
    $SourceDir = Join-Path $root "dist\Hoshimi-4.1-Desktop"
  } elseif ($Version -eq "3.1") {
    $SourceDir = Join-Path $root "dist\Hoshimi-3.1-Desktop"
  } elseif ($Version -eq "2.1") {
    $SourceDir = Join-Path $root "dist\Hoshimi-Desktop"
  } elseif ($Version -eq "1.1") {
    $SourceDir = Join-Path $root "dist\Hoshimi"
  } else {
    $SourceDir = Join-Path $root "build\legacy-0.1"
  }
}
if (-not (Test-Path $SourceDir)) {
  throw "Installer source not found: $SourceDir. Build the portable folder first, or pass -SourceDir."
}
$SourceDir = (Resolve-Path $SourceDir).Path
if (-not (Test-Path (Join-Path $SourceDir "Hoshimi.exe"))) {
  throw "Hoshimi.exe not found under $SourceDir"
}
if (-not (Test-Path (Join-Path $SourceDir "hoshimi.ico"))) {
  throw "hoshimi.ico not found under $SourceDir"
}

if (-not $Iscc) {
  $candidates = @(
    (Join-Path $env:LOCALAPPDATA "Programs\Inno Setup 7\ISCC.exe"),
    "C:\Program Files\Inno Setup 7\ISCC.exe",
    "C:\Program Files (x86)\Inno Setup 7\ISCC.exe",
    (Join-Path $env:LOCALAPPDATA "Programs\Inno Setup 6\ISCC.exe"),
    "C:\Program Files\Inno Setup 6\ISCC.exe",
    "C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
  )
  $Iscc = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $Iscc) {
  $command = Get-Command ISCC.exe -ErrorAction SilentlyContinue
  if ($command) { $Iscc = $command.Source }
}
if (-not $Iscc) {
  throw "ISCC.exe not found. Install Inno Setup, or pass -Iscc <path>."
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$script = Join-Path $root ("installers\Hoshimi-" + $Version + ".iss")
if (-not (Test-Path $script)) {
  throw "Installer script not found: $script"
}

Write-Output "Version:  $Version"
Write-Output "Source:   $SourceDir"
Write-Output "Output:   $OutputDir"
Write-Output "Compiler: $Iscc"

& $Iscc "/DSourceDir=$SourceDir" "/DOutputDir=$OutputDir" $script
if ($LASTEXITCODE -ne 0) {
  throw "ISCC failed with exit code $LASTEXITCODE"
}

$setup = Join-Path $OutputDir ("Hoshimi-" + $Version + "-Setup.exe")
Get-Item $setup | Select-Object FullName, Length
