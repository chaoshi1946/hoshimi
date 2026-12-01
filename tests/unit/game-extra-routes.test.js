'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { handleGameExtraRoutes } = require('../../src/server/http/routes/game-extra');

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

function deps(game) {
  const games = game ? [game] : [];
  return {
    findGame: (id) => games.find((item) => item.id === id),
    publicGame: (value) => ({ id: value.id, name: value.name }),
    saveGames: () => {},
    appendLog: () => {},
    buildAiContext: () => ({}),
    collectWebEvidence: async () => ({ vndb: [], web: [] }),
    fetchOnlineCover: async () => null,
    saveOnlineCover: () => {},
    effectiveTavilyKey: () => '',
    collectTavilyCoverCandidates: async () => [],
    clearNetworkCoverOptions: () => {},
    addCoverOption: () => null,
    activateCoverOption: () => false,
    removeCoverOption: () => false,
    clearCover: () => {},
    serveFile: () => {},
    imageDimensions: () => ({ w: 1, h: 1 }),
    coverHashBuffer: () => 'hash',
    IMAGE_EXT: new Set(['.jpg']),
    listImages: async () => [],
    enrichGames: async () => 0,
    effectiveApiKey: () => '',
    detectGame: async () => ({ candidates: [], lowConfidence: false }),
    chooseEntry: () => ({ entry: null }),
    catalog: { games: {} },
    revealFile: () => true,
    openFolder: () => {},
  };
}

test('game extra routes reject unknown games', async () => {
  await assert.rejects(
    handleGameExtraRoutes({
      req: req(),
      res: response(),
      method: 'POST',
      pathname: '/api/games/missing/open',
      query: new URLSearchParams(),
      ...deps(null),
    }),
    (error) => error.code === 'GAME_NOT_FOUND',
  );
});

test('enrich requires an API key before reading the body', async () => {
  const game = { id: 'g1', name: 'Game' };
  await assert.rejects(
    handleGameExtraRoutes({
      req: req({ force: true }),
      res: response(),
      method: 'POST',
      pathname: '/api/games/g1/enrich',
      query: new URLSearchParams(),
      ...deps(game),
    }),
    (error) => error.code === 'NO_API_KEY',
  );
});

test('redetect refreshes candidates and keeps the response shape', async () => {
  const game = {
    id: 'g1',
    name: 'Game',
    folderName: 'Game',
    folderPath: 'C:\\Games\\Game',
    userEdited: { entry: false },
    candidates: [],
  };
  const res = response();
  const handled = await handleGameExtraRoutes({
    req: req(),
    res,
    method: 'POST',
    pathname: '/api/games/g1/redetect',
    query: new URLSearchParams(),
    ...deps(game),
  });
  assert.equal(handled, true);
  const body = res.calls.find((call) => call.body)?.body;
  assert.equal(body.ok, true);
  assert.equal(body.game.id, 'g1');
});
