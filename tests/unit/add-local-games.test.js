'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { addLocalGames } = require('../../src/server/application/game/add-local-games');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-add-local-'));
  const folder = path.join(root, 'Game_ver1.0');
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, 'game.exe'), 'fixture');
  return { root, folder };
}

function info(folder) {
  return {
    folderPath: folder,
    folderName: 'Game_ver1.0',
    candidates: [{ path: 'game.exe', name: 'game.exe', ext: '.exe', depth: 0, size: 7 }],
    lowConfidence: false,
    hasGameData: true,
  };
}

function base(folder, overrides = {}) {
  const games = [];
  let saves = 0;
  return {
    games,
    saves: () => saves,
    options: {
      folderPath: folder,
      detectUnits: async () => [info(folder)],
      findConflicts: () => [],
      removeConflicts: () => {},
      getGames: () => games,
      pushGame: (game) => games.push(game),
      catalog: { games: {} },
      knownAppFor: () => null,
      setCover: () => {},
      saveGames: () => { saves += 1; },
      ...overrides,
    },
  };
}

test('addLocalGames creates a normalized game and saves once', async () => {
  const { root, folder } = fixture();
  const ctx = base(folder);
  const result = await addLocalGames(ctx.options);
  assert.equal(result.created.length, 1);
  assert.equal(result.created[0].entry, 'game.exe');
  assert.equal(result.created[0].folderName, 'Game_ver1.0');
  assert.equal(ctx.games.length, 1);
  assert.equal(ctx.saves(), 1);
  fs.rmSync(root, { recursive: true, force: true });
});

test('addLocalGames rejects conflicts unless overwrite is set', async () => {
  const { root, folder } = fixture();
  const ctx = base(folder, { findConflicts: () => [{ gameId: 'g1', reasons: ['same'] }] });
  await assert.rejects(
    addLocalGames(ctx.options),
    (error) => error.code === 'GAME_CONFLICT' && error.details.conflicts.length === 1,
  );
  let removed = 0;
  const overwrite = base(folder, {
    overwrite: true,
    findConflicts: () => [{ gameId: 'g1', reasons: ['same'] }],
    removeConflicts: () => { removed += 1; },
  });
  const result = await addLocalGames(overwrite.options);
  assert.equal(removed, 1);
  assert.equal(result.created.length, 1);
  fs.rmSync(root, { recursive: true, force: true });
});

test('addLocalGames skips indexed folders and reports ALREADY_EXISTS', async () => {
  const { root, folder } = fixture();
  const existing = [{ id: 'g1', folderPath: folder }];
  const ctx = base(folder, { getGames: () => existing });
  await assert.rejects(
    addLocalGames(ctx.options),
    (error) => error.code === 'ALREADY_EXISTS',
  );
  const skipped = base(folder, {
    getGames: () => existing,
    pushGame: () => {},
  });
  await assert.rejects(
    addLocalGames(skipped.options),
    (error) => error.code === 'ALREADY_EXISTS',
  );
  fs.rmSync(root, { recursive: true, force: true });
});
