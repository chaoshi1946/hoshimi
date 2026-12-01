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

function context(downloads) {
  let list = downloads.slice();
  let saves = 0;
  const stopped = [];
  return {
    get list() { return list; },
    saves: () => saves,
    stopped,
    args: {
      getDownloads: () => list,
      setDownloads: (next) => { list = next; },
      createDownloadTask: () => ({ id: 'd_new', createdAt: 3, links: [], status: 'queued' }),
      stopDownloadRuntime: (task) => stopped.push(task.id),
      saveDownloads: () => { saves += 1; },
      presentDownloads: () => list.map((task) => ({ id: task.id })),
      findAria2: () => true,
      findSevenZip: () => false,
    },
  };
}

test('GET downloads returns tasks and tool availability', async () => {
  const ctx = context([{ id: 'd1', createdAt: 1 }]);
  const res = response();
  const handled = await handleDownloadRoutes({
    req: req(),
    res,
    method: 'GET',
    pathname: '/api/downloads',
    ...ctx.args,
  });
  assert.equal(handled, true);
  const body = res.calls.find((call) => call.body)?.body;
  assert.deepEqual(body.available, { aria2: true, sevenZip: false });
  assert.equal(body.downloads.length, 1);
});

test('POST downloads creates and returns the task', async () => {
  const ctx = context([{ id: 'd_new', createdAt: 3 }]);
  const res = response();
  await handleDownloadRoutes({
    req: req({ url: 'https://example.com/a.zip' }),
    res,
    method: 'POST',
    pathname: '/api/downloads',
    ...ctx.args,
  });
  const body = res.calls.find((call) => call.body)?.body;
  assert.equal(body.task.id, 'd_new');
});

test('DELETE downloads stops and removes a task', async () => {
  const ctx = context([
    { id: 'd1', createdAt: 1 },
    { id: 'd2', createdAt: 2 },
  ]);
  const res = response();
  await handleDownloadRoutes({
    req: req(),
    res,
    method: 'DELETE',
    pathname: '/api/downloads/d1',
    ...ctx.args,
  });
  assert.deepEqual(ctx.stopped, ['d1']);
  assert.deepEqual(ctx.list.map((task) => task.id), ['d2']);
  assert.equal(ctx.saves(), 1);
  await assert.rejects(
    handleDownloadRoutes({
      req: req(),
      res,
      method: 'DELETE',
      pathname: '/api/downloads/missing',
      ...ctx.args,
    }),
    (error) => error.code === 'DOWNLOAD_NOT_FOUND',
  );
});
