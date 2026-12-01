'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { discoverScanEntries } = require('../../src/server/application/scan/discover-entries');

test('discoverScanEntries deduplicates folders across roots', async () => {
  const logs = [];
  const entries = await discoverScanEntries(['C:\\A', 'C:\\A'], {
    listRootFolders: async () => ['Game', 'Other'],
    log: (message, level) => logs.push({ message, level }),
  });
  assert.deepEqual(entries.map((entry) => entry.name), ['Game', 'Other']);
  assert.equal(entries[0].folderPath, path.join('C:\\A', 'Game'));
  assert.equal(logs.filter((item) => item.level === 'muted').length, 2);
});

test('discoverScanEntries keeps scanning after a root failure', async () => {
  const logs = [];
  const entries = await discoverScanEntries(['C:\\Bad', 'C:\\Good'], {
    listRootFolders: async (root) => {
      if (root === 'C:\\Bad') throw new Error('denied');
      return ['Game'];
    },
    log: (message, level) => logs.push({ message, level }),
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].name, 'Game');
  assert.equal(logs.some((item) => item.level === 'error' && item.message.includes('denied')), true);
});
