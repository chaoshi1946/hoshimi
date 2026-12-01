'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { detectScanEntries } = require('../../src/server/application/scan/detect-scan-entries');

const entries = [
  { root: 'C:\\A', name: 'One', folderPath: 'C:\\A\\One' },
  { root: 'C:\\A', name: 'Two', folderPath: 'C:\\A\\Two' },
  { root: 'C:\\A', name: 'Three', folderPath: 'C:\\A\\Three' },
];

test('detectScanEntries collects units and reports progress', async () => {
  const current = [];
  const processed = [];
  const units = await detectScanEntries(entries, {
    detectUnits: async (folderPath) => [
      { folderPath, folderName: 'unit', candidates: [{ path: 'game.exe' }] },
    ],
    concurrency: 2,
    onCurrent: (name) => current.push(name),
    onProcessed: (entry) => processed.push(entry.name),
  });
  assert.equal(units.length, 3);
  assert.equal(current.length, 3);
  assert.equal(processed.length, 3);
  assert.deepEqual([...processed].sort(), ['One', 'Three', 'Two']);
});

test('detectScanEntries skips empty folders and reports errors', async () => {
  const skipped = [];
  const errors = [];
  const units = await detectScanEntries(entries, {
    detectUnits: async (folderPath) => {
      if (folderPath.endsWith('Two')) throw new Error('bad folder');
      if (folderPath.endsWith('Three')) return [];
      return [{ folderPath, folderName: 'unit', candidates: [] }];
    },
    onSkipped: (entry) => skipped.push(entry.name),
    onError: (entry, error) => errors.push([entry.name, error.message]),
  });
  assert.equal(units.length, 1);
  assert.deepEqual(skipped, ['Three']);
  assert.deepEqual(errors, [['Two', 'bad folder']]);
});

test('detectScanEntries stops taking new work when cancelled', async () => {
  let cancelled = false;
  const processed = [];
  const units = await detectScanEntries(entries, {
    detectUnits: async (folderPath) => {
      if (folderPath.endsWith('One')) cancelled = true;
      return [{ folderPath, folderName: 'unit', candidates: [] }];
    },
    concurrency: 1,
    isCancelled: () => cancelled,
    onProcessed: (entry) => processed.push(entry.name),
  });
  assert.equal(units.length, 1);
  assert.deepEqual(processed, ['One']);
});
