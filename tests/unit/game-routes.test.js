'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { handleGameRoutes } = require('../../src/server/http/routes/games');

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
  const game = {
    id: 'g1',
    name: 'Old',
    folderPath: 'C:\\Games\\G1',
    favorite: false,
    userEdited: {},
    playCount: 0,
  };
  let games = [game];
  const calls = { favorites: [], collections: 0, games: 0 };
  return {
    game,
    calls,
    getGames: () => games,
    setGames: (next) => { games = next; },
    args: {
      getGames: () => games,
      setGames: (next) => { games = next; },
      findGame: (id) => games.find((item) => item.id === id),
      setDefaultMembership: (id, member) => calls.favorites.push([id, member]),
      saveCollections: () => { calls.collections += 1; },
      saveGames: () => { calls.games += 1; },
      presentGame: (value) => ({ id: value.id, name: value.name, favorite: value.favorite }),
      presentCollections: () => ({ folders: [] }),
      removeGameFromCollections: () => { calls.removed = (calls.removed || 0) + 1; },
      running: new Map(),
      launchGame: (value) => ({ elevated: false, pid: 42, launched: value.id }),
    },
  };
}

test('PATCH game applies fields and syncs the default collection', async () => {
  const ctx = context();
  const res = response();
  const handled = await handleGameRoutes({
    req: req({ name: 'New', favorite: true }),
    res,
    method: 'PATCH',
    pathname: '/api/games/g1',
    ...ctx.args,
  });
  assert.equal(handled, true);
  assert.equal(ctx.game.name, 'New');
  assert.deepEqual(ctx.calls.favorites, [['g1', true]]);
  assert.equal(ctx.calls.collections, 1);
  assert.equal(ctx.calls.games, 1);
  const body = res.calls.find((call) => call.body)?.body;
  assert.equal(body.game.name, 'New');
});

test('DELETE game refuses a running game', async () => {
  const ctx = context();
  ctx.args.running.set('g1', {});
  await assert.rejects(
    handleGameRoutes({
      req: req(),
      res: response(),
      method: 'DELETE',
      pathname: '/api/games/g1',
      ...ctx.args,
    }),
    (error) => error.code === 'GAME_RUNNING',
  );
});

test('DELETE game removes it from the library and collections', async () => {
  const ctx = context();
  const res = response();
  const handled = await handleGameRoutes({
    req: req(),
    res,
    method: 'DELETE',
    pathname: '/api/games/g1',
    ...ctx.args,
  });
  assert.equal(handled, true);
  assert.equal(ctx.getGames().length, 0);
  assert.equal(ctx.calls.removed, 1);
  assert.equal(ctx.calls.games, 1);
  assert.equal(ctx.calls.collections, 1);
});

test('POST launch returns the launch result and public game', async () => {
  const ctx = context();
  const res = response();
  const handled = await handleGameRoutes({
    req: req(),
    res,
    method: 'POST',
    pathname: '/api/games/g1/launch',
    ...ctx.args,
  });
  assert.equal(handled, true);
  const body = res.calls.find((call) => call.body)?.body;
  assert.equal(body.ok, true);
  assert.equal(body.pid, 42);
  assert.equal(body.launched, 'g1');
  assert.equal(body.game.id, 'g1');
});
