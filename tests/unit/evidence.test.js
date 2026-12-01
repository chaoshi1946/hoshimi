'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEvidenceCollector } = require('../../src/server/application/ai/evidence');

function collector(overrides = {}) {
  const calls = { bing: [] };
  const collect = createEvidenceCollector({
    buildSearchQueries: () => ['Query'],
    vndbSearch: async () => [],
    scoreVn: () => 0,
    makeVndbEvidence: (vn, score) => ({ id: vn.id, matchScore: score }),
    bingSearch: async (query) => {
      calls.bing.push(query);
      return [{ source: 'web', title: 'Result', url: 'https://example.com' }];
    },
    ...overrides,
  });
  return { collect, calls };
}

test('collectWebEvidence skips web search when VNDB is confident', async () => {
  const { collect, calls } = collector({
    vndbSearch: async () => [{ id: 'v1', title: 'Game' }],
    scoreVn: () => 60,
  });
  const evidence = await collect({ folderName: 'Game' }, { readme: null });
  assert.equal(evidence.vndb.length, 1);
  assert.equal(evidence.vndb[0].matchScore >= 45, true);
  assert.equal(calls.bing.length, 0);
  assert.deepEqual(evidence.queries, ['Query']);
});

test('collectWebEvidence falls back to Bing when VNDB is empty', async () => {
  const { collect, calls } = collector();
  const evidence = await collect({ folderName: 'Game' }, { readme: null });
  assert.equal(evidence.vndb.length, 0);
  assert.equal(evidence.web.length, 1);
  assert.equal(calls.bing.length >= 1, true);
  assert.match(calls.bing[0], /galgame|游戏/);
});

test('collectWebEvidence deduplicates VNDB and web results', async () => {
  const { collect } = collector({
    vndbSearch: async () => [
      { id: 'v1', title: 'Game' },
      { id: 'v1', title: 'Game' },
    ],
    scoreVn: () => 30,
    bingSearch: async () => [
      { source: 'web', title: 'A', url: 'https://a' },
      { source: 'web', title: 'A', url: 'https://a' },
    ],
  });
  const evidence = await collect({ folderName: 'Game' }, { readme: null });
  assert.equal(evidence.vndb.length, 1);
  assert.equal(evidence.web.length, 0);
});
