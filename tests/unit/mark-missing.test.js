'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { markMissingGames } = require('../../src/server/application/scan/mark-missing');

test('markMissingGames only marks undiscovered games inside monitored roots', () => {
  const games = [
    { id: 'g1', folderPath: 'C:\\Games\\A', folderName: 'A', folderMissing: false, updatedAt: 0 },
    { id: 'g2', folderPath: 'C:\\Games\\B', folderName: 'B', folderMissing: false, updatedAt: 0 },
    { id: 'g3', folderPath: 'D:\\External', folderName: 'External', folderMissing: false, updatedAt: 0 },
    { id: 'g4', folderPath: 'C:\\Games\\C', folderName: 'C', folderMissing: true, updatedAt: 0 },
  ];
  const marked = markMissingGames(
    games,
    ['C:\\Games'],
    new Set(['c:\\games\\a']),
    () => 123,
  );
  assert.deepEqual(marked.map((game) => game.id), ['g2']);
  assert.equal(games[0].folderMissing, false);
  assert.equal(games[1].folderMissing, true);
  assert.equal(games[1].updatedAt, 123);
  assert.equal(games[2].folderMissing, false);
  assert.equal(games[3].updatedAt, 0);
});

test('markMissingGames accepts path normalization from the shared helper', () => {
  const games = [{ id: 'g1', folderPath: 'C:\\Games\\A\\', folderMissing: false, updatedAt: 0 }];
  const marked = markMissingGames(games, ['C:\\Games'], new Set(), () => 1);
  assert.equal(marked.length, 1);
  assert.equal(games[0].folderMissing, true);
});
