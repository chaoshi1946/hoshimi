'use strict';

const { readJsonSync, writeJsonAtomic } = require('../fs/json-store');

function normalizeDownloadLink(link, fallbackStatus = 'queued') {
  const url = String(link?.url || '').trim();
  const rawMirrors = Array.isArray(link?.mirrors) ? link.mirrors : [];
  const rawUrls = Array.isArray(link?.urls) && link.urls.length ? link.urls : [url, ...rawMirrors];
  const urls = [...new Set(rawUrls.map((value) => String(value || '').trim()).filter(Boolean))];
  return {
    url: urls[0] || url,
    urls,
    mirrors: urls.slice(1),
    routes: Array.isArray(link?.routes) ? link.routes : [],
    selectedUrl: String(link?.selectedUrl || ''),
    selectedHost: String(link?.selectedHost || ''),
    selectedIp: String(link?.selectedIp || ''),
    filename: String(link?.filename || '').trim(),
    status: link?.status || fallbackStatus,
    progress: Number(link?.progress) || 0,
    got: Number(link?.got) || 0,
    size: Number(link?.size) || 0,
    speed: Number(link?.speed) || 0,
    eta: Number(link?.eta) || 0,
    node: link?.node || '',
    colo: link?.colo || '',
    threads: Number(link?.threads) || 0,
    filePath: link?.filePath || '',
    error: link?.error || '',
  };
}

class JsonDownloadRepository {
  constructor(file) {
    this.file = file;
  }

  load() {
    const raw = readJsonSync(this.file, null);
    const list = Array.isArray(raw?.downloads) ? raw.downloads : [];
    return list
      .filter((task) => task && task.id)
      .map((task) => {
        const links = (
          Array.isArray(task.links) && task.links.length
            ? task.links
            : [{
                url: task.url,
                filename: task.filename,
                status: task.status === 'done' ? 'done' : task.status,
                progress: task.progress,
                got: task.got,
                size: task.size,
                filePath: task.filePath,
                node: task.node,
                colo: task.colo,
                threads: task.threads,
                error: task.error,
              }]
        ).map((link) => normalizeDownloadLink(link));

        for (const link of links) {
          if (['probing', 'downloading', 'extracting', 'processing'].includes(link.status)) {
            link.status = 'interrupted';
          }
        }
        const currentIndex = Math.min(
          Math.max(0, Number(task.currentIndex) || 0),
          Math.max(0, links.length - 1),
        );
        return {
          ...task,
          title: task.title || task.filename || links[0]?.filename || '下载任务',
          links,
          currentIndex,
          logs: Array.isArray(task.logs) ? task.logs.slice(-80) : [],
          status: ['probing', 'downloading', 'extracting', 'processing'].includes(task.status)
            ? 'interrupted'
            : task.status,
          progress: Number(task.progress) || 0,
          got: Number(task.got) || 0,
          size: Number(task.size) || 0,
          speed: 0,
          eta: 0,
        };
      });
  }

  save(downloads) {
    writeJsonAtomic(this.file, { version: 1, updatedAt: Date.now(), downloads });
  }
}

module.exports = { JsonDownloadRepository, normalizeDownloadLink };
