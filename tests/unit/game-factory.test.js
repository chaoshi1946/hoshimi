'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createGameFromInfo } = require('../../src/server/domain/game/factory');

function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-factory-'));
  fs.writeFileSync(path.join(folder, 'game.exe'), 'fixture');
  return folder;
}

const info = (folder) => ({
  folderPath: folder,
  folderName: 'Game_ver1.2',
  candidates: [{ path: 'game.exe', name: 'game.exe' }],
  lowConfidence: false,
});

test('factory builds an auto game and resolves its entry', () => {
  const folder = fixture();
  const game = createGameFromInfo(info(folder), { now: () => 123 });
  assert.equal(game.name, 'Game');
  assert.equal(game.source, 'auto');
  assert.equal(game.entry, 'game.exe');
  assert.equal(game.createdAt, 123);
  assert.equal(game.knownApp, false);
  assert.equal(game.accent.length, 2);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('factory applies catalog metadata and cover entry', () => {
  const folder = fixture();
  const game = createGameFromInfo(info(folder), {
    now: () => 123,
    catalogEntry: {
      name: 'Catalog Name',
      originalTitle: 'Original',
      description: 'Description',
      tags: ['tag'],
      accent: ['#111111', '#222222'],
      entry: 'game.exe',
    },
  });
  assert.equal(game.name, 'Catalog Name');
  assert.equal(game.originalTitle, 'Original');
  assert.equal(game.description, 'Description');
  assert.deepEqual(game.tags, ['tag']);
  assert.deepEqual(game.accent, ['#111111', '#222222']);
  assert.equal(game.source, 'catalog');
  assert.equal(game.entry, 'game.exe');
  fs.rmSync(folder, { recursive: true, force: true });
});

test('factory uses known app metadata as fallback', () => {
  const folder = fixture();
  const game = createGameFromInfo(info(folder), {
    now: () => 123,
    known: { name: 'Known', originalTitle: 'Known Original' },
  });
  assert.equal(game.name, 'Known');
  assert.equal(game.originalTitle, 'Known Original');
  assert.equal(game.knownApp, true);
  assert.equal(game.knownName, 'Known');
  fs.rmSync(folder, { recursive: true, force: true });
});
