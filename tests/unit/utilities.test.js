'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  pathKey,
  isInside,
  resolveRel,
  relPosix,
} = require('../../src/server/shared/path-utils');
const {
  readJsonSync,
  writeJsonAtomic,
} = require('../../src/server/infrastructure/fs/json-store');
const { AppError } = require('../../src/server/shared/errors');

test('path helpers preserve the legacy case-insensitive semantics', () => {
  const root = 'C:\\Games\\Library';
  const child = 'C:\\Games\\Library\\Game A';
  assert.equal(pathKey(child), 'c:\\games\\library\\game a');
  assert.equal(isInside(root, child), true);
  assert.equal(isInside(child, root), false);
  assert.equal(resolveRel(root, 'game.exe'), path.resolve(root, 'game.exe'));
  assert.equal(resolveRel(root, '..\\secret.exe'), null);
  assert.equal(relPosix(root, child), 'Game A');
});

test('json store reads safely and writes atomically', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-layer-'));
  const file = path.join(dir, 'value.json');
  assert.deepEqual(readJsonSync(file, { fallback: true }), { fallback: true });
  writeJsonAtomic(file, { ok: true, count: 2 });
  assert.deepEqual(readJsonSync(file, null), { ok: true, count: 2 });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('AppError keeps the legacy status and code shape', () => {
  const error = new AppError('bad', 409, 'CONFLICT');
  assert.equal(error.message, 'bad');
  assert.equal(error.status, 409);
  assert.equal(error.code, 'CONFLICT');
  assert.equal(error.name, 'AppError');
});
