'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { handleRootRoutes } = require('../../src/server/http/routes/roots');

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

function context(root) {
  let saves = 0;
  const settings = { root, monitorRoots: [root] };
  return {
    settings,
    saves: () => saves,
    args: {
      settings,
      saveSettings: () => { saves += 1; },
      monitoredRoots: () => settings.monitorRoots,
      presentSettings: () => ({ root: settings.root }),
      listRootFolders: async () => ['GameA', 'GameB'],
      games: [{ id: 'g1', folderPath: path.join(root, 'GameA') }],
    },
  };
}

test('GET roots returns the monitored list', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-roots-'));
  const ctx = context(folder);
  const res = response();
  const handled = await handleRootRoutes({
    req: req(),
    res,
    method: 'GET',
    pathname: '/api/roots',
    query: new URLSearchParams(),
    ...ctx.args,
  });
  assert.equal(handled, true);
  const body = res.calls.find((call) => call.body)?.body;
  assert.deepEqual(body.roots, [folder]);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('POST roots adds a valid root and validates missing folders', async () => {
  const first = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-roots-a-'));
  const second = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-roots-b-'));
  const ctx = context(first);
  const res = response();
  await handleRootRoutes({
    req: req({ path: second }),
    res,
    method: 'POST',
    pathname: '/api/roots',
    query: new URLSearchParams(),
    ...ctx.args,
  });
  assert.deepEqual(ctx.settings.monitorRoots, [first, second]);
  assert.equal(ctx.saves(), 1);
  await assert.rejects(
    handleRootRoutes({
      req: req({ path: path.join(first, 'missing') }),
      res,
      method: 'POST',
      pathname: '/api/roots',
      query: new URLSearchParams(),
      ...ctx.args,
    }),
    (error) => error.code === 'ROOT_NOT_FOUND',
  );
  fs.rmSync(first, { recursive: true, force: true });
  fs.rmSync(second, { recursive: true, force: true });
});

test('DELETE roots allows zero roots and folders report indexing', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-roots-'));
  const ctx = context(folder);
  const res = response();
  await handleRootRoutes({
    req: req({ path: folder }),
    res,
    method: 'DELETE',
    pathname: '/api/roots',
    query: new URLSearchParams(),
    ...ctx.args,
  });
  assert.deepEqual(ctx.settings.monitorRoots, []);
  assert.equal(ctx.settings.root, '');
  assert.equal(ctx.settings.rootsOnboarded, true);
  await handleRootRoutes({
    req: req({ path: folder }),
    res,
    method: 'POST',
    pathname: '/api/roots',
    query: new URLSearchParams(),
    ...ctx.args,
  });
  await handleRootRoutes({
    req: req(),
    res,
    method: 'GET',
    pathname: '/api/folders',
    query: new URLSearchParams(),
    ...ctx.args,
  });
  const body = res.calls.filter((call) => call.body).at(-1)?.body;
  assert.equal(body.root, folder);
  assert.equal(body.folders.length, 2);
  assert.equal(body.folders[0].indexed, true);
  assert.equal(body.folders[1].indexed, false);
  fs.rmSync(folder, { recursive: true, force: true });
});
