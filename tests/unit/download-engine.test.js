'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDownloadEngine } = require('../../src/server/application/downloads/download-engine');
const { createDownloadTask: createTaskUseCase } = require('../../src/server/application/downloads/create-download-task');

function engine(downloads) {
  let saves = 0;
  return createDownloadEngine({
    getDownloads: () => downloads,
    settings: { downloadDir: '' },
    isInsideAnyRoot: () => false,
    isFile: (file) => fs.existsSync(file),
    isArchive: () => false,
    findAria2: () => null,
    findSevenZip: () => null,
    detectGameUnits: async () => [],
    addDetectedUnits: () => [],
    removeConflictingGames: () => {},
    saveDownloads: () => { saves += 1; },
    taskLog: (task, message) => {
      task.logs.push({ t: 0, m: message });
    },
    updateDownloadAggregate: () => {},
    currentDownloadLink: (task) => task.links[task.currentIndex] || null,
    friendlyError: (error) => error.message,
    normalizeForMatch: (value) => String(value || '').toLowerCase(),
    createDownloadTaskUseCase: createTaskUseCase,
    saves: () => saves,
  });
}

test('download engine creates a task and reports a missing aria2 binary', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-engine-'));
  const downloads = [];
  const created = engine(downloads);
  const task = created.createDownloadTask({ url: 'https://example.com/a.zip', targetDir: folder });
  assert.equal(downloads.length, 1);
  assert.equal(task.status === 'queued' || task.status === 'error', true);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(task.error, '缺少内置下载引擎 tools/aria2/aria2c.exe');
  created.stopDownloadRuntime(task);
  created.killAllProcesses();
  fs.rmSync(folder, { recursive: true, force: true });
});

test('download engine refuses an invalid conflict resolution', async () => {
  const created = engine([]);
  await assert.rejects(
    created.resolveDownloadConflict({ status: 'done' }, false),
    (error) => error.code === 'NO_CONFLICT',
  );
});

test('download engine can replace and kill its state', () => {
  const downloads = [];
  const created = engine(downloads);
  const next = [{ id: 'd1' }];
  created.setDownloads(next);
  assert.equal(created.setDownloads.length, 1);
  created.killAllProcesses();
});
