'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { AppError } = require('../../shared/errors');

function createDownloadEngine({
  getDownloads,
  settings,
  isInsideAnyRoot,
  isFile,
  isArchive,
  findAria2,
  findSevenZip,
  detectGameUnits,
  addDetectedUnits,
  removeConflictingGames,
  saveDownloads,
  taskLog,
  updateDownloadAggregate,
  currentDownloadLink,
  friendlyError,
  normalizeForMatch,
  createDownloadTaskUseCase,
  chooseDownloadRoutes,
  startPinnedProxy,
  closeRouteProxy,
  findGameConflicts,
}) {
  let downloads = getDownloads();
  const downloadRuntimes = new Map();
  const downloadProcesses = new Map();
  let downloadPumpBusy = false;
function extractArchive(task, archivePath) {
  return new Promise((resolve, reject) => {
    const sevenZip = findSevenZip();
    if (!sevenZip) return reject(new Error('没有找到 7-Zip，无法自动解压'));
    const base = path.basename(archivePath, path.extname(archivePath)).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) || 'game';
    const staging = path.join(task.targetDir, '.hoshimi-extract-' + Date.now().toString(36));
    try { fs.mkdirSync(staging, { recursive: true }); } catch (err) { return reject(err); }
    taskLog(task, '解压到临时目录 ' + staging);
    const child = spawn(sevenZip, ['x', archivePath, '-o' + staging, '-y'], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stderr = '';
    child.stdout.on('data', () => {});
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', code => {
      if (code !== 0) {
        try { fs.rmSync(staging, { recursive: true, force: true }); } catch {}
        return reject(new Error('解压失败：' + (stderr || '7-Zip exit ' + code)));
      }
      try {
        const entries = fs.readdirSync(staging, { withFileTypes: true });
        const dirs = entries.filter(e => e.isDirectory());
        const files = entries.filter(e => e.isFile());
        const structuralDir = /^(data|bin|bin32|bin64|game_data|assets|plugins?|runtimes?|libraries|resources?|content)$/i;
        let flattenDir = null;
        if (dirs.length === 1) {
          const onlyDir = dirs[0];
          const dirPath = path.join(staging, onlyDir.name);
          const directExe = (() => {
            try {
              return fs.readdirSync(dirPath, { withFileTypes: true }).some(e => e.isFile() && /\.(exe|bat|cmd|lnk)$/i.test(e.name));
            } catch { return false; }
          })();
          const rootHasExe = files.some(file => /\.(exe|bat|cmd|lnk)$/i.test(file.name));
          const obviousWrapper = !rootHasExe && (
            normalizeForMatch(onlyDir.name) === normalizeForMatch(base) ||
            (directExe && !structuralDir.test(onlyDir.name))
          );
          if (obviousWrapper) flattenDir = onlyDir;
        }
        if (flattenDir) {
          const source = path.join(staging, flattenDir.name);
          let destination = path.join(task.targetDir, flattenDir.name);
          let suffix = 1;
          while (fs.existsSync(destination)) destination = path.join(task.targetDir, flattenDir.name + '-' + (++suffix));
          fs.renameSync(source, destination);
          for (const file of files) {
            const target = path.join(destination, file.name);
            if (!fs.existsSync(target)) {
              try { fs.renameSync(path.join(staging, file.name), target); } catch {}
            }
          }
          fs.rmSync(staging, { recursive: true, force: true });
          taskLog(task, '识别到明显的游戏外层目录，已扁平化：' + destination);
          return resolve(destination);
        }
        // 不确定时宁可保留一层压缩包名称，避免把 data/bin 之类的结构目录提到根上，也避免散落文件。
        let destination = path.join(task.targetDir, base);
        let suffix = 1;
        while (fs.existsSync(destination)) destination = path.join(task.targetDir, base + '-' + (++suffix));
        fs.mkdirSync(destination, { recursive: true });
        for (const entry of entries) {
          fs.renameSync(path.join(staging, entry.name), path.join(destination, entry.name));
        }
        fs.rmSync(staging, { recursive: true, force: true });
        taskLog(task, '已添加压缩包外层目录：' + destination);
        resolve(destination);
      } catch (err) {
        try { fs.rmSync(staging, { recursive: true, force: true }); } catch {}
        reject(err);
      }
    });
  });
}

function isPrimaryArchive(file) {
  const name = path.basename(String(file || '')).toLowerCase();
  if (/\.part(?:0*[2-9]|[1-9]\d)\.(rar|zip|7z)$/.test(name)) return false;
  if (/\.r\d\d$/.test(name)) return false;
  if (/\.z\d\d$/.test(name)) return false;
  if (/\.\d{3}$/.test(name) && !/\.001$/.test(name)) return false;
  return true;
}

function cleanArchiveBase(file) {
  let name = path.basename(String(file || ''), path.extname(String(file || '')));
  name = name.replace(/\.part0?\d+$/i, '').replace(/\.r\d\d$/i, '').replace(/\.z\d\d$/i, '').replace(/\.\d{3}$/i, '');
  return name.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) || 'game';
}

function run7zExtract(sevenZip, archive, destination, password = '') {
  return new Promise((resolve, reject) => {
    const args = ['x', archive, '-o' + destination, '-y', '-p' + String(password || '')];
    const child = spawn(sevenZip, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk.toString(); });
    child.stderr.on('data', chunk => { output += chunk.toString(); });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) return resolve();
      if (/Wrong password|password/i.test(output)) {
        return reject(new Error('压缩包已加密，需要解压密码。请在下载任务里填写密码后重试'));
      }
      return reject(new Error('解压失败：' + (path.basename(archive) || '') + ' ' + (output.trim() || '7-Zip exit ' + code)));
    });
  });
}

async function extractArchiveBatch(task, archives) {
  const sevenZip = findSevenZip();
  if (!sevenZip) throw new Error('没有找到 7-Zip，无法自动解压');
  const base = cleanArchiveBase(archives[0]);
  const title = String(task.title || base).replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || base;
  const staging = path.join(task.targetDir, '.hoshimi-extract-' + Date.now().toString(36));
  fs.mkdirSync(staging, { recursive: true });
  taskLog(task, `解压 ${archives.length} 个压缩包到临时目录`);
  try {
    const primary = archives.filter(isPrimaryArchive);
    const toExtract = primary.length ? primary : archives.slice(0, 1);
    for (const archive of toExtract) {
      if (!isFile(archive)) throw new Error('压缩包不存在：' + archive);
      taskLog(task, '解压：' + path.basename(archive));
      await run7zExtract(sevenZip, archive, staging, task.password);
    }
    const entries = fs.readdirSync(staging, { withFileTypes: true });
    const dirs = entries.filter(entry => entry.isDirectory());
    const files = entries.filter(entry => entry.isFile());
    const structuralDir = /^(data|bin|bin32|bin64|game_data|assets|plugins?|runtimes?|libraries|resources?|content)$/i;
    let flattenDir = null;
    if (dirs.length === 1) {
      const onlyDir = dirs[0];
      const dirPath = path.join(staging, onlyDir.name);
      let directExe = false;
      try {
        directExe = fs.readdirSync(dirPath, { withFileTypes: true })
          .some(entry => entry.isFile() && /\.(exe|bat|cmd|lnk)$/i.test(entry.name));
      } catch {}
      const rootHasExe = files.some(file => /\.(exe|bat|cmd|lnk)$/i.test(file.name));
      const sameName = normalizeForMatch(onlyDir.name) === normalizeForMatch(title) ||
        normalizeForMatch(onlyDir.name) === normalizeForMatch(base);
      if (!rootHasExe && (sameName || (directExe && !structuralDir.test(onlyDir.name)))) {
        flattenDir = onlyDir;
      }
    }
    if (flattenDir) {
      const source = path.join(staging, flattenDir.name);
      let destination = path.join(task.targetDir, flattenDir.name);
      let suffix = 1;
      while (fs.existsSync(destination)) destination = path.join(task.targetDir, flattenDir.name + '-' + (++suffix));
      fs.renameSync(source, destination);
      for (const file of files) {
        const target = path.join(destination, file.name);
        if (!fs.existsSync(target)) {
          try { fs.renameSync(path.join(staging, file.name), target); } catch {}
        }
      }
      fs.rmSync(staging, { recursive: true, force: true });
      taskLog(task, '已扁平化游戏外层目录：' + destination);
      return destination;
    }
    let destination = path.join(task.targetDir, title);
    let suffix = 1;
    while (fs.existsSync(destination)) destination = path.join(task.targetDir, title + '-' + (++suffix));
    fs.mkdirSync(destination, { recursive: true });
    for (const entry of entries) {
      fs.renameSync(path.join(staging, entry.name), path.join(destination, entry.name));
    }
    fs.rmSync(staging, { recursive: true, force: true });
    taskLog(task, '已添加压缩包外层目录：' + destination);
    return destination;
  } catch (err) {
    try { fs.rmSync(staging, { recursive: true, force: true }); } catch {}
    throw err;
  }
}

function recycleFile(file) {
  return new Promise(resolve => {
    if (!file || !isFile(file)) return resolve(false);
    const escaped = String(file).replace(/'/g, "''");
    const script = "Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile('" + escaped + "', 'OnlyErrorDialogs', 'SendToRecycleBin')";
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      windowsHide: true,
      stdio: 'ignore'
    });
    child.on('error', () => resolve(false));
    child.on('close', code => resolve(code === 0));
  });
}

async function retryExtract(task) {
  if (!task || task._processing) throw new Error('任务正在处理中');
  const archives = (task.links || []).map(link => link.filePath).filter(file => file && isFile(file) && isArchive(file));
  if (!archives.length) throw new Error('找不到已下载的压缩包，无法重试解压');
  task.status = 'processing';
  task.error = '';
  task.speed = 0;
  task.eta = 0;
  taskLog(task, task.password ? '使用密码重试解压' : '重试解压');
  saveDownloads();
  await processDownloadedTask(task);
}

async function processDownloadedTask(task) {
  if (task._processing) return;
  task._processing = true;
  try {
    task.speed = 0;
    task.eta = 0;
    task.progress = 100;
    const inMonitor = isInsideAnyRoot(task.targetDir);
    const archives = (task.links || []).map(link => link.filePath).filter(file => file && isArchive(file));
    if (!inMonitor || !task.autoExtract || !archives.length) {
      task.status = 'done';
      taskLog(task, !inMonitor
        ? '全部链接下载完成；目标不在主文件夹，未做额外处理'
        : (!task.autoExtract ? '全部链接下载完成；未开启自动解压' : '全部链接下载完成；没有压缩包需要解压'));
      return;
    }
    task.status = 'extracting';
    saveDownloads();
    const gameFolder = await extractArchiveBatch(task, archives);
    task.gameFolder = gameFolder;
    const units = await detectGameUnits(gameFolder, { withMeta: true });
    const valid = units.filter(info => (info.candidates || []).length || info.hasGameData);
    if (!valid.length) throw new Error('压缩包解压后没有识别到游戏入口');
    const conflicts = [];
    const seen = new Set();
    for (const info of valid) {
      for (const conflict of findGameConflicts(info)) {
        if (seen.has(conflict.gameId)) continue;
        seen.add(conflict.gameId);
        conflicts.push(conflict);
      }
    }
    if (conflicts.length) {
      task.status = 'conflict';
      task.conflicts = conflicts;
      taskLog(task, '检测到 ' + conflicts.length + ' 个可能重复的游戏，等待确认');
      return;
    }
    if (!task.autoAdd) {
      task.status = 'done';
      taskLog(task, '解压完成，未自动加入库');
      return;
    }
    const created = addDetectedUnits(valid, task);
    task.createdGameIds = created.map(g => g.id);
    let recycled = 0;
    for (const archive of archives) {
      if (await recycleFile(archive)) recycled++;
    }
    taskLog(task, `已加入库，${recycled}/${archives.length} 个压缩包已送入回收站`);
    task.status = 'done';
  } catch (err) {
    task.status = 'error';
    task.error = friendlyError(err);
    taskLog(task, '处理失败：' + task.error);
  } finally {
    task._processing = false;
    saveDownloads();
    pumpDownloads();
  }
}

function ariaRpc(port, secret, method, params = [], timeout = 5000) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ jsonrpc: '2.0', id: 'h' + crypto.randomBytes(4).toString('hex'), method, params: ['token:' + secret, ...params] });
    const req = http.request({
      host: '127.0.0.1', port, path: '/jsonrpc', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) },
      timeout
    }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => {
        try {
          const body = JSON.parse(text || '{}');
          if (body.error) return reject(new Error(body.error.message || ('aria2 错误 ' + body.error.code)));
          resolve(body.result);
        } catch (err) { reject(err); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('aria2 RPC 超时')));
    req.on('error', reject);
    req.end(payload);
  });
}

function freeDownloadPort() {
  return new Promise(resolve => {
    const server = net.createServer();
    server.once('error', () => resolve(0));
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

function ariaOptions(task) {
  return {
    dir: task.targetDir,
    continue: 'true',
    'file-allocation': 'none',
    'auto-file-renaming': 'false',
    'allow-overwrite': 'true',
    'max-connection-per-server': '8',
    split: '8',
    'min-split-size': '1M',
    'uri-selector': 'adaptive'
  };
}

function ariaFileResult(result, task, link) {
  const files = Array.isArray(result?.files) ? result.files : [];
  const file = files.find(item => item && item.selected === 'true') || files[0] || null;
  let filePath = file?.path ? String(file.path) : '';
  if (filePath && !path.isAbsolute(filePath)) filePath = path.resolve(task.targetDir, filePath);
  if (!filePath && link.filename) filePath = path.join(task.targetDir, link.filename);
  if (filePath) filePath = path.normalize(filePath);
  return { filePath, filename: filePath ? path.basename(filePath) : link.filename };
}

function stopDownloadRuntime(task) {
  const runtime = downloadRuntimes.get(task.id);
  if (!runtime) {
    downloadProcesses.delete(task.id);
    return;
  }
  runtime.stopped = true;
  runtime.completed = true;
  if (runtime.poll) clearInterval(runtime.poll);
  runtime.poll = null;
  closeRouteProxy(runtime);
  try { if (runtime.child && !runtime.child.killed) runtime.child.kill(); } catch {}
  downloadRuntimes.delete(task.id);
  downloadProcesses.delete(task.id);
}

function failDownloadTask(task, message, link = currentDownloadLink(task)) {
  const runtime = downloadRuntimes.get(task.id);
  if (runtime) {
    if (runtime.poll) clearInterval(runtime.poll);
    runtime.poll = null;
    runtime.failed = true;
    closeRouteProxy(runtime);
    try { if (runtime.child && !runtime.child.killed) runtime.child.kill(); } catch {}
    downloadRuntimes.delete(task.id);
  }
  downloadProcesses.delete(task.id);
  if (link) {
    link.status = 'error';
    link.error = message;
  }
  task.status = 'error';
  task.error = message;
  task.speed = 0;
  task.eta = 0;
  taskLog(task, message);
  updateDownloadAggregate(task);
  saveDownloads();
  pumpDownloads();
}

function onAriaExit(task, runtime) {
  if (runtime.poll) clearInterval(runtime.poll);
  runtime.poll = null;
  closeRouteProxy(runtime);
  if (downloadRuntimes.get(task.id) === runtime) downloadRuntimes.delete(task.id);
  downloadProcesses.delete(task.id);
  if (runtime.stopped) return;
  if (runtime.completed || runtime.failed || ['paused', 'cancelled', 'error'].includes(task.status)) {
    saveDownloads();
    pumpDownloads();
    return;
  }
  failDownloadTask(task, 'aria2 下载进程意外退出');
}

async function finishAriaLink(task, runtime, result) {
  runtime.completed = true;
  if (runtime.poll) clearInterval(runtime.poll);
  runtime.poll = null;
  const link = currentDownloadLink(task);
  if (!link) return failDownloadTask(task, '当前下载链接不存在');
  const info = ariaFileResult(result, task, link);
  const total = Number(result.totalLength) || link.size || 0;
  if (!info.filePath || !isFile(info.filePath)) {
    return failDownloadTask(task, 'aria2 完成但找不到输出文件');
  }
  link.filePath = info.filePath;
  link.filename = info.filename || link.filename;
  link.size = total || link.size || 0;
  link.got = link.size;
  link.progress = 100;
  link.speed = 0;
  link.eta = 0;
  link.status = 'done';
  task.filePath = link.filePath;
  task.currentIndex += 1;
  task.threads = 0;
  updateDownloadAggregate(task);
  taskLog(task, `第 ${task.currentIndex}/${task.links.length} 段下载完成`);
  saveDownloads();
  closeRouteProxy(runtime);
  try { if (runtime.child && !runtime.child.killed) runtime.child.kill(); } catch {}
  downloadRuntimes.delete(task.id);
  downloadProcesses.delete(task.id);
  if (task.currentIndex < task.links.length) {
    task.status = 'probing';
    saveDownloads();
    setTimeout(() => {
      if (task.status === 'probing') startDownloadTask(task);
    }, 250);
    return;
  }
  task.status = 'processing';
  updateDownloadAggregate(task);
  saveDownloads();
  processDownloadedTask(task);
}

async function pollAria2Task(task) {
  const runtime = downloadRuntimes.get(task.id);
  if (!runtime || runtime.stopped || !runtime.gid || runtime.polling) return;
  if (!['probing', 'downloading'].includes(task.status)) {
    if (runtime.poll) clearInterval(runtime.poll);
    runtime.poll = null;
    return;
  }
  runtime.polling = true;
  try {
    const keys = ['status', 'completedLength', 'totalLength', 'downloadSpeed', 'connections', 'files', 'errorMessage', 'errorCode'];
    const result = await ariaRpc(runtime.port, runtime.secret, 'aria2.tellStatus', [runtime.gid, keys], 4500);
    if (runtime.stopped) return;
    runtime.rpcFailures = 0;
    const link = currentDownloadLink(task);
    if (!link) return;
    const total = Number(result.totalLength) || link.size || 0;
    const got = Number(result.completedLength) || 0;
    const speed = Number(result.downloadSpeed) || 0;
    const connections = Number(result.connections) || 0;
    link.size = total || link.size || 0;
    link.got = got;
    link.speed = speed;
    link.eta = speed > 1 && total > got ? (total - got) / speed : 0;
    link.progress = total ? Math.min(99.9, got / total * 100) : 0;
    link.threads = connections;
    link.node = (link.routes || []).length > 1 ? 'aria2 · 最快线路' : (link.selectedHost ? (((link.routes || [])[0] || {}).single ? 'aria2 · 单线路' : 'aria2 · 已测速') : 'aria2');
    const info = ariaFileResult(result, task, link);
    if (info.filename) link.filename = link.filename || info.filename;
    link.status = 'downloading';
    task.status = 'downloading';
    task.error = '';
    updateDownloadAggregate(task);
    task.updatedAt = Date.now();
    if (result.status === 'complete') {
      await finishAriaLink(task, runtime, result);
      return;
    }
    if (result.status === 'error' || result.status === 'removed' || Number(result.errorCode)) {
      failDownloadTask(task, result.errorMessage || ('aria2 下载失败' + (result.errorCode ? '（' + result.errorCode + '）' : '')));
      return;
    }
    if (Date.now() - (runtime.lastSave || 0) > 2500) {
      runtime.lastSave = Date.now();
      saveDownloads();
    }
  } catch (err) {
    runtime.rpcFailures = (runtime.rpcFailures || 0) + 1;
    if (runtime.rpcFailures >= 3 && ['probing', 'downloading'].includes(task.status)) {
      failDownloadTask(task, 'aria2 RPC 失联：' + err.message);
    }
  } finally {
    runtime.polling = false;
  }
}

async function startDownloadTask(task) {
  if (!Array.isArray(task.links) || !task.links.length) {
    task.status = 'error';
    task.error = '下载任务没有链接';
    taskLog(task, task.error);
    saveDownloads();
    return;
  }
  if (task.currentIndex >= task.links.length) {
    processDownloadedTask(task);
    return;
  }
  const aria2 = findAria2();
  if (!aria2) {
    task.status = 'error';
    task.error = '缺少内置下载引擎 tools/aria2/aria2c.exe';
    taskLog(task, task.error);
    saveDownloads();
    pumpDownloads();
    return;
  }
  const link = currentDownloadLink(task);
  if (!link) {
    task.status = 'error';
    task.error = '当前下载链接不存在';
    taskLog(task, task.error);
    saveDownloads();
    pumpDownloads();
    return;
  }
  if (downloadRuntimes.has(task.id)) return;
  task.status = 'probing';
  task.error = '';
  link.status = 'probing';
  link.error = '';
  link.speed = 0;
  link.eta = 0;
  link.routes = [];
  link.selectedUrl = '';
  link.selectedHost = '';
  link.selectedIp = '';
  updateDownloadAggregate(task);
  taskLog(task, `开始第 ${task.currentIndex + 1}/${task.links.length} 个下载，正在解析并测速线路`);
  saveDownloads();
  try {
    const routes = await chooseDownloadRoutes(link.urls);
    if (task.status !== 'probing') return;
    const winner = routes.find(route => route.selected) || routes.find(route => route.ok) || null;
    link.routes = routes;
    if (winner) {
      link.selectedUrl = winner.url;
      link.selectedHost = winner.host;
      link.selectedIp = winner.ip || '';
      link.node = routes.length > 1 ? 'aria2 · 最快线路' : 'aria2 · 单线路';
      taskLog(task, routes.length > 1
        ? `线路选择：${winner.host}${winner.ip ? ' / ' + winner.ip : ''}（${Math.round((winner.speed || 0) / 1024)} KB/s，${winner.latency || 0} ms）`
        : '只有 1 个可用出口，无需测速，直接开始下载');
    } else {
      link.node = 'aria2';
      taskLog(task, '线路探测未成功，直接尝试下载');
    }
    updateDownloadAggregate(task);
    saveDownloads();
    const orderedUrls = winner
      ? [winner.url, ...link.urls.filter(url => url !== winner.url)]
      : link.urls;
    let proxyServer = null;
    let proxyPort = 0;
    if (winner?.ip) {
      try {
        const proxy = await startPinnedProxy(winner.host, winner.ip);
        proxyServer = proxy.server;
        proxyPort = proxy.port;
        if (task.status !== 'probing') {
          closeRouteProxy({ proxyServer });
          return;
        }
        taskLog(task, `已锁定线路出口 ${winner.ip}，aria2 将通过本地代理连接`);
      } catch (err) {
        taskLog(task, '线路出口代理启动失败，将使用系统 DNS：' + err.message);
      }
    }
    const port = await freeDownloadPort();
    if (!port) throw new Error('无法分配 aria2 RPC 端口');
    if (task.status !== 'probing') return;
    const secret = crypto.randomBytes(18).toString('hex');
    const args = [
      '--enable-rpc=true', '--rpc-listen-all=false', `--rpc-listen-port=${port}`,
      `--rpc-secret=${secret}`, '--rpc-max-request-size=2M',
      `--dir=${task.targetDir}`, '--continue=true', '--file-allocation=none',
      '--auto-file-renaming=false', '--allow-overwrite=true',
      '--max-concurrent-downloads=1', '--max-connection-per-server=8',
      '--split=8', '--min-split-size=1M', '--uri-selector=adaptive',
      '--summary-interval=0', '--console-log-level=warn', '--quiet=true',
      ...(proxyPort ? [`--all-proxy=http://127.0.0.1:${proxyPort}`] : [])
    ];
    const child = spawn(aria2, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore'] });
    const runtime = { child, port, secret, gid: '', poll: null, polling: false, completed: false, failed: false, lastSave: 0, proxyServer };
    downloadRuntimes.set(task.id, runtime);
    downloadProcesses.set(task.id, child);
    child.on('error', err => failDownloadTask(task, '启动 aria2 失败：' + err.message));
    child.on('exit', () => onAriaExit(task, runtime));
    let ready = false;
    for (let i = 0; i < 80; i++) {
      if (task.status !== 'probing') {
        runtime.completed = true;
        try { child.kill(); } catch {}
        return;
      }
      try {
        await ariaRpc(port, secret, 'aria2.getVersion', [], 800);
        ready = true;
        break;
      } catch {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    if (!ready) throw new Error('aria2 RPC 启动超时');
    if (task.status !== 'probing') return;
    const options = ariaOptions(task);
    if (link.filename) options.out = link.filename;
    const gid = await ariaRpc(port, secret, 'aria2.addUri', [orderedUrls.length ? orderedUrls : [link.url], options], 8000);
    runtime.gid = gid;
    task.status = 'downloading';
    link.status = 'downloading';
    taskLog(task, 'aria2 已开始下载' + (link.urls.length > 1 ? '，多镜像自适应测速' : ''));
    saveDownloads();
    runtime.poll = setInterval(() => { pollAria2Task(task).catch(() => {}); }, 1000);
  } catch (err) {
    failDownloadTask(task, '下载引擎启动失败：' + err.message, link);
  }
}
function pumpDownloads() {
  if (downloadPumpBusy) return;
  downloadPumpBusy = true;
  try {
    const active = downloads.filter(task => ['probing', 'downloading', 'extracting', 'processing'].includes(task.status)).length;
    let slots = Math.max(0, 1 - active);
    if (slots <= 0) return;
    for (const task of downloads.filter(t => t.status === 'queued').slice(0, slots)) {
      startDownloadTask(task);
    }
  } finally {
    downloadPumpBusy = false;
  }
}

function createDownloadTask(body) {
  return createDownloadTaskUseCase(body, {
    settings,
    downloads,
    saveDownloads,
    pumpDownloads,
    taskLog,
  });
}

async function resolveDownloadConflict(task, overwrite) {
  if (!task || task.status !== 'conflict' || !task.gameFolder) throw new AppError('没有待处理的下载冲突', 400, 'NO_CONFLICT');
  if (!overwrite) {
    task.status = 'done';
    task.conflicts = [];
    taskLog(task, '保留文件，未覆盖已有条目');
    saveDownloads();
    pumpDownloads();
    return;
  }
  const units = await detectGameUnits(task.gameFolder, { withMeta: true });
  const valid = units.filter(info => (info.candidates || []).length || info.hasGameData);
  removeConflictingGames(task.conflicts || []);
  const created = addDetectedUnits(valid, task);
  task.createdGameIds = created.map(g => g.id);
  let recycled = 0;
  const archives = (task.links || []).map(link => link.filePath).filter(file => file && isArchive(file));
  for (const archive of archives) {
    if (await recycleFile(archive)) recycled++;
  }
  task.conflicts = [];
  task.status = 'done';
  taskLog(task, `已覆盖并加入库，${recycled}/${archives.length} 个压缩包已送入回收站`);
  saveDownloads();
  pumpDownloads();
}


  function recoverInterruptedProcessing() {
    let changed = false;
    for (const task of downloads) {
      delete task._processing;
      if (['extracting', 'processing'].includes(task.status)) {
        task.status = 'queued';
        task.error = '';
        task.speed = 0;
        task.eta = 0;
        taskLog(task, '检测到上次处理流程中断，已重新排队处理');
        changed = true;
        continue;
      }
      if (task.status !== 'interrupted') continue;
      const links = Array.isArray(task.links) ? task.links : [];
      const allDownloaded = links.length > 0
        && links.every(link => link.status === 'done' && (!link.filePath || isFile(link.filePath)));
      if (!allDownloaded) continue;
      task.currentIndex = links.length;
      task.status = 'queued';
      task.error = '';
      task.speed = 0;
      task.eta = 0;
      taskLog(task, '下载已完成，继续解压与入库');
      changed = true;
    }
    if (changed) {
      saveDownloads();
      pumpDownloads();
    }
  }
  function setDownloads(next) {
    downloads = next;
  }

  function killAllProcesses() {
    for (const child of downloadProcesses.values()) {
      try {
        if (child && !child.killed) child.kill();
      } catch {
        // Ignore a child that already exited.
      }
    }
    downloadProcesses.clear();
  }

  recoverInterruptedProcessing();

  return {
    stopDownloadRuntime,
    pumpDownloads,
    createDownloadTask,
    resolveDownloadConflict,
    processDownloadedTask,
    retryExtract,
    setDownloads,
    killAllProcesses,
  };
}

module.exports = { createDownloadEngine };