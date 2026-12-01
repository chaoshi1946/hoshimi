'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { handleCollectionRoutes } = require('../../src/server/http/routes/collections');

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

function context() {
  const collections = {
    folders: [
      { id: 'default', name: '我的收藏', system: true, createdAt: 1, gameIds: [] },
    ],
  };
  const games = [{ id: 'g1', favorite: false }];
  const saves = { collections: 0, games: 0 };
  return {
    collections,
    games,
    saves,
    args: {
      collections,
      games,
      saveCollections: () => { saves.collections += 1; },
      saveGames: () => { saves.games += 1; },
      presentCollections: () => ({ folders: collections.folders.map((folder) => ({ ...folder })) }),
    },
  };
}

test('GET collections returns the existing payload shape', async () => {
  const ctx = context();
  const res = response();
  const handled = await handleCollectionRoutes({
    req: req(),
    res,
    method: 'GET',
    pathname: '/api/collections',
    ...ctx.args,
  });
  assert.equal(handled, true);
  const body = res.calls.find((call) => call.body)?.body;
  assert.equal(body.ok, true);
  assert.equal(body.collections.folders.length, 1);
});

test('POST collections validates names and creates a custom folder', async () => {
  const ctx = context();
  const res = response();
  await handleCollectionRoutes({
    req: req({ name: '系列' }),
    res,
    method: 'POST',
    pathname: '/api/collections',
    ...ctx.args,
  });
  assert.equal(ctx.collections.folders.length, 2);
  assert.equal(ctx.collections.folders[1].name, '系列');
  assert.equal(ctx.saves.collections, 1);
  await assert.rejects(
    handleCollectionRoutes({
      req: req({ name: '' }),
      res,
      method: 'POST',
      pathname: '/api/collections',
      ...ctx.args,
    }),
    (error) => error.code === 'EMPTY_NAME',
  );
});

test('system collection cannot be renamed or deleted', async () => {
  const ctx = context();
  const res = response();
  await assert.rejects(
    handleCollectionRoutes({
      req: req({ name: 'X' }),
      res,
      method: 'PATCH',
      pathname: '/api/collections/default',
      ...ctx.args,
    }),
    (error) => error.code === 'SYSTEM_COLLECTION',
  );
  await assert.rejects(
    handleCollectionRoutes({
      req: req(),
      res,
      method: 'DELETE',
      pathname: '/api/collections/default',
      ...ctx.args,
    }),
    (error) => error.code === 'SYSTEM_COLLECTION',
  );
});
