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

async function chooseFolders(title) {
  if (!IS_WIN) throw new AppError('当前系统不支持这个文件选择器', 400, 'UNSUPPORTED');
  const script = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

[ComImport, Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7")]
public class FileOpenDialog { }

[ComImport, Guid("d57c7288-d4ad-4768-be02-9d969532d960"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IFileOpenDialog
{
    [PreserveSig] int Show(IntPtr parent);
    void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
    void SetFileTypeIndex(uint iFileType);
    void GetFileTypeIndex(out uint piFileType);
    void Advise(IntPtr pfde, out uint pdwCookie);
    void Unadvise(uint dwCookie);
    void SetOptions(uint fos);
    void GetOptions(out uint pfos);
    void SetDefaultFolder(IShellItem psi);
    void SetFolder(IShellItem psi);
    void GetFolder(out IShellItem ppsi);
    void GetCurrentSelection(out IShellItem ppsi);
    void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
    void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
    void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
    void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
    void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
    void GetResult(out IShellItem ppsi);
    void AddPlace(IShellItem psi, int fdap);
    void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string pszDefaultExtension);
    void Close(int hr);
    void SetClientGuid(ref Guid guid);
    void ClearClientData();
    void SetFilter(IntPtr pFilter);
    void GetResults(out IShellItemArray ppenum);
    void GetSelectedItems(out IShellItemArray ppsai);
}

[ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItem
{
    void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
    void GetParent(out IShellItem ppsi);
    void GetDisplayName(uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
    void GetAttributes(uint sfgaoMask, out uint psfgaoAttribs);
    void Compare(IShellItem psi, uint hint, out int piOrder);
}

[ComImport, Guid("b63ea76d-1f85-456f-a19c-48159efa858b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItemArray
{
    void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppvOut);
    void GetPropertyStore(int flags, ref Guid riid, out IntPtr ppv);
    void GetPropertyDescriptionList(IntPtr keyType, ref Guid riid, out IntPtr ppv);
    void GetAttributes(int attribFlags, uint sfgaoMask, out uint psfgaoAttribs);
    void GetCount(out uint pdwNumItems);
    void GetItemAt(uint dwIndex, out IShellItem ppsi);
    void EnumItems(out IntPtr ppenumShellItems);
}

public static class MultiFolderPicker
{
    public static string[] Pick(string title)
    {
        var dialog = (IFileOpenDialog)new FileOpenDialog();
        uint options;
        dialog.GetOptions(out options);
        dialog.SetOptions(options | 0x20u | 0x200u | 0x40u | 0x800u);
        dialog.SetTitle(title);
        int hr = dialog.Show(IntPtr.Zero);
        if (hr != 0) return new string[0];
        IShellItemArray results;
        dialog.GetResults(out results);
        uint count;
        results.GetCount(out count);
        var paths = new string[count];
        for (uint i = 0; i < count; i++)
        {
            IShellItem item;
            results.GetItemAt(i, out item);
            string path;
            item.GetDisplayName(0x80058000u, out path);
            paths[i] = path;
        }
        return paths;
    }
}
"@
$paths = [MultiFolderPicker]::Pick($env:HOSHIMI_DLG_TITLE)
foreach ($item in $paths) { [Console]::Out.WriteLine($item) }
`;
  const out = await runPowerShell(script, {
    HOSHIMI_DLG_TITLE: title || '选择游戏文件夹（可多选）'
  }, 180000);
  return out.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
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
  chooseFolders,
  chooseFile,
};