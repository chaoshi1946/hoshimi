'use strict';

const path = require('node:path');
const { execFile } = require('node:child_process');

function quotePowerShell(value) {
  return String(value).replace(/'/g, "''");
}

function listGameProcesses(folderPath, { execFileImpl = execFile, timeout = 4000 } = {}) {
  if (process.platform !== 'win32') return Promise.resolve([]);
  const root = path.resolve(String(folderPath || ''));
  if (!root) return Promise.resolve([]);
  const rootLiteral = quotePowerShell(root);
  const script = `
$root = '${rootLiteral}';
$root = [IO.Path]::GetFullPath($root).TrimEnd('\\') + '\\';
Get-Process | ForEach-Object {
  try {
    $p = $_;
    if ($p.Path -and $p.Path.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) {
      [pscustomobject]@{
        id = $p.Id;
        path = $p.Path;
        window = [int64]$p.MainWindowHandle;
        title = $p.MainWindowTitle
      }
    }
  } catch {}
} | ConvertTo-Json -Compress
`.trim();

  return new Promise((resolve, reject) => {
    execFileImpl(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }
        const text = String(stdout || '').trim();
        if (!text) {
          resolve([]);
          return;
        }
        try {
          const data = JSON.parse(text);
          resolve(Array.isArray(data) ? data : [data]);
        } catch (parseError) {
          reject(parseError);
        }
      },
    );
  });
}

module.exports = { listGameProcesses };
