'use strict';

const path = require('node:path');
const { AppError } = require('../../shared/errors');
const { isDirectory } = require('../../shared/path-utils');
const { readBody } = require('../../infrastructure/http/body');
const { sendJson } = require('../../infrastructure/http/response');
const { normalizeDownloadLink } = require('../../infrastructure/persistence/json-download-repository');

function currentDownloadLink(task) {
  return task.links && task.links[task.currentIndex] ? task.links[task.currentIndex] : null;
}

async function handleDownloadRoutes({
  req,
  res,
  method,
  pathname,
  getDownloads,
  setDownloads,
  createDownloadTask,
  stopDownloadRuntime,
  saveDownloads,
  presentDownloads,
  findAria2,
  findSevenZip,
  updateDownloadAggregate,
  taskLog,
  pumpDownloads,
  resolveDownloadConflict,
  retryExtract,
  openFolder,
}) {
  if (method === 'GET' && pathname === '/api/downloads') {
    sendJson(res, 200, {
      ok: true,
      downloads: presentDownloads(),
      available: {
        aria2: !!findAria2(),
        sevenZip: !!findSevenZip(),
      },
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/downloads') {
    const body = await readBody(req);
    const task = createDownloadTask(body);
    sendJson(res, 200, {
      ok: true,
      task: presentDownloads().find((item) => item.id === task.id),
      downloads: presentDownloads(),
    });
    return true;
  }

  const downloadLinksMatch = pathname.match(/^\/api\/downloads\/([^/]+)\/links$/);
  if (method === 'POST' && downloadLinksMatch) {
    const task = getDownloads().find(
      (item) => item.id === decodeURIComponent(downloadLinksMatch[1]),
    );
    if (!task) throw new AppError('下载任务不存在', 404, 'DOWNLOAD_NOT_FOUND');
    if (!['queued', 'probing', 'downloading', 'paused'].includes(task.status)) {
      throw new AppError('当前任务已经开始处理，不能再追加链接；请新建任务', 409, 'DOWNLOAD_NOT_APPENDABLE');
    }
    const body = await readBody(req);
    const rawLinks = Array.isArray(body.links) ? body.links : [body];
    const links = rawLinks.map((raw) => {
      const url = String(raw?.url || '').trim();
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        throw new AppError('下载链接格式不正确：' + url, 400, 'BAD_URL');
      }
      if (parsed.protocol !== 'https:') {
        throw new AppError('下载链接必须是 https：' + url, 400, 'BAD_URL');
      }
      let filename = String(raw?.filename || '').trim();
      if (filename) filename = path.basename(filename).replace(/[\\/:*?"<>|]+/g, '_');
      return normalizeDownloadLink({ url, filename });
    });
    if (!links.length) throw new AppError('至少需要一个下载链接', 400, 'NO_LINKS');
    if (task.links.length + links.length > 30) {
      throw new AppError('单个任务最多 30 个链接', 400, 'TOO_MANY_LINKS');
    }
    task.links.push(...links);
    updateDownloadAggregate(task);
    taskLog(task, `追加 ${links.length} 个链接，当前共 ${task.links.length} 段`);
    saveDownloads();
    pumpDownloads();
    sendJson(res, 200, { ok: true, downloads: presentDownloads() });
    return true;
  }

  const downloadActionMatch = pathname.match(
    /^\/api\/downloads\/([^/]+)\/(cancel|pause|resume|retry|retry-extract|resolve|open-folder)$/,
  );
  if (method === 'POST' && downloadActionMatch) {
    const task = getDownloads().find(
      (item) => item.id === decodeURIComponent(downloadActionMatch[1]),
    );
    if (!task) throw new AppError('下载任务不存在', 404, 'DOWNLOAD_NOT_FOUND');
    const action = downloadActionMatch[2];
    if (['resume', 'retry'].includes(action)
      && (task._processing || ['extracting', 'processing'].includes(task.status))) {
      throw new AppError('任务正在解压或处理中，不能重新排队；请等待完成，卡住时重启星见', 409, 'DOWNLOAD_PROCESSING');
    }
    if (action === 'cancel') {
      const link = currentDownloadLink(task);
      if (link) link.status = 'cancelled';
      task.status = 'cancelled';
      task.speed = 0;
      task.eta = 0;
      stopDownloadRuntime(task);
      taskLog(task, '用户取消下载');
      saveDownloads();
      pumpDownloads();
    } else if (action === 'pause') {
      const link = currentDownloadLink(task);
      if (link) link.status = 'paused';
      task.status = 'paused';
      task.speed = 0;
      task.eta = 0;
      task.error = '';
      stopDownloadRuntime(task);
      taskLog(task, '已暂停；保留 aria2 断点，可继续');
      saveDownloads();
      pumpDownloads();
    } else if (action === 'resume') {
      if (['probing', 'downloading', 'extracting', 'processing'].includes(task.status)) {
        stopDownloadRuntime(task);
      }
      const link = currentDownloadLink(task);
      if (link) link.status = 'queued';
      task.status = 'queued';
      task.error = '';
      task.speed = 0;
      task.eta = 0;
      taskLog(task, '继续下载');
      saveDownloads();
      pumpDownloads();
    } else if (action === 'retry') {
      if (['probing', 'downloading', 'extracting', 'processing'].includes(task.status)) {
        stopDownloadRuntime(task);
      }
      const link = currentDownloadLink(task);
      if (link) link.status = 'queued';
      task.status = 'queued';
      task.error = '';
      task.conflicts = [];
      task.speed = 0;
      task.eta = 0;
      taskLog(task, '重新排队');
      saveDownloads();
      pumpDownloads();
    } else if (action === 'retry-extract') {
      const body = await readBody(req);
      task.password = String(body.password || '').slice(0, 200);
      saveDownloads();
      await retryExtract(task);
    } else if (action === 'resolve') {
      const body = await readBody(req);
      await resolveDownloadConflict(task, !!body.overwrite);
    } else if (action === 'open-folder') {
      const target = task.gameFolder || (task.filePath ? path.dirname(task.filePath) : task.targetDir);
      openFolder(isDirectory(target) ? target : task.targetDir);
    }
    sendJson(res, 200, { ok: true, downloads: presentDownloads() });
    return true;
  }

  const downloadMatch = pathname.match(/^\/api\/downloads\/([^/]+)$/);
  if (method === 'DELETE' && downloadMatch) {
    const id = decodeURIComponent(downloadMatch[1]);
    const task = getDownloads().find((item) => item.id === id);
    if (!task) throw new AppError('下载任务不存在', 404, 'DOWNLOAD_NOT_FOUND');
    stopDownloadRuntime(task);
    setDownloads(getDownloads().filter((item) => item.id !== id));
    saveDownloads();
    sendJson(res, 200, { ok: true, downloads: presentDownloads() });
    return true;
  }

  return false;
}

module.exports = { handleDownloadRoutes };
