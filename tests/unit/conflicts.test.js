'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { findGameConflicts } = require('../../src/server/domain/game/conflicts');

const games = [
  {
    id: 'g_existing',
    name: 'Sakura no Uta',
    folderName: 'Sakura no Uta',
    folderPath: 'D:\\Games\\Sakura no Uta',
    entry: '',
  },
];

test('finds conflicts by folder path', () => {
  const conflicts = findGameConflicts(
    {
      folderPath: 'D:\\Games\\Sakura no Uta',
      folderName: 'Other',
      candidates: [],
    },
    games,
  );
  assert.equal(conflicts.length, 1);
  assert.deepEqual(conflicts[0].reasons, ['文件夹已在库中']);
});

test('finds conflicts by normalized name', () => {
  const conflicts = findGameConflicts(
    {
      folderPath: 'D:\\Elsewhere\\Sakura_no_Uta_ver1.2',
      folderName: 'Sakura_no_Uta_ver1.2',
      candidates: [],
    },
    games,
  );
  assert.equal(conflicts.length, 1);
  assert.ok(conflicts[0].reasons.includes('名称看起来是同一部游戏'));
});

test('ignoreIds suppresses a known game', () => {
  const conflicts = findGameConflicts(
    {
      folderPath: 'D:\\Games\\Sakura no Uta',
      folderName: 'Sakura no Uta',
      candidates: [],
    },
    games,
    { ignoreIds: ['g_existing'] },
  );
  assert.deepEqual(conflicts, []);
});
