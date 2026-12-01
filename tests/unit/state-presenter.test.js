'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { presentState } = require('../../src/server/http/presenters/state-presenter');

function game(id, overrides = {}) {
  return {
    id,
    createdAt: 1,
    favorite: false,
    folderExists: true,
    entryExists: true,
    running: false,
    playSeconds: 0,
    ...overrides,
  };
}

test('presentState sorts games and computes the legacy stats', () => {
  const state = presentState(
    {
      appName: '星见',
      appVersion: '1.0.0',
      games: [
        game('old', { createdAt: 1, playSeconds: 10 }),
        game('new', { createdAt: 2, favorite: true, playSeconds: 20 }),
        game('missing', { createdAt: 3, folderExists: false, running: true }),
      ],
      collections: { folders: [] },
      settings: { root: 'C:\\Games' },
      activeScan: null,
    },
    { now: () => 123 },
  );
  assert.deepEqual(state.games.map((item) => item.id), ['missing', 'new', 'old']);
  assert.deepEqual(state.stats, {
    total: 3,
    favorites: 1,
    playSeconds: 30,
    missing: 1,
    running: 1,
  });
  assert.equal(state.app.name, '星见');
  assert.equal(state.now, 123);
});

test('presentState passes through scan and settings payloads', () => {
  const state = presentState({
    appName: '星见',
    appVersion: '1.0.0',
    games: [],
    collections: { folders: [] },
    settings: { root: 'C:\\Games' },
    activeScan: { id: 'scan_1', status: 'running' },
  });
  assert.deepEqual(state.activeScan, { id: 'scan_1', status: 'running' });
  assert.equal(state.settings.root, 'C:\\Games');
  assert.equal(state.stats.total, 0);
});
