'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { handleScanRoutes } = require('../../src/server/http/routes/scans');

function response() {
  const calls = [];
  return {
    calls,
    writeHead: (status, headers) => calls.push({ status, headers }),
    end: (body) => calls.push({ body: body ? JSON.parse(body) : null }),
  };
}

function req(body) {
  return Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
}

test('POST scan starts a job and passes the AI toggle', async () => {
  const calls = [];
  const job = {
    id: 'scan_1',
    status: 'running',
    log: () => {},
  };
  const res = response();
  const handled = await handleScanRoutes({
    req: req({ ai: false }),
    res,
    method: 'POST',
    pathname: '/api/scan',
    startScan: async (options) => {
      calls.push(options);
      return job;
    },
    getActiveScan: () => job,
    scanSummary: (value) => ({ id: value.id, status: value.status }),
  });
  assert.equal(handled, true);
  assert.deepEqual(calls, [{ useAI: false }]);
  const body = res.calls.find((call) => call.body)?.body;
  assert.equal(body.job.id, 'scan_1');
});

test('GET scan returns the active summary and rejects unknown ids', async () => {
  const res = response();
  const job = { id: 'scan_1', status: 'running' };
  await handleScanRoutes({
    req: req(),
    res,
    method: 'GET',
    pathname: '/api/scan/scan_1',
    startScan: async () => job,
    getActiveScan: () => job,
    scanSummary: (value) => ({ id: value.id, status: value.status }),
  });
  assert.equal(res.calls.find((call) => call.body)?.body.id, 'scan_1');
  await assert.rejects(
    handleScanRoutes({
      req: req(),
      res,
      method: 'GET',
      pathname: '/api/scan/missing',
      startScan: async () => job,
      getActiveScan: () => job,
      scanSummary: (value) => ({ id: value.id }),
    }),
    (error) => error.code === 'SCAN_NOT_FOUND',
  );
});

test('POST scan cancel only marks a running matching job', async () => {
  const job = {
    id: 'scan_1',
    status: 'running',
    cancelled: false,
    logs: [],
    log(message) { this.logs.push(message); },
  };
  const res = response();
  await handleScanRoutes({
    req: req(),
    res,
    method: 'POST',
    pathname: '/api/scan/scan_1/cancel',
    startScan: async () => job,
    getActiveScan: () => job,
    scanSummary: (value) => ({ id: value.id }),
  });
  assert.equal(job.cancelled, true);
  assert.equal(job.logs.length, 1);
});
