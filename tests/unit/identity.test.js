'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  genId,
  cleanFolderName,
  paletteFor,
  hashString,
} = require('../../src/server/domain/game/identity');
const { splitArgs } = require('../../src/server/domain/launcher/args');

test('game identity is deterministic and case-insensitive', () => {
  const first = genId('D:\\Games\\Sakura no Uta');
  const second = genId('d:\\games\\sakura no uta\\');
  assert.equal(first, second);
  assert.match(first, /^g_[0-9a-f]{12}$/);
});

test('cleanFolderName preserves the legacy suffix rules', () => {
  assert.equal(cleanFolderName('Sakura_no_Uta_ver1.2'), 'Sakura no Uta');
  assert.equal(cleanFolderName('Game v2.0 Extra'), 'Game');
  assert.equal(cleanFolderName(''), '');
});

test('paletteFor and hashString are stable', () => {
  assert.equal(hashString('hoshimi'), hashString('hoshimi'));
  assert.deepEqual(paletteFor('hoshimi'), paletteFor('hoshimi'));
  assert.equal(paletteFor('hoshimi').length, 2);
});

test('splitArgs supports quoted paths and limits arguments', () => {
  assert.deepEqual(splitArgs('"D:\\Game A\\game.exe" -window --lang=jp'), [
    'D:\\Game A\\game.exe',
    '-window',
    '--lang=jp',
  ]);
  assert.equal(splitArgs('a '.repeat(30)).length, 20);
});
