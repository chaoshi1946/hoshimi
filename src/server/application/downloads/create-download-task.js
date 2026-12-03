'use strict';

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { AppError } = require('../../shared/errors');
const { normalizeDownloadLink } = require('../../infrastructure/persistence/json-download-repository');

function createDownloadTask(
  body,
  {
    settings,
    downloads,
    saveDownloads,
    pumpDownloads,
    taskLog,
    now = Date.now,
    randomBytes = crypto.randomBytes,
    mkdir = (target) => fs.mkdirSync(target, { recursive: true }),
  },
) {
  const rawLinks =
    Array.isArray(body.links) && body.links.length
      ? body.links
      : [{ url: body.url, filename: body.filename }];
  if (rawLinks.length > 30) throw new AppError('一次最多添加 30 个链接', 400, 'TOO_MANY_LINKS');
  const links = rawLinks.map((raw) => {
    const primary = String(raw?.url || '').trim();
    const rawMirrors = Array.isArray(raw?.mirrors) ? raw.mirrors : [];
    const urls = [
      ...new Set([primary, ...rawMirrors].map((value) => String(value || '').trim()).filter(Boolean)),
    ];
    if (!urls.length) throw new AppError('下载链接不能为空', 400, 'BAD_URL');
    for (const url of urls) {
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        throw new AppError('下载链接格式不正确：' + url, 400, 'BAD_URL');
      }
      if (parsed.protocol !== 'https:') {
        throw new AppError('下载链接必须是 https：' + url, 400, 'BAD_URL');
      }
    }
    let filename = String(raw?.filename || '').trim();
    if (filename) {
      filename = path.basename(filename).replace(/[\\/:*?"<>|]+/g, '_');
      if (!filename) throw new AppError('文件名不合法', 400, 'BAD_FILENAME');
    }
    return normalizeDownloadLink({ url: urls[0], mirrors: urls.slice(1), filename });
  });
  if (!links.length) throw new AppError('至少需要一个下载链接', 400, 'NO_LINKS');
  const targetDir = path.resolve(String(body.targetDir || settings.downloadDir || '').trim());
  if (!targetDir) throw new AppError('请选择保存目录', 400, 'NO_TARGET');
  try {
    mkdir(targetDir);
  } catch (error) {
    throw new AppError('无法创建保存目录：' + error.message, 400, 'TARGET_NOT_WRITABLE');
  }
  if (downloads.length >= 100) {
    throw new AppError('下载任务太多了，请先清理记录', 400, 'TOO_MANY_DOWNLOADS');
  }
  const title = String(body.title || '').trim();
  const timestamp = now();
  const task = {
    id: 'dl_' + timestamp.toString(36) + randomBytes(2).toString('hex'),
    title,
    url: links[0].url,
    filename: links[0].filename,
    links,
    currentIndex: 0,
    targetDir,
    autoExtract: body.autoExtract !== false,
    autoAdd: body.autoAdd !== false,
    password: String(body.password || '').slice(0, 200),
    status: 'queued',
    progress: 0,
    got: 0,
    size: 0,
    speed: 0,
    eta: 0,
    node: '',
    colo: '',
    threads: 0,
    filePath: '',
    gameFolder: '',
    error: '',
    conflicts: [],
    createdGameIds: [],
    logs: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  taskLog(
    task,
    links.length > 1 ? `已加入下载队列（${links.length} 个链接，按顺序下载）` : '已加入下载队列',
  );
  downloads.push(task);
  saveDownloads();
  pumpDownloads();
  return task;
}

module.exports = { createDownloadTask };
