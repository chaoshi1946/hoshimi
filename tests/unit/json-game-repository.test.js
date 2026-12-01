'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JsonGameRepository } = require('../../src/server/infrastructure/persistence/json-game-repository');

test('json game repository round-trips normalized games', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-games-'));
  const file = path.join(directory, 'games.json');
  const repository = new JsonGameRepository(file);
  repository.save([
    {
      id: 'g_test',
      folderPath: 'D:\\Games\\Test',
      folderName: 'Test_ver1.2',
    },
  ]);
  const loaded = repository.load();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].name, 'Test');
  assert.equal(loaded[0].favorite, false);
  assert.equal(loaded[0].entry, null);
  fs.rmSync(directory, { recursive: true, force: true });
});

test('json game repository ignores malformed entries', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-games-'));
  const file = path.join(directory, 'games.json');
  fs.writeFileSync(file, JSON.stringify({ games: [{ id: 'bad' }, null, { id: 'g_ok', folderPath: 'D:\\Game' }] }));
  const repository = new JsonGameRepository(file);
  const loaded = repository.load();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, 'g_ok');
  fs.rmSync(directory, { recursive: true, force: true });
});
