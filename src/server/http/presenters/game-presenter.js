'use strict';

const path = require('node:path');
const { isDirectory, isFile, resolveRel } = require('../../shared/path-utils');

function presentGame(game, { isRunning = false } = {}) {
  const folderExists = isDirectory(game.folderPath);
  const entryAbsolute = game.entry ? resolveRel(game.folderPath, game.entry) : null;
  const entryExists = !!(entryAbsolute && isFile(entryAbsolute));
  const coverExists = !!(game.coverPath && isFile(game.coverPath));
  const candidates = (game.candidates || []).map((candidate) => {
    const absolute = resolveRel(game.folderPath, candidate.path);
    return {
      path: candidate.path,
      name: candidate.name || path.basename(candidate.path),
      size: candidate.size || 0,
      fileDescription: candidate.fileDescription || '',
      productName: candidate.productName || '',
      score: candidate.score || 0,
      reasons: candidate.reasons || [],
      exists: !!(absolute && isFile(absolute)),
    };
  });
  return {
    id: game.id,
    name: game.name,
    originalTitle: game.originalTitle,
    companies: Array.isArray(game.companies) ? game.companies : [],
    releaseYear: game.releaseYear || null,
    ageRating: game.ageRating || null,
    textLength: game.textLength || null,
    playTimeNormal: game.playTimeNormal || null,
    playTimeSlow: game.playTimeSlow || null,
    description: game.description,
    tags: game.tags,
    accent: game.accent,
    favorite: game.favorite,
    folderName: game.folderName,
    folderPath: game.folderPath,
    folderExists,
    entry: game.entry,
    entryExists,
    candidates,
    coverUrl: coverExists ? `/api/games/${game.id}/cover?v=${game.coverMtime || 0}` : null,
    coverWidth: game.coverWidth || 0,
    coverHeight: game.coverHeight || 0,
    coverCredit: game.coverCredit || '',
    coverOptions: (game.coverOptions || []).map((option) => ({
      id: option.id,
      url:
        '/api/games/' +
        game.id +
        '/cover/option/' +
        encodeURIComponent(option.id) +
        '?v=' +
        (option.addedAt || 0),
      source: option.source || 'custom',
      credit: option.credit || '',
      width: option.width || 0,
      height: option.height || 0,
      active: option.path === game.coverPath,
    })),
    playCount: game.playCount,
    playSeconds: game.playSeconds,
    lastPlayedAt: game.lastPlayedAt,
    createdAt: game.createdAt,
    updatedAt: game.updatedAt,
    args: game.args,
    runAsAdmin: game.runAsAdmin,
    source: game.source,
    aiAt: game.ai?.at || null,
    aiSources: Array.isArray(game.ai?.sources) ? game.ai.sources : [],
    aiError: game.aiError || null,
    running: !!isRunning,
    lowConfidence: game.lowConfidence,
  };
}

module.exports = { presentGame };
