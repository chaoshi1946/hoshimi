'use strict';

const { AppError } = require('../../shared/errors');
const { resolveRel, isFile, pathKey } = require('../../shared/path-utils');
const { createGameFromInfo } = require('../../domain/game/factory');

async function addLocalGames(
  {
    folderPath,
    overwrite = false,
    detectUnits,
    findConflicts,
    removeConflicts,
    getGames,
    pushGame,
    catalog,
    knownAppFor,
    setCover,
    saveGames,
    autoEnrich = false,
    hasApiKey = false,
    enrichGames,
    friendlyError,
  },
) {
  const units = await detectUnits(folderPath, { withMeta: true });
  const validUnits = units.filter((info) => info.candidates.length > 0 || info.hasGameData);
  if (!validUnits.length) {
    throw new AppError('这个文件夹里没有检测到游戏入口', 400, 'NOT_A_GAME');
  }

  const allConflicts = [];
  const seenConflicts = new Set();
  for (const info of validUnits) {
    for (const conflict of findConflicts(info)) {
      if (seenConflicts.has(conflict.gameId)) continue;
      seenConflicts.add(conflict.gameId);
      allConflicts.push(conflict);
    }
  }
  if (allConflicts.length && !overwrite) {
    const error = new AppError('检测到可能重复的游戏，请确认是否覆盖', 409, 'GAME_CONFLICT');
    error.details = { conflicts: allConflicts };
    throw error;
  }
  if (allConflicts.length && overwrite) {
    removeConflicts(allConflicts);
  }

  const created = [];
  const skipped = [];
  for (const info of validUnits) {
    const key = pathKey(info.folderPath);
    if (getGames().some((game) => pathKey(game.folderPath) === key)) {
      skipped.push(info.folderName);
      continue;
    }
    const catalogEntry = (catalog.games || {})[info.folderName] || null;
    const game = createGameFromInfo(info, {
      catalogEntry,
      known: knownAppFor(info),
      now: Date.now,
    });
    const cover = catalogEntry?.cover ? resolveRel(info.folderPath, catalogEntry.cover) : null;
    if (cover && isFile(cover)) setCover(game, cover, 'catalog');
    pushGame(game);
    created.push(game);
  }
  if (!created.length) {
    throw new AppError('这个文件夹里的应用已经在库里了', 409, 'ALREADY_EXISTS');
  }
  saveGames();

  if (autoEnrich && hasApiKey) {
    for (const game of created) {
      const known = (catalog.games || {})[game.folderName];
      if (known) continue;
      try {
        await enrichGames([game], null);
      } catch (error) {
        game.aiError = friendlyError(error);
        saveGames();
      }
    }
  }

  return { created, skipped };
}

module.exports = { addLocalGames };
