'use strict';

const { resolveRel, isFile } = require('../../shared/path-utils');
const { createGameFromInfo } = require('../../domain/game/factory');

function prepareNewScanGame(
  info,
  {
    catalogEntry = null,
    known = null,
    conflicts = [],
    now = Date.now,
    setCover = () => {},
  } = {},
) {
  if (conflicts.length) {
    return { skipped: true, conflicts, game: null };
  }
  const game = createGameFromInfo(info, { catalogEntry, known, now });
  const cover = catalogEntry?.cover ? resolveRel(info.folderPath, catalogEntry.cover) : null;
  if (cover && isFile(cover)) setCover(game, cover, 'catalog');
  return { skipped: false, conflicts, game };
}

module.exports = { prepareNewScanGame };
