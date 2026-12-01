'use strict';

const { isInside, pathKey } = require('../../shared/path-utils');

function markMissingGames(games, roots, discoveredKeys, now = Date.now) {
  const marked = [];
  for (const game of games) {
    if (!roots.some((root) => isInside(root, game.folderPath))) continue;
    if (discoveredKeys.has(pathKey(game.folderPath))) continue;
    if (game.folderMissing) continue;
    game.folderMissing = true;
    game.updatedAt = now();
    marked.push(game);
  }
  return marked;
}

module.exports = { markMissingGames };
