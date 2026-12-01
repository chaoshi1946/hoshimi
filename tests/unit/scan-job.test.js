'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  createScanJob,
  scanSummary,
  finishCancelled,
} = require('../../src/server/domain/scanning/scan-job');

test('scan job keeps the legacy summary shape', () => {
  let timestamp = 1700000000000;
  const logs = [];
  const job = createScanJob({ now: () => timestamp, log: (line) => logs.push(line) });
  assert.match(job.id, /^scan_/);
  job.total = 2;
  job.processed = 1;
  job.newCount = 1;
  job.log('first');
  timestamp += 10;
  job.log('second', 'warn');

  const summary = scanSummary(job);
  assert.equal(summary.total, 2);
  assert.equal(summary.processed, 1);
  assert.equal(summary.logs.length, 2);
  assert.equal(summary.logs[1].level, 'warn');
  assert.equal(logs.length, 2);
  assert.equal(job.status, 'running');
});

test('scan job caps its log to 160 entries', () => {
  const job = createScanJob({ now: () => 1 });
  for (let index = 0; index < 200; index++) job.log(`line ${index}`);
  assert.equal(job.logs.length, 160);
  assert.equal(job.logs[0].m, 'line 40');
  assert.equal(job.logs[159].m, 'line 199');
});

test('finishCancelled sets the terminal status', () => {
  const job = createScanJob({ now: () => 1 });
  finishCancelled(job);
  assert.equal(job.status, 'cancelled');
  assert.equal(job.phase, 'cancelled');
  assert.equal(job.logs.at(-1).level, 'warn');
});
