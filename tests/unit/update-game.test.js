'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { applyGamePatch } = require('../../src/server/application/game/update-game');

function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-update-'));
  fs.writeFileSync(path.join(folder, 'game.exe'), 'fixture');
  return folder;
}

function game(folder) {
  return {
    id: 'g_test',
    folderPath: folder,
    name: 'Old',
    originalTitle: '',
    releaseYear: null,
    description: '',
    tags: [],
    companies: [],
    entry: null,
    userEdited: { name: false, description: false, tags: false, entry: false, releaseYear: false, companies: false },
    favorite: false,
    args: '',
    runAsAdmin: false,
    accent: ['#111111', '#222222'],
  };
}

test('patch applies editable fields and editor flags', () => {
  const folder = fixture();
  const value = game(folder);
  const result = applyGamePatch(value, {
    name: '  New Name  ',
    description: ' Desc ',
    originalTitle: ' Original ',
    releaseYear: '2019',
    ageRating: 'R18',
    textLength: '120.5',
    playTimeNormal: '8',
    playTimeSlow: '20',
    tags: [' one ', '', 2, ' two '],
    companies: [' AliceSoft ', '', ' Eushully ', 3],
  });
  assert.equal(value.name, 'New Name');
  assert.equal(value.description, 'Desc');
  assert.equal(value.originalTitle, 'Original');
  assert.equal(value.releaseYear, 2019);
  assert.equal(value.ageRating, 'R18');
  assert.equal(value.textLength, 120.5);
  assert.equal(value.playTimeNormal, 8);
  assert.equal(value.playTimeSlow, 20);
  assert.deepEqual(value.tags, ['one', 'two']);
  assert.deepEqual(value.companies, ['AliceSoft', 'Eushully']);
  assert.equal(value.userEdited.name, true);
  assert.equal(value.userEdited.description, true);
  assert.equal(value.userEdited.tags, true);
  assert.equal(value.userEdited.releaseYear, true);
  assert.equal(value.userEdited.companies, true);
  assert.equal(result.favoriteChanged, false);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('patch validates and clears release year', () => {
  const folder = fixture();
  const value = game(folder);
  applyGamePatch(value, { releaseYear: '2019' });
  applyGamePatch(value, { releaseYear: '' });
  assert.equal(value.releaseYear, null);
  assert.equal(value.userEdited.releaseYear, true);
  assert.throws(
    () => applyGamePatch(value, { releaseYear: '20x0' }),
    (error) => error.code === 'INVALID_RELEASE_YEAR',
  );
  fs.rmSync(folder, { recursive: true, force: true });
});

test('patch validates reference length and play time', () => {
  const folder = fixture();
  const value = game(folder);
  applyGamePatch(value, { textLength: '30', playTimeNormal: '5', playTimeSlow: '15' });
  assert.equal(value.textLength, 30);
  assert.equal(value.playTimeNormal, 5);
  assert.equal(value.playTimeSlow, 15);
  applyGamePatch(value, { textLength: '', playTimeNormal: '', playTimeSlow: '' });
  assert.equal(value.textLength, null);
  assert.equal(value.playTimeNormal, null);
  assert.equal(value.playTimeSlow, null);
  assert.throws(
    () => applyGamePatch(value, { textLength: '0' }),
    (error) => error.code === 'INVALID_TEXT_LENGTH',
  );
  assert.throws(
    () => applyGamePatch(value, { ageRating: 'R21' }),
    (error) => error.code === 'INVALID_AGE_RATING',
  );
  fs.rmSync(folder, { recursive: true, force: true });
});

test('patch validates non-empty name', () => {
  const folder = fixture();
  assert.throws(
    () => applyGamePatch(game(folder), { name: '   ' }),
    (error) => error.code === 'EMPTY_NAME',
  );
  fs.rmSync(folder, { recursive: true, force: true });
});

test('patch accepts a valid entry and rejects traversal', () => {
  const folder = fixture();
  const value = game(folder);
  applyGamePatch(value, { entry: 'game.exe' });
  assert.equal(value.entry, 'game.exe');
  assert.equal(value.userEdited.entry, true);
  assert.throws(
    () => applyGamePatch(value, { entry: '../outside.exe' }),
    (error) => error.code === 'ENTRY_NOT_FOUND',
  );
  fs.rmSync(folder, { recursive: true, force: true });
});

test('favorite changes are reported for collection synchronization', () => {
  const folder = fixture();
  const value = game(folder);
  const result = applyGamePatch(value, { favorite: true });
  assert.equal(value.favorite, true);
  assert.equal(result.favoriteChanged, true);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('patch can clear entry and clamps tags', () => {
  const folder = fixture();
  const value = game(folder);
  value.entry = 'game.exe';
  applyGamePatch(value, {
    entry: '',
    tags: Array.from({ length: 20 }, (_, index) => `tag${index}`),
    args: 'x'.repeat(600),
  });
  assert.equal(value.entry, null);
  assert.equal(value.tags.length, 12);
  assert.equal(value.args.length, 500);
  fs.rmSync(folder, { recursive: true, force: true });
});
