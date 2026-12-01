'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  findOnPath,
  findAria2,
  findSevenZip,
  isArchive,
} = require('../../src/server/infrastructure/downloads/tools');

test('isArchive recognizes supported archive extensions', () => {
  assert.equal(isArchive('a.zip'), true);
  assert.equal(isArchive('a.7Z'), true);
  assert.equal(isArchive('a.txt'), false);
  assert.equal(isArchive(''), false);
});

test('findOnPath searches each PATH directory', () => {
  const files = new Set(['C:\\bin\\aria2c.exe']);
  const found = findOnPath(['aria2c.exe'], {
    pathValue: 'C:\\bin;C:\\other',
    isFile: (file) => files.has(file),
  });
  assert.equal(found, 'C:\\bin\\aria2c.exe');
  assert.equal(findOnPath(['missing.exe'], { pathValue: 'C:\\bin', isFile: () => false }), null);
});

test('findAria2 prefers an explicit environment override', () => {
  const found = findAria2({
    env: { HOSHIMI_ARIA2: 'C:\\tools\\aria2c.exe' },
    isFile: () => true,
    toolsDir: 'C:\\app\\tools',
    pathValue: '',
  });
  assert.equal(found, 'C:\\tools\\aria2c.exe');
});

test('findSevenZip checks bundled tools and PATH', () => {
  const files = new Set(['C:\\app\\tools\\7zip\\7z.exe']);
  const found = findSevenZip({
    env: {},
    toolsDir: 'C:\\app\\tools',
    isFile: (file) => files.has(file),
    pathValue: '',
  });
  assert.equal(found, 'C:\\app\\tools\\7zip\\7z.exe');
  const fromPath = findSevenZip({
    env: {},
    toolsDir: 'C:\\app\\tools',
    isFile: (file) => file === 'C:\\bin\\7z.exe',
    pathValue: 'C:\\bin',
  });
  assert.equal(fromPath, 'C:\\bin\\7z.exe');
});
