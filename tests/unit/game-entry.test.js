'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chooseEntry } = require('../../src/server/domain/game/entry');

function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-entry-'));
  fs.writeFileSync(path.join(folder, 'game.exe'), 'fixture');
  fs.mkdirSync(path.join(folder, 'sub'));
  fs.writeFileSync(path.join(folder, 'sub', 'other.exe'), 'fixture');
  return folder;
}

test('chooseEntry prefers a valid catalog entry', () => {
  const folder = fixture();
  const result = chooseEntry(
    {
      folderPath: folder,
      candidates: [
        { path: 'sub/other.exe' },
        { path: 'game.exe' },
      ],
    },
    { entry: 'game.exe' },
  );
  assert.equal(result.entry, 'game.exe');
  assert.equal(result.candidate.path, 'game.exe');
  fs.rmSync(folder, { recursive: true, force: true });
});

test('chooseEntry ignores catalog entries outside the folder', () => {
  const folder = fixture();
  const result = chooseEntry(
    { folderPath: folder, candidates: [{ path: 'game.exe' }] },
    { entry: '../outside.exe' },
  );
  assert.equal(result.entry, 'game.exe');
  fs.rmSync(folder, { recursive: true, force: true });
});

test('chooseEntry falls back to the first existing candidate', () => {
  const folder = fixture();
  const result = chooseEntry(
    {
      folderPath: folder,
      candidates: [{ path: 'missing.exe' }, { path: 'sub/other.exe' }],
    },
    null,
  );
  assert.equal(result.entry, 'sub/other.exe');
  fs.rmSync(folder, { recursive: true, force: true });
});

test('chooseEntry returns null when nothing exists', () => {
  const folder = fixture();
  const result = chooseEntry(
    { folderPath: folder, candidates: [{ path: 'missing.exe' }] },
    null,
  );
  assert.deepEqual(result, { entry: null, candidate: null });
  fs.rmSync(folder, { recursive: true, force: true });
});
