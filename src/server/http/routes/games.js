'use strict';

const { AppError } = require('../../shared/errors');
const { readBody } = require('../../infrastructure/http/body');
const { sendJson } = require('../../infrastructure/http/response');
const { applyGamePatch } = require('../../application/game/update-game');
const { deleteGame } = require('../../application/game/delete-game');

async function handleGameRoutes({
  req,
  res,
  method,
  pathname,
  getGames,
  setGames,
  findGame,
  setDefaultMembership,
  saveCollections,
  saveGames,
  presentGame,
  presentCollections,
  removeGameFromCollections,
  running,
  launchGame,
}) {
  const gameMatch = pathname.match(/^\/api\/games\/([^/]+)$/);
  if (gameMatch) {
    const game = findGame(gameMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    if (method === 'PATCH') {
      const body = await readBody(req);
      const { favoriteChanged } = applyGamePatch(game, body);
      if (favoriteChanged) {
        setDefaultMembership(game.id, game.favorite);
        saveCollections();
      }
      game.updatedAt = Date.now();
      saveGames();
      sendJson(res, 200, {
        ok: true,
        game: presentGame(game),
        collections: presentCollections(),
      });
      return true;
    }
    if (method === 'DELETE') {
      setGames(deleteGame(getGames(), game.id, { running: running.has(game.id) }));
      removeGameFromCollections(game.id);
      saveGames();
      saveCollections();
      sendJson(res, 200, { ok: true, collections: presentCollections() });
      return true;
    }
  }

  const launchMatch = pathname.match(/^\/api\/games\/([^/]+)\/launch$/);
  if (method === 'POST' && launchMatch) {
    const game = findGame(launchMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    const result = launchGame(game);
    sendJson(res, 200, { ok: true, ...result, game: presentGame(game) });
    return true;
  }

  return false;
}

module.exports = { handleGameRoutes };
