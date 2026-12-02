'use strict';

const { genId, cleanFolderName, paletteFor } = require('./identity');
const { normalizeGame } = require('./model');
const { chooseEntry } = require('./entry');

function createGameFromInfo(info, { catalogEntry = null, known = null, now = Date.now, id = null } = {}) {
  const game = normalizeGame({
    id: id || genId(info.folderPath),
    folderPath: info.folderPath,
    folderName: info.folderName,
    name: catalogEntry?.name || known?.name || cleanFolderName(info.folderName),
    originalTitle: catalogEntry?.originalTitle || known?.originalTitle || '',
    companies: catalogEntry?.companies || known?.companies || [],
    edition: catalogEntry?.edition || known?.edition || '',
    releaseYear: catalogEntry?.releaseYear || known?.releaseYear || null,
    description: catalogEntry?.description || known?.description || '',
    tags: catalogEntry?.tags || known?.tags || [],
    accent: catalogEntry?.accent || paletteFor(catalogEntry?.name || known?.name || info.folderName),
    knownApp: !!known,
    knownName: known?.name || '',
    knownOriginalTitle: known?.originalTitle || '',
    createdAt: now(),
    source: catalogEntry ? 'catalog' : 'auto',
    candidates: info.candidates,
    lowConfidence: info.lowConfidence,
  });
  const picked = chooseEntry(
    { ...game, folderPath: info.folderPath, candidates: info.candidates },
    catalogEntry,
  );
  game.entry = picked.entry;
  return game;
}

module.exports = { createGameFromInfo };
