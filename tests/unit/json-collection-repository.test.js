'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JsonCollectionRepository } = require('../../src/server/infrastructure/persistence/json-collection-repository');

test('collection repository normalizes folders and deduplicates game ids', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-collections-'));
  const file = path.join(directory, 'collections.json');
  fs.writeFileSync(
    file,
    JSON.stringify({
      folders: [
        { id: 'default', name: 'x', gameIds: ['g1', 'g1', 2] },
        { id: 'c1', name: 'Custom', gameIds: ['g2'] },
        null,
      ],
    }),
  );
  const repository = new JsonCollectionRepository(file);
  const loaded = repository.load();
  assert.equal(loaded.folders.length, 2);
  assert.equal(loaded.folders[0].system, true);
  assert.deepEqual(loaded.folders[0].gameIds, ['g1', '2']);
  fs.rmSync(directory, { recursive: true, force: true });
});

test('collection repository round-trips folders', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-collections-'));
  const file = path.join(directory, 'collections.json');
  const repository = new JsonCollectionRepository(file);
  repository.save({ folders: [{ id: 'c1', name: 'Custom', system: false, createdAt: 1, gameIds: ['g1'] }] });
  const loaded = repository.load();
  assert.equal(loaded.folders.length, 1);
  assert.equal(loaded.folders[0].name, 'Custom');
  assert.deepEqual(loaded.folders[0].gameIds, ['g1']);
  fs.rmSync(directory, { recursive: true, force: true });
});
