'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openFolder, revealFile, runPowerShell } = require('../../src/server/infrastructure/windows/shell');

test('openFolder and revealFile reject missing paths', () => {
  assert.throws(
    () => openFolder('C:\\definitely-missing-hoshimi-folder'),
    (error) => error.code === 'FOLDER_MISSING',
  );
  assert.throws(
    () => revealFile('C:\\definitely-missing-hoshimi-file.exe'),
    (error) => error.code === 'FILE_MISSING',
  );
});

test('runPowerShell returns stdout for a short command', async () => {
  const output = await runPowerShell('[Console]::Out.Write("ok")', {}, 5000);
  assert.equal(output.trim(), 'ok');
});
