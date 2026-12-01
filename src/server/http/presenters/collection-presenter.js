'use strict';

function presentCollections(collections) {
  return {
    folders: collections.folders.map((folder) => ({
      id: folder.id,
      name: folder.name,
      system: !!folder.system,
      createdAt: folder.createdAt,
      count: folder.gameIds.length,
      gameIds: [...folder.gameIds],
    })),
  };
}

module.exports = { presentCollections };
