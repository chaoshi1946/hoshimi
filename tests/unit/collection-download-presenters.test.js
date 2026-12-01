'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { presentCollections } = require('../../src/server/http/presenters/collection-presenter');
const { presentDownloads } = require('../../src/server/http/presenters/download-presenter');

test('presentCollections copies ids and keeps system flags', () => {
  const collections = {
    folders: [
      { id: 'default', name: '我的收藏', system: true, createdAt: 1, gameIds: ['g1', 'g2'] },
      { id: 'c1', name: 'Custom', system: false, createdAt: 2, gameIds: [] },
    ],
  };
  const view = presentCollections(collections);
  assert.equal(view.folders.length, 2);
  assert.equal(view.folders[0].count, 2);
  assert.deepEqual(view.folders[0].gameIds, ['g1', 'g2']);
  assert.equal(view.folders[0].system, true);
  assert.equal(view.folders[0].gameIds === collections.folders[0].gameIds, false);
});

test('presentDownloads sorts newest first and normalizes fields', () => {
  const downloads = [
    {
      id: 'old',
      createdAt: 1,
      links: [{ url: 'https://a', filename: 'a.bin', status: 'done', size: 10 }],
      status: 'done',
    },
    {
      id: 'new',
      createdAt: 2,
      title: 'New',
      links: [
        {
          url: 'https://b',
          urls: ['https://b', 'https://mirror'],
          filename: 'b.bin',
          status: 'downloading',
          speed: 100,
        },
      ],
      status: 'downloading',
    },
  ];
  const view = presentDownloads(downloads);
  assert.deepEqual(view.map((task) => task.id), ['new', 'old']);
  assert.equal(view[0].title, 'New');
  assert.deepEqual(view[0].links[0].urls, ['https://b', 'https://mirror']);
  assert.deepEqual(view[0].links[0].mirrors, []);
  assert.equal(view[0].links[0].speed, 100);
  assert.equal(view[0].autoExtract, true);
  assert.equal(view[0].autoAdd, true);
});

test('presentDownloads trims logs and keeps conflict fields', () => {
  const task = {
    id: 'd1',
    links: [],
    status: 'done',
    logs: Array.from({ length: 40 }, (_, index) => ({ t: index, m: 'log' })),
    conflicts: [{ gameId: 'g1' }],
    createdGameIds: ['g2'],
    createdAt: 1,
  };
  const [view] = presentDownloads([task]);
  assert.equal(view.logs.length, 30);
  assert.equal(view.conflicts.length, 1);
  assert.deepEqual(view.createdGameIds, ['g2']);
});
