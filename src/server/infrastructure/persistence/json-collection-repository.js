'use strict';

const { readJsonSync, writeJsonAtomic } = require('../fs/json-store');

class JsonCollectionRepository {
  constructor(file) {
    this.file = file;
  }

  load() {
    const raw = readJsonSync(this.file, null);
    const folders = Array.isArray(raw?.folders) ? raw.folders : [];
    return {
      version: 1,
      folders: folders
        .filter((folder) => folder && folder.id)
        .map((folder) => ({
          id: String(folder.id),
          name: String(folder.name || '收藏夹').slice(0, 30),
          system: !!folder.system || folder.id === 'default',
          createdAt: Number(folder.createdAt) || Date.now(),
          gameIds: Array.isArray(folder.gameIds)
            ? [...new Set(folder.gameIds.map(String))]
            : [],
        })),
    };
  }

  save(collections) {
    writeJsonAtomic(this.file, {
      version: 1,
      updatedAt: Date.now(),
      folders: collections.folders,
    });
  }
}

module.exports = { JsonCollectionRepository };
