'use strict';

const { readJsonSync, writeJsonAtomic } = require('../fs/json-store');
const { normalizeGame } = require('../../domain/game/model');

class JsonGameRepository {
  constructor(file) {
    this.file = file;
  }

  load() {
    const raw = readJsonSync(this.file, null);
    const list = Array.isArray(raw?.games) ? raw.games : [];
    return list
      .filter((game) => game && game.id && game.folderPath)
      .map(normalizeGame);
  }

  save(games) {
    writeJsonAtomic(this.file, { version: 1, updatedAt: Date.now(), games });
  }
}

module.exports = { JsonGameRepository };
