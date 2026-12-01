'use strict';

const { pathKey } = require('../../shared/path-utils');
const { nameKey } = require('./entry-scoring');
const { createScanner } = require('../scanning/folder-scanner');

const { infoSignature, entrySignature } = createScanner();

function findGameConflicts(info, games, { ignoreIds = [] } = {}) {
  const ignore = new Set(ignoreIds);
  const incomingPath = pathKey(info.folderPath);
  const incomingSignature = infoSignature(info);
  const incomingName = nameKey(info.folderName);
  const conflicts = [];

  for (const game of games) {
    if (ignore.has(game.id)) continue;
    const reasons = [];
    if (pathKey(game.folderPath) === incomingPath) reasons.push('文件夹已在库中');
    const existingSignature = entrySignature(game.folderPath, game.entry);
    if (!reasons.length && incomingSignature && existingSignature && incomingSignature === existingSignature) {
      reasons.push('启动文件签名相同');
    }
    if (!reasons.length && incomingName) {
      const existingNames = new Set([nameKey(game.name), nameKey(game.folderName)].filter(Boolean));
      if (existingNames.has(incomingName)) reasons.push('名称看起来是同一部游戏');
    }
    if (reasons.length) {
      conflicts.push({
        gameId: game.id,
        name: game.name,
        folderPath: game.folderPath,
        reasons,
      });
    }
  }
  return conflicts;
}

module.exports = { findGameConflicts };
