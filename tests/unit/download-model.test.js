'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  currentDownloadLink,
  taskLog,
  updateDownloadAggregate,
} = require('../../src/server/domain/downloads/model');

test('currentDownloadLink follows the current index', () => {
  const task = { links: [{ url: 'a' }, { url: 'b' }], currentIndex: 1 };
  assert.equal(currentDownloadLink(task).url, 'b');
  task.currentIndex = 5;
  assert.equal(currentDownloadLink(task), null);
});

test('updateDownloadAggregate recomputes progress and totals', () => {
  const task = {
    links: [
      { status: 'done', got: 100, size: 100, filename: 'a.zip' },
      { status: 'downloading', progress: 50, got: 50, size: 100, speed: 10, eta: 5, node: 'n' },
    ],
    currentIndex: 1,
    status: 'downloading',
  };
  updateDownloadAggregate(task);
  assert.equal(task.progress, 75);
  assert.equal(task.got, 150);
  assert.equal(task.size, 200);
  assert.equal(task.speed, 10);
  assert.equal(task.eta, 5);
  assert.equal(task.node, 'n');
  assert.equal(task.filename, 'a.zip');
  assert.equal(task.url, '');
});

test('updateDownloadAggregate pins progress on terminal states', () => {
  const task = { links: [{ status: 'done' }], status: 'extracting' };
  updateDownloadAggregate(task);
  assert.equal(task.progress, 100);
});

test('taskLog caps at eighty entries and updates the timestamp', () => {
  const task = { logs: [], updatedAt: 0 };
  for (let i = 0; i < 100; i += 1) taskLog(task, 'line ' + i, { now: () => i });
  assert.equal(task.logs.length, 80);
  assert.equal(task.logs[0].m, 'line 20');
  assert.equal(task.updatedAt, 99);
  taskLog(task, '');
  assert.equal(task.logs.length, 80);
});
