'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { presentGame } = require('../../src/server/http/presenters/game-presenter');

function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-presenter-'));
  fs.writeFileSync(path.join(folder, 'game.exe'), 'fixture');
  fs.writeFileSync(path.join(folder, 'cover.jpg'), 'image');
  return folder;
}

function game(folder) {
  return {
    id: 'g_test',
    name: 'Test',
    originalTitle: 'Original',
    releaseYear: 2019,
    ageRating: 'R18',
    textLength: 120,
    playTimeNormal: 8,
    playTimeSlow: 20,
    description: 'Description',
    tags: ['tag'],
    accent: ['#111111', '#222222'],
    favorite: true,
    folderName: 'Test',
    folderPath: folder,
    entry: 'game.exe',
    candidates: [{ path: 'game.exe', name: 'game.exe', size: 7, score: 10 }],
    coverPath: path.join(folder, 'cover.jpg'),
    coverMtime: 123,
    coverWidth: 100,
    coverHeight: 200,
    coverCredit: 'source',
    coverOptions: [],
    playCount: 2,
    playSeconds: 100,
    lastPlayedAt: 1,
    createdAt: 1,
    updatedAt: 2,
    args: '--a',
    runAsAdmin: true,
    source: 'auto',
    ai: { at: 5, sources: ['vndb'], confidence: 0.9 },
    aiError: null,
    lowConfidence: false,
  };
}

test('presentGame exposes the API shape and existence flags', () => {
  const folder = fixture();
  const value = presentGame(game(folder), { isRunning: true });
  assert.equal(value.folderExists, true);
  assert.equal(value.entryExists, true);
  assert.equal(value.running, true);
  assert.equal(value.coverUrl.includes('/api/games/g_test/cover'), true);
  assert.equal(value.candidates[0].exists, true);
  assert.equal(value.coverWidth, 100);
  assert.equal(value.releaseYear, 2019);
  assert.equal(value.ageRating, 'R18');
  assert.equal(value.textLength, 120);
  assert.equal(value.playTimeNormal, 8);
  assert.equal(value.playTimeSlow, 20);
  assert.equal(value.aiAt, 5);
  assert.deepEqual(value.aiSources, ['vndb']);
  assert.equal('aiConfidence' in value, false);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('presentGame hides missing entry and cover', () => {
  const folder = fixture();
  const value = game(folder);
  value.entry = 'missing.exe';
  value.coverPath = path.join(folder, 'missing.jpg');
  const shown = presentGame(value);
  assert.equal(shown.folderExists, true);
  assert.equal(shown.entryExists, false);
  assert.equal(shown.coverUrl, null);
  assert.equal(shown.candidates[0].exists, true);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('presentGame handles missing folders and missing candidates', () => {
  const folder = fixture();
  const value = game(folder);
  value.folderPath = path.join(folder, 'does-not-exist');
  const shown = presentGame(value);
  assert.equal(shown.folderExists, false);
  assert.equal(shown.entryExists, false);
  assert.equal(shown.candidates[0].exists, false);
  fs.rmSync(folder, { recursive: true, force: true });
});
