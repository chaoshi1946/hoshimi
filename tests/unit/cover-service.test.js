'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setCover, clearCover, ensureCoverOption } = require('../../src/server/application/cover/cover-service');

function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-cover-'));
  const file = path.join(folder, 'cover.jpg');
  fs.writeFileSync(file, 'image');
  return { folder, file };
}

function game() {
  return {
    id: 'g_test',
    coverPath: null,
    coverOptions: [],
    coverWidth: 0,
    coverHeight: 0,
    coverCredit: '',
    coverSource: null,
    coverMtime: 0,
  };
}

test('setCover applies path, dimensions, and keeps an option', () => {
  const { folder, file } = fixture();
  const value = game();
  const result = setCover(value, file, 'catalog', 'VNDB', { w: 100, h: 200 });
  assert.equal(result, true);
  assert.equal(value.coverPath, file);
  assert.equal(value.coverSource, 'catalog');
  assert.equal(value.coverCredit, 'VNDB');
  assert.equal(value.coverWidth, 100);
  assert.equal(value.coverHeight, 200);
  assert.equal(value.coverOptions.length, 1);
  assert.equal(value.coverOptions[0].path, file);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('setCover rejects missing files and clearCover resets fields', () => {
  const { folder, file } = fixture();
  const value = game();
  assert.equal(setCover(value, path.join(folder, 'missing.jpg'), 'catalog'), false);
  assert.equal(value.coverPath, null);
  setCover(value, file, 'custom', 'credit', { w: 10, h: 20 });
  clearCover(value);
  assert.equal(value.coverPath, null);
  assert.equal(value.coverWidth, 0);
  assert.equal(value.coverCredit, '');
  fs.rmSync(folder, { recursive: true, force: true });
});

test('ensureCoverOption updates an existing hash instead of duplicating', () => {
  const { folder, file } = fixture();
  const value = game();
  const first = ensureCoverOption(value, file, 'catalog', 'one', { w: 10, h: 20 });
  const second = ensureCoverOption(value, file, 'custom', 'two', { w: 30, h: 40 });
  assert.equal(value.coverOptions.length, 1);
  assert.equal(first.id, second.id);
  assert.equal(second.source, 'custom');
  assert.equal(second.credit, 'two');
  assert.equal(second.width, 30);
  fs.rmSync(folder, { recursive: true, force: true });
});
