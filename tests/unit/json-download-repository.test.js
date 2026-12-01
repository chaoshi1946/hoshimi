'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  JsonDownloadRepository,
  normalizeDownloadLink,
} = require('../../src/server/infrastructure/persistence/json-download-repository');

test('download links normalize mirrors and deduplicate urls', () => {
  const link = normalizeDownloadLink({
    url: 'https://a.test/file',
    mirrors: ['https://b.test/file', 'https://a.test/file'],
  });
  assert.deepEqual(link.urls, ['https://a.test/file', 'https://b.test/file']);
  assert.deepEqual(link.mirrors, ['https://b.test/file']);
  assert.equal(link.status, 'queued');
  assert.equal(link.progress, 0);
});

test('repository migrates old tasks and marks active states interrupted', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-downloads-'));
  const file = path.join(directory, 'downloads.json');
  fs.writeFileSync(
    file,
    JSON.stringify({
      downloads: [
        {
          id: 'd1',
          url: 'https://a.test/file',
          filename: 'file',
          status: 'downloading',
          progress: 20,
          currentIndex: 4,
        },
      ],
    }),
  );
  const repository = new JsonDownloadRepository(file);
  const [task] = repository.load();
  assert.equal(task.status, 'interrupted');
  assert.equal(task.links.length, 1);
  assert.equal(task.links[0].status, 'interrupted');
  assert.equal(task.currentIndex, 0);
  fs.rmSync(directory, { recursive: true, force: true });
});

test('repository round-trips download tasks', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-downloads-'));
  const file = path.join(directory, 'downloads.json');
  const repository = new JsonDownloadRepository(file);
  repository.save([
    {
      id: 'd1',
      title: 'Task',
      links: [{ url: 'https://a.test/file', filename: 'file', status: 'done' }],
      status: 'done',
    },
  ]);
  const [task] = repository.load();
  assert.equal(task.title, 'Task');
  assert.equal(task.links[0].status, 'done');
  fs.rmSync(directory, { recursive: true, force: true });
});
