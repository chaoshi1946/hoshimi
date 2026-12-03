'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { AppError } = require('../../shared/errors');
const { isDirectory, pathKey } = require('../../shared/path-utils');
const { DATA_DIR } = require('../../config/paths');
const { readBody } = require('../../infrastructure/http/body');
const { sendJson } = require('../../infrastructure/http/response');


async function handleRootRoutes({
  req,
  res,
  method,
  pathname,
  query,
  settings,
  saveSettings,
  monitoredRoots,
  presentSettings,
  listRootFolders,
  games,
}) {
  if (method === 'GET' && pathname === '/api/roots') {
    sendJson(res, 200, { ok: true, roots: monitoredRoots() });
    return true;
  }

  if (method === 'POST' && pathname === '/api/roots/default') {
    const root = path.join(DATA_DIR, 'library');
    await fs.promises.mkdir(root, { recursive: true });
    if (!Array.isArray(settings.monitorRoots)) settings.monitorRoots = [];
    if (!settings.monitorRoots.some((item) => pathKey(item) === pathKey(root))) {
      settings.monitorRoots.push(root);
    }
    settings.rootsOnboarded = true;
    if (!settings.root || !isDirectory(settings.root)) settings.root = root;
    saveSettings();
    sendJson(res, 200, {
      ok: true,
      defaultRoot: root,
      roots: monitoredRoots(),
      settings: presentSettings(),
    });
    return true;
  }
  if (method === 'POST' && pathname === '/api/roots') {
    const body = await readBody(req);
    const root = path.resolve(String(body.path || '').trim());
    if (!isDirectory(root)) throw new AppError('目录不存在：' + root, 400, 'ROOT_NOT_FOUND');
    if (!Array.isArray(settings.monitorRoots)) settings.monitorRoots = [];
    if (!settings.monitorRoots.some((item) => pathKey(item) === pathKey(root))) {
      settings.monitorRoots.push(root);
    }
    if (!settings.root || !isDirectory(settings.root)) settings.root = root;
    settings.rootsOnboarded = true;
    saveSettings();
    sendJson(res, 200, {
      ok: true,
      roots: monitoredRoots(),
      settings: presentSettings(),
    });
    return true;
  }

  if (method === 'DELETE' && pathname === '/api/roots') {
    const body = await readBody(req);
    const root = path.resolve(String(body.path || '').trim());
    const roots = monitoredRoots().filter((item) => pathKey(item) !== pathKey(root));
    settings.monitorRoots = roots;
    settings.rootsOnboarded = true;
    if (pathKey(settings.root) === pathKey(root) || !roots.length) settings.root = roots[0] || '';
    saveSettings();
    sendJson(res, 200, {
      ok: true,
      roots: monitoredRoots(),
      settings: presentSettings(),
    });
    return true;
  }

  if (method === 'GET' && pathname === '/api/folders') {
    const root = query.get('root') || settings.root;
    if (!root) { sendJson(res, 200, { root: '', folders: [] }); return true; }
    const names = await listRootFolders(root);
    const indexed = new Set(games.map((game) => pathKey(game.folderPath)));
    const folders = names.map((name) => {
      const folderPath = path.join(root, name);
      return {
        name,
        path: folderPath,
        indexed: indexed.has(pathKey(folderPath)),
      };
    });
    sendJson(res, 200, { root, folders });
    return true;
  }

  return false;
}

module.exports = { handleRootRoutes };
