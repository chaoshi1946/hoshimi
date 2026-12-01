'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepareNewScanGame } = require('../../src/server/application/scan/prepare-new-game');

function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-prepare-'));
  fs.writeFileSync(path.join(folder, 'game.exe'), 'fixture');
  fs.writeFileSync(path.join(folder, 'cover.jpg'), 'image');
  return folder;
}

const info = (folder) => ({
  folderPath: folder,
  folderName: 'Game_ver1.2',
  candidates: [{ path: 'game.exe', name: 'game.exe' }],
  lowConfidence: false,
});

test('prepareNewScanGame creates a game and applies a catalog cover', () => {
  const folder = fixture();
  const covers = [];
  const result = prepareNewScanGame(info(folder), {
    catalogEntry: { name: 'Catalog', cover: 'cover.jpg' },
    now: () => 100,
    setCover: (...args) => covers.push(args),
  });
  assert.equal(result.skipped, false);
  assert.equal(result.game.name, 'Catalog');
  assert.equal(result.game.entry, 'game.exe');
  assert.equal(covers.length, 1);
  assert.equal(covers[0][1], path.join(folder, 'cover.jpg'));
  fs.rmSync(folder, { recursive: true, force: true });
});

test('prepareNewScanGame skips a conflicting unit', () => {
  const folder = fixture();
  const result = prepareNewScanGame(info(folder), {
    conflicts: [{ gameId: 'g1', reasons: ['名称看起来是同一部游戏'] }],
  });
  assert.equal(result.skipped, true);
  assert.equal(result.game, null);
  assert.equal(result.conflicts.length, 1);
  fs.rmSync(folder, { recursive: true, force: true });
});
