'use strict';

const path = require('node:path');
const { pathKey } = require('../../shared/path-utils');

async function discoverScanEntries(roots, { listRootFolders, log }) {
  const entries = [];
  const seenFolders = new Set();
  for (const root of roots) {
    log(`主文件夹：${root}`, 'muted');
    try {
      const names = await listRootFolders(root);
      for (const name of names) {
        const folderPath = path.join(root, name);
        const key = pathKey(folderPath);
        if (seenFolders.has(key)) continue;
        seenFolders.add(key);
        entries.push({ root, name, folderPath });
      }
    } catch (error) {
      log(`读取主文件夹失败「${root}」：${error.message}`, 'error');
    }
  }
  return entries;
}

module.exports = { discoverScanEntries };
