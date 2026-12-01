'use strict';

const { resolveRel, isInside, isFile } = require('../../shared/path-utils');

function chooseEntry(game, catalogEntry) {
  if (catalogEntry?.entry) {
    const absolute = resolveRel(game.folderPath, catalogEntry.entry);
    if (absolute && isInside(game.folderPath, absolute) && isFile(absolute)) {
      return {
        entry: catalogEntry.entry,
        candidate: game.candidates.find((candidate) => candidate.path === catalogEntry.entry) || null,
      };
    }
  }
  const best = (game.candidates || []).find((candidate) => {
    const absolute = resolveRel(game.folderPath, candidate.path);
    return !!(absolute && isInside(game.folderPath, absolute) && isFile(absolute));
  });
  return best ? { entry: best.path, candidate: best } : { entry: null, candidate: null };
}

module.exports = { chooseEntry };
