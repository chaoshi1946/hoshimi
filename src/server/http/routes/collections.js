'use strict';

const crypto = require('node:crypto');
const { AppError } = require('../../shared/errors');
const { readBody } = require('../../infrastructure/http/body');
const { sendJson } = require('../../infrastructure/http/response');

async function handleCollectionRoutes({
  req,
  res,
  method,
  pathname,
  collections,
  games,
  saveCollections,
  saveGames,
  presentCollections,
}) {
  if (method === 'GET' && pathname === '/api/collections') {
    sendJson(res, 200, { ok: true, collections: presentCollections() });
    return true;
  }

  if (method === 'POST' && pathname === '/api/collections') {
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 30);
    if (!name) throw new AppError('收藏夹名称不能为空', 400, 'EMPTY_NAME');
    if (collections.folders.some((folder) => folder.name === name)) {
      throw new AppError('已经有同名收藏夹了', 409, 'DUPLICATE_COLLECTION');
    }
    const folder = {
      id: 'col_' + crypto.randomBytes(4).toString('hex'),
      name,
      system: false,
      createdAt: Date.now(),
      gameIds: [],
    };
    collections.folders.push(folder);
    saveCollections();
    sendJson(res, 200, { ok: true, collection: folder, collections: presentCollections() });
    return true;
  }

  const collectionGamesMatch = pathname.match(/^\/api\/collections\/([^/]+)\/games$/);
  if (method === 'POST' && collectionGamesMatch) {
    const folder = collections.folders.find(
      (item) => item.id === decodeURIComponent(collectionGamesMatch[1]),
    );
    if (!folder) throw new AppError('收藏夹不存在', 404, 'COLLECTION_NOT_FOUND');
    const body = await readBody(req);
    const rawIds = Array.isArray(body.gameIds) ? body.gameIds : [body.gameId];
    const ids = [...new Set(rawIds.map(String))].filter((id) => games.some((game) => game.id === id));
    if (!ids.length) throw new AppError('没有可加入的游戏', 400, 'EMPTY_GAMES');
    for (const id of ids) {
      if (!folder.gameIds.includes(id)) folder.gameIds.push(id);
      if (folder.id === 'default') {
        const game = games.find((item) => item.id === id);
        if (game) game.favorite = true;
      }
    }
    saveCollections();
    saveGames();
    sendJson(res, 200, { ok: true, collection: folder, collections: presentCollections() });
    return true;
  }

  const collectionGameMatch = pathname.match(/^\/api\/collections\/([^/]+)\/games\/([^/]+)$/);
  if (method === 'DELETE' && collectionGameMatch) {
    const folder = collections.folders.find(
      (item) => item.id === decodeURIComponent(collectionGameMatch[1]),
    );
    if (!folder) throw new AppError('收藏夹不存在', 404, 'COLLECTION_NOT_FOUND');
    const gameId = decodeURIComponent(collectionGameMatch[2]);
    folder.gameIds = folder.gameIds.filter((id) => id !== gameId);
    if (folder.id === 'default') {
      const game = games.find((item) => item.id === gameId);
      if (game) game.favorite = false;
    }
    saveCollections();
    saveGames();
    sendJson(res, 200, { ok: true, collection: folder, collections: presentCollections() });
    return true;
  }

  const collectionMatch = pathname.match(/^\/api\/collections\/([^/]+)$/);
  if (collectionMatch) {
    const folder = collections.folders.find(
      (item) => item.id === decodeURIComponent(collectionMatch[1]),
    );
    if (!folder) throw new AppError('收藏夹不存在', 404, 'COLLECTION_NOT_FOUND');
    if (method === 'PATCH') {
      if (folder.system) throw new AppError('默认收藏夹不能重命名', 400, 'SYSTEM_COLLECTION');
      const body = await readBody(req);
      const name = String(body.name || '').trim().slice(0, 30);
      if (!name) throw new AppError('收藏夹名称不能为空', 400, 'EMPTY_NAME');
      if (collections.folders.some((item) => item.id !== folder.id && item.name === name)) {
        throw new AppError('已经有同名收藏夹了', 409, 'DUPLICATE_COLLECTION');
      }
      folder.name = name;
      saveCollections();
      sendJson(res, 200, { ok: true, collection: folder, collections: presentCollections() });
      return true;
    }
    if (method === 'DELETE') {
      if (folder.system) throw new AppError('默认收藏夹不能删除', 400, 'SYSTEM_COLLECTION');
      collections.folders = collections.folders.filter((item) => item.id !== folder.id);
      saveCollections();
      sendJson(res, 200, { ok: true, collections: presentCollections() });
      return true;
    }
  }

  return false;
}

module.exports = { handleCollectionRoutes };
