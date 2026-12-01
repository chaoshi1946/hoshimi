'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDownloadTask } = require('../../src/server/application/downloads/create-download-task');

function context(targetDir) {
  const downloads = [];
  let saves = 0;
  let pumps = 0;
  const logs = [];
  return {
    downloads,
    saves: () => saves,
    pumps: () => pumps,
    logs,
    args: {
      settings: { downloadDir: targetDir },
      downloads,
      saveDownloads: () => { saves += 1; },
      pumpDownloads: () => { pumps += 1; },
      taskLog: (task, message) => logs.push([task.id, message]),
      now: () => 1000,
      randomBytes: () => Buffer.from([1, 2]),
    },
  };
}

test('createDownloadTask builds a queued task and selects a target', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-download-'));
  const ctx = context(folder);
  const task = createDownloadTask(
    { url: 'https://example.com/a.zip', title: 'A' },
    ctx.args,
  );
  assert.equal(task.id, 'dl_rs0102');
  assert.equal(task.title, 'A');
  assert.equal(task.links.length, 1);
  assert.equal(task.targetDir, folder);
  assert.equal(task.status, 'queued');
  assert.equal(ctx.downloads.length, 1);
  assert.equal(ctx.saves(), 1);
  assert.equal(ctx.pumps(), 1);
  assert.equal(ctx.logs.length, 1);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('createDownloadTask deduplicates mirrors and cleans filenames', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-download-'));
  const ctx = context(folder);
  const task = createDownloadTask(
    {
      links: [
        {
          url: 'https://example.com/a.zip',
          mirrors: ['https://example.com/a.zip', 'https://mirror.example.com/a.zip'],
          filename: '../bad/name.zip',
        },
      ],
    },
    ctx.args,
  );
  assert.deepEqual(task.links[0].urls, [
    'https://example.com/a.zip',
    'https://mirror.example.com/a.zip',
  ]);
  assert.equal(task.links[0].filename, 'name.zip');
  fs.rmSync(folder, { recursive: true, force: true });
});

test('createDownloadTask rejects invalid links and too many links', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-download-'));
  const ctx = context(folder);
  assert.throws(
    () => createDownloadTask({ url: 'http://example.com/a.zip' }, ctx.args),
    (error) => error.code === 'BAD_URL',
  );
  assert.throws(
    () => createDownloadTask({ url: 'not a url' }, ctx.args),
    (error) => error.code === 'BAD_URL',
  );
  assert.throws(
    () =>
      createDownloadTask(
        { links: Array.from({ length: 31 }, () => ({ url: 'https://example.com/a.zip' })) },
        ctx.args,
      ),
    (error) => error.code === 'TOO_MANY_LINKS',
  );
  fs.rmSync(folder, { recursive: true, force: true });
});
