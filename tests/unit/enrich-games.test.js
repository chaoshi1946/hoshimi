'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { enrichGames } = require('../../src/server/application/ai/enrich-games');

function game(id = 'g1') {
  return {
    id,
    name: 'Game',
    folderName: 'Game',
    folderPath: 'C:\\Games\\Game',
    aiError: null,
    knownApp: false,
    coverPath: null,
  };
}

function deps(overrides = {}) {
  const logs = [];
  let saves = 0;
  let calls = 0;
  return {
    logs,
    saves: () => saves,
    calls: () => calls,
    options: {
      hasApiKey: () => true,
      buildAiContext: (value) => ({ folder: value.folderName }),
      collectWebEvidence: async () => ({ vndb: [], web: [], sources: [] }),
      evidenceSourceLabels: () => [],
      aiMessages: () => [],
      knowledgeMessages: () => [],
      deepseekChat: async () => {
        calls += 1;
        return '{}';
      },
      parseAiJson: (value) => JSON.parse(value),
      applyAiResults: () => 1,
      applyVndbFallback: () => false,
      isFile: () => false,
      fetchOnlineCover: async () => null,
      saveOnlineCover: () => {},
      appendLog: (line) => logs.push(line),
      saveGames: () => { saves += 1; },
      friendlyError: (error) => error.message,
      ...overrides,
    },
  };
}

test('enrichGames applies AI results and updates the job', async () => {
  const target = game();
  const job = { cancelled: false, aiDone: 0, logs: [], log(message) { this.logs.push(message); } };
  const ctx = deps();
  const applied = await enrichGames([target], job, {}, ctx.options);
  assert.equal(applied, 1);
  assert.equal(ctx.saves(), 1);
  assert.equal(job.aiDone, 1);
});

test('enrichGames falls back to model knowledge when needed', async () => {
  const target = game();
  const job = { cancelled: false, aiDone: 0, log: () => {} };
  let applyCalls = 0;
  const ctx = deps({
    applyAiResults: () => {
      applyCalls += 1;
      return applyCalls === 1 ? 0 : 1;
    },
  });
  const applied = await enrichGames([target], job, {}, ctx.options);
  assert.equal(applied, 1);
  assert.equal(ctx.calls(), 2);
});

test('enrichGames records errors and stops on auth failure', async () => {
  const first = game('g1');
  const second = game('g2');
  const job = { cancelled: false, aiDone: 0, logs: [], log(message, level) { this.logs.push([level, message]); } };
  const error = new Error('bad key');
  error.status = 401;
  const ctx = deps({
    deepseekChat: async () => { throw error; },
  });
  const applied = await enrichGames([first, second], job, { concurrency: 1 }, ctx.options);
  assert.equal(applied, 0);
  assert.equal(first.aiError, 'bad key');
  assert.equal(second.aiError, null);
  assert.equal(job.aiDone, 1);
});

test('enrichGames requires an API key', async () => {
  const ctx = deps({ hasApiKey: () => false });
  await assert.rejects(
    enrichGames([game()], null, {}, ctx.options),
    (error) => error.code === 'NO_API_KEY',
  );
});

test('enrichGames runs batch AI requests concurrently', async () => {
  const games = Array.from({ length: 4 }, (_, index) => game('g' + index));
  let active = 0;
  let maxActive = 0;
  const ctx = deps({
    deepseekChat: async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise(resolve => setTimeout(resolve, 35));
      active--;
      return '{}';
    },
  });
  const applied = await enrichGames(games, null, {}, ctx.options);
  assert.equal(applied, 4);
  assert.ok(maxActive > 1, 'expected concurrent AI requests, got ' + maxActive);
  assert.ok(maxActive <= 4, 'concurrency should be capped at 4, got ' + maxActive);
});
