'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { refreshExistingGame } = require('../../src/server/application/scan/refresh-game');

function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-refresh-'));
  fs.writeFileSync(path.join(folder, 'game.exe'), 'fixture');
  return folder;
}

function existing(folder) {
  return {
    id: 'g_test',
    folderPath: folder,
    folderName: 'Old',
    name: 'Old Name',
    description: 'Old description',
    originalTitle: '',
    tags: ['old'],
    accent: ['#111111', '#222222'],
    entry: null,
    coverPath: null,
    coverOptions: [],
    source: 'auto',
    userEdited: { name: false, description: false, tags: false, entry: false },
    folderMissing: true,
    candidates: [],
    lowConfidence: true,
  };
}

test('refreshExistingGame applies catalog metadata and repairs entry', () => {
  const folder = fixture();
  const game = existing(folder);
  const info = {
    folderName: 'New Folder',
    folderPath: folder,
    candidates: [{ path: 'game.exe', name: 'game.exe' }],
    lowConfidence: false,
  };
  const covers = [];
  refreshExistingGame(game, info, {
    name: 'Catalog',
    description: 'Catalog description',
    tags: ['tag'],
    accent: ['#333333', '#444444'],
    originalTitle: 'Original',
  }, { now: () => 123, setCover: (...args) => covers.push(args) });
  assert.equal(game.folderName, 'New Folder');
  assert.equal(game.folderMissing, false);
  assert.equal(game.name, 'Catalog');
  assert.equal(game.source, 'catalog');
  assert.equal(game.description, 'Catalog description');
  assert.deepEqual(game.tags, ['tag']);
  assert.deepEqual(game.accent, ['#333333', '#444444']);
  assert.equal(game.originalTitle, 'Original');
  assert.equal(game.entry, 'game.exe');
  assert.equal(game.updatedAt, 123);
  assert.equal(covers.length, 0);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('refreshExistingGame respects user edits', () => {
  const folder = fixture();
  const game = existing(folder);
  game.userEdited = { name: true, description: true, tags: true, entry: true };
  game.entry = 'missing.exe';
  const info = {
    folderName: 'Folder',
    candidates: [{ path: 'game.exe', name: 'game.exe' }],
    lowConfidence: false,
  };
  refreshExistingGame(game, info, { name: 'Catalog', description: 'Desc', tags: ['tag'] });
  assert.equal(game.name, 'Old Name');
  assert.equal(game.description, 'Old description');
  assert.deepEqual(game.tags, ['old']);
  assert.equal(game.entry, 'missing.exe');
  fs.rmSync(folder, { recursive: true, force: true });
});

test('refreshExistingGame sets a catalog cover only when missing', () => {
  const folder = fixture();
  fs.writeFileSync(path.join(folder, 'cover.jpg'), 'image');
  const game = existing(folder);
  const covers = [];
  refreshExistingGame(
    game,
    { folderName: 'Folder', candidates: [], lowConfidence: false },
    { cover: 'cover.jpg' },
    { setCover: (...args) => covers.push(args) },
  );
  assert.equal(covers.length, 1);
  assert.equal(covers[0][1], path.join(folder, 'cover.jpg'));
  assert.equal(covers[0][2], 'catalog');
  fs.rmSync(folder, { recursive: true, force: true });
});
