'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { handleDownloadRoutes } = require('../../src/server/http/routes/downloads');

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

function task(overrides = {}) {
  return {
    id: 'd1',
    createdAt: 1,
    status: 'queued',
    currentIndex: 0,
    links: [],
    speed: 0,
    eta: 0,
    error: '',
    conflicts: [],
    ...overrides,
  };
}

function context(value) {
  const downloads = [value];
  const events = [];
  return {
    events,
    args: {
      getDownloads: () => downloads,
      setDownloads: () => {},
      createDownloadTask: () => value,
      stopDownloadRuntime: () => events.push('stop'),
      saveDownloads: () => events.push('save'),
      presentDownloads: () => downloads.map((item) => ({ id: item.id, status: item.status })),
      findAria2: () => true,
      findSevenZip: () => true,
      updateDownloadAggregate: () => events.push('aggregate'),
      taskLog: (item, message) => events.push(['log', message]),
      pumpDownloads: () => events.push('pump'),
      resolveDownloadConflict: async (item, overwrite) => events.push(['resolve', overwrite]),
      openFolder: (target) => events.push(['open', target]),
    },
  };
}

test('POST download links validates and appends links', async () => {
  const value = task();
  const ctx = context(value);
  const res = response();
  await handleDownloadRoutes({
    req: req({ url: 'https://example.com/a.zip', filename: '../a.zip' }),
    res,
    method: 'POST',
    pathname: '/api/downloads/d1/links',
    ...ctx.args,
  });
  assert.equal(value.links.length, 1);
  assert.equal(value.links[0].url, 'https://example.com/a.zip');
  assert.equal(value.links[0].filename, 'a.zip');
  assert.equal(ctx.events.includes('aggregate'), true);
  assert.equal(ctx.events.includes('save'), true);
  await assert.rejects(
    handleDownloadRoutes({
      req: req({ url: 'http://example.com/a.zip' }),
      res,
      method: 'POST',
      pathname: '/api/downloads/d1/links',
      ...ctx.args,
    }),
    (error) => error.code === 'BAD_URL',
  );
});

test('POST download pause updates status and stops the runtime', async () => {
  const value = task({
    status: 'downloading',
    links: [{ url: 'https://example.com/a.zip', status: 'downloading' }],
  });
  const ctx = context(value);
  const res = response();
  await handleDownloadRoutes({
    req: req(),
    res,
    method: 'POST',
    pathname: '/api/downloads/d1/pause',
    ...ctx.args,
  });
  assert.equal(value.status, 'paused');
  assert.equal(value.links[0].status, 'paused');
  assert.equal(ctx.events.includes('stop'), true);
  assert.equal(ctx.events.some((event) => Array.isArray(event) && event[0] === 'log'), true);
});

test('POST download resolve passes the overwrite flag', async () => {
  const value = task({ conflicts: [{ gameId: 'g1' }] });
  const ctx = context(value);
  const res = response();
  await handleDownloadRoutes({
    req: req({ overwrite: true }),
    res,
    method: 'POST',
    pathname: '/api/downloads/d1/resolve',
    ...ctx.args,
  });
  assert.deepEqual(ctx.events.find((event) => Array.isArray(event) && event[0] === 'resolve'), [
    'resolve',
    true,
  ]);
});
