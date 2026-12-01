'use strict';

const { spawn } = require('node:child_process');
const { AppError } = require('../../shared/errors');
const { isDirectory, isFile } = require('../../shared/path-utils');

const IS_WIN = process.platform === 'win32';
function openFolder(folderPath) {
  if (!isDirectory(folderPath)) throw new AppError('目录不存在', 404, 'FOLDER_MISSING');
  const child = spawn('explorer.exe', [folderPath], { detached: true, stdio: 'ignore' });
  child.unref();
}

function revealFile(filePath) {
  if (!isFile(filePath)) throw new AppError('文件不存在', 404, 'FILE_MISSING');
  const child = spawn('explorer.exe', ['/select,' + filePath], { detached: true, stdio: 'ignore' });
  child.unref();
}

function runPowerShell(script, env = {}, timeout = 120000) {
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      env: { ...process.env, ...env },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      try { child.kill(); } catch {}
      reject(new Error('PowerShell 执行超时'));
    }, timeout);
    child.stdout.on('data', d => { stdout += d.toString('utf8'); });
    child.stderr.on('data', d => { stderr += d.toString('utf8'); });
    child.on('error', err => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on('exit', code => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.trim() || `PowerShell 退出码 ${code}`));
    });
  });
}

async function chooseFolder(title, initialDir) {
  if (!IS_WIN) throw new AppError('当前系统不支持这个文件选择器', 400, 'UNSUPPORTED');
  const script = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.FormBorderStyle = 'None'
$owner.Opacity = 0
$owner.Width = 1
$owner.Height = 1
$owner.StartPosition = 'CenterScreen'
$owner.Show()
$owner.Activate()
[System.Windows.Forms.Application]::DoEvents()
$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = $env:HOSHIMI_DLG_TITLE
$dlg.ShowNewFolderButton = $false
if ($env:HOSHIMI_DLG_INIT) { $dlg.SelectedPath = $env:HOSHIMI_DLG_INIT }
$res = $dlg.ShowDialog($owner)
if ($res -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($dlg.SelectedPath) }
$owner.Close()
$owner.Dispose()
`;
  const out = await runPowerShell(script, {
    HOSHIMI_DLG_TITLE: title || '选择目录',
    HOSHIMI_DLG_INIT: initialDir && isDirectory(initialDir) ? initialDir : ''
  }, 180000);
  return out.trim();
}

async function chooseFile(title, filter, initialDir) {
  if (!IS_WIN) throw new AppError('当前系统不支持这个文件选择器', 400, 'UNSUPPORTED');
  const script = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.FormBorderStyle = 'None'
$owner.Opacity = 0
$owner.Width = 1
$owner.Height = 1
$owner.StartPosition = 'CenterScreen'
$owner.Show()
$owner.Activate()
[System.Windows.Forms.Application]::DoEvents()
$dlg = New-Object System.Windows.Forms.OpenFileDialog
$dlg.Title = $env:HOSHIMI_DLG_TITLE
$dlg.Filter = $env:HOSHIMI_DLG_FILTER
$dlg.CheckFileExists = $true
if ($env:HOSHIMI_DLG_INIT) { $dlg.InitialDirectory = $env:HOSHIMI_DLG_INIT }
$res = $dlg.ShowDialog($owner)
if ($res -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($dlg.FileName) }
$owner.Close()
$owner.Dispose()
`;
  const out = await runPowerShell(script, {
    HOSHIMI_DLG_TITLE: title || '选择文件',
    HOSHIMI_DLG_FILTER: filter || '所有文件 (*.*)|*.*',
    HOSHIMI_DLG_INIT: initialDir && isDirectory(initialDir) ? initialDir : ''
  }, 180000);
  return out.trim();
}

// ---------------------------------------------------------------------------
// 游戏列表 / 封面
// ---------------------------------------------------------------------------


module.exports = {
  openFolder,
  revealFile,
  runPowerShell,
  chooseFolder,
  chooseFile,
};