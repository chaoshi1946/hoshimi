'use strict';

function presentDownloads(downloads) {
  return downloads
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map((task) => ({
      id: task.id,
      title: task.title || task.filename || '下载任务',
      url: task.links?.[0]?.url || task.url || '',
      filename: task.links?.[task.currentIndex]?.filename || task.filename || '',
      currentIndex: Number(task.currentIndex) || 0,
      links: (task.links || []).map((link) => ({
        url: link.url,
        urls: Array.isArray(link.urls) ? link.urls : [link.url].filter(Boolean),
        mirrors: Array.isArray(link.mirrors) ? link.mirrors : [],
        routes: Array.isArray(link.routes) ? link.routes : [],
        selectedUrl: link.selectedUrl || '',
        selectedHost: link.selectedHost || '',
        selectedIp: link.selectedIp || '',
        filename: link.filename || '',
        status: link.status,
        progress: Number(link.progress) || 0,
        got: Number(link.got) || 0,
        size: Number(link.size) || 0,
        speed: Number(link.speed) || 0,
        eta: Number(link.eta) || 0,
        node: link.node || '',
        colo: link.colo || '',
        threads: Number(link.threads) || 0,
        filePath: link.filePath || '',
        error: link.error || '',
      })),
      targetDir: task.targetDir,
      autoExtract: task.autoExtract !== false,
      autoAdd: task.autoAdd !== false,
      status: task.status,
      progress: Number(task.progress) || 0,
      got: Number(task.got) || 0,
      size: Number(task.size) || 0,
      speed: Number(task.speed) || 0,
      eta: Number(task.eta) || 0,
      node: task.node || '',
      colo: task.colo || '',
      threads: Number(task.threads) || 0,
      filePath: task.filePath || '',
      gameFolder: task.gameFolder || '',
      error: task.error || '',
      conflicts: Array.isArray(task.conflicts) ? task.conflicts : [],
      createdGameIds: Array.isArray(task.createdGameIds) ? task.createdGameIds : [],
      aiJobId: task.aiJobId || '',
      logs: (task.logs || []).slice(-30),
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    }));
}

module.exports = { presentDownloads };
