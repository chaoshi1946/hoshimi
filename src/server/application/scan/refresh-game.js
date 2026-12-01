'use strict';

const { chooseEntry } = require('../../domain/game/entry');
const { resolveRel, isInside, isFile } = require('../../shared/path-utils');

function refreshExistingGame(
  game,
  info,
  catalogEntry,
  {
    now = Date.now,
    setCover = () => {},
  } = {},
) {
  game.folderName = info.folderName;
  game.folderMissing = false;
  game.candidates = info.candidates;
  game.lowConfidence = info.lowConfidence;

  if (!game.userEdited.name && game.source !== 'ai' && catalogEntry?.name) {
    game.name = catalogEntry.name;
    game.source = 'catalog';
  }
  if (!game.userEdited.description && game.source !== 'ai' && catalogEntry?.description) {
    game.description = catalogEntry.description;
  }
  if (!game.userEdited.tags && catalogEntry?.tags?.length) {
    game.tags = catalogEntry.tags.slice(0, 12);
  }
  if (catalogEntry?.accent?.length >= 2) game.accent = catalogEntry.accent;
  if (catalogEntry?.originalTitle) game.originalTitle = catalogEntry.originalTitle;
  if (
    !game.userEdited.releaseYear &&
    catalogEntry?.releaseYear &&
    !game.releaseYear
  ) {
    game.releaseYear = catalogEntry.releaseYear;
  }

  const currentEntryAbsolute = game.entry ? resolveRel(game.folderPath, game.entry) : null;
  if (!game.userEdited.entry && (!currentEntryAbsolute || !isFile(currentEntryAbsolute))) {
    const picked = chooseEntry({ ...game, candidates: info.candidates }, catalogEntry);
    game.entry = picked.entry;
  }
  if (!game.coverPath || !isFile(game.coverPath)) {
    const cover = catalogEntry?.cover ? resolveRel(game.folderPath, catalogEntry.cover) : null;
    if (cover && isFile(cover)) setCover(game, cover, 'catalog');
  }
  game.updatedAt = now();
  return game;
}

module.exports = { refreshExistingGame };
