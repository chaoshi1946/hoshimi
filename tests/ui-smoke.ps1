param(
  [string]$BaseUrl = 'http://127.0.0.1:47810',
  [string]$EdgePath = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$OutputEncoding = [Text.Encoding]::UTF8
if (-not (Test-Path -LiteralPath $EdgePath)) {
  throw "找不到 Edge：$EdgePath"
}

$pages = @(
  @{ name = 'all-light'; url = "$BaseUrl/?theme=light&noboot=1" },
  @{ name = 'all-dark'; url = "$BaseUrl/?theme=dark&noboot=1" },
  @{ name = 'list-light'; url = "$BaseUrl/?theme=light&noboot=1&view=list" },
  @{ name = 'favorites-light'; url = "$BaseUrl/?theme=light&noboot=1#favorites" },
  @{ name = 'acquisition-light'; url = "$BaseUrl/?theme=light&noboot=1#acquisition" },
  @{ name = 'collection-light'; url = "$BaseUrl/?theme=light&noboot=1#collection/default" },
  @{ name = 'settings-library'; url = "$BaseUrl/?theme=light&noboot=1#settings/library" },
  @{ name = 'settings-ai'; url = "$BaseUrl/?theme=light&noboot=1#settings/ai" },
  @{ name = 'settings-covers'; url = "$BaseUrl/?theme=light&noboot=1#settings/covers" },
  @{ name = 'empty-search'; url = "$BaseUrl/?theme=light&noboot=1&q=zzzz-no-match" },
  @{ name = 'invalid-hash'; url = "$BaseUrl/?theme=light&noboot=1#game/not-found" }
)

$temp = Join-Path ([IO.Path]::GetTempPath()) ('hoshimi-ui-smoke-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $temp | Out-Null
$failures = @()

try {
  foreach ($page in $pages) {
    $shotProfile = Join-Path $temp ('shot-' + $page.name)
    $shot = Join-Path $temp ($page.name + '.png')
    & $EdgePath --headless=new --no-sandbox --disable-gpu --hide-scrollbars --no-first-run --force-prefers-reduced-motion --user-data-dir=$shotProfile --window-size=1500,900 --virtual-time-budget=5500 --screenshot=$shot $page.url 2>$null | Out-Null
    if (-not (Test-Path -LiteralPath $shot) -or (Get-Item -LiteralPath $shot).Length -lt 20000) {
      $failures += "$($page.name): screenshot missing or too small"
      continue
    }

    Write-Output ("PASS {0}" -f $page.name)
  }
} finally {
  Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
}

if ($failures.Count -gt 0) {
  Write-Output 'UI smoke failures:'
  $failures | ForEach-Object { Write-Output (' - ' + $_) }
  exit 1
}
Write-Output ("UI smoke passed: {0} pages" -f $pages.Count)
