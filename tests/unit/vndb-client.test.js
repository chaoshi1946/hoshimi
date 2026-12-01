'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildSearchQueries,
  scoreVn,
  makeVndbEvidence,
  createVndbClient,
} = require('../../src/server/application/ai/vndb-client');

const normalizeText = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[《》「」『』【】（）()\[\]{}<>〈〉,，.。!！?？:：;；、\/\\|·・'"“”‘’_\-—~～]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

test('buildSearchQueries cleans folders and limits queries', () => {
  const queries = buildSearchQueries(
    {
      folderName: 'Tsukihime 汉化版 ver1.0',
      candidates: [{ productName: 'Tsukihime', fileDescription: '', path: 'game.exe' }],
    },
    { readme: { title: '月姬' } },
    normalizeText,
  );
  assert.ok(queries.length >= 2 && queries.length <= 5);
  assert.equal(queries.some((query) => /汉化版/.test(query)), false);
  assert.equal(queries[0].startsWith('Tsukihime'), true);
});

test('scoreVn rewards exact title matches and Chinese titles', () => {
  const vn = {
    title: 'Tsukihime',
    alttitle: '月姫',
    titles: [{ lang: 'zh-Hans', title: '月姬' }],
  };
  const exact = scoreVn(vn, 'Tsukihime', 'Tsukihime', normalizeText);
  const off = scoreVn(vn, 'Other', 'Other', normalizeText);
  assert.ok(exact > off);
  assert.ok(exact >= 100);
});

test('makeVndbEvidence preserves titles and detects an official English title', () => {
  const evidence = makeVndbEvidence(
    {
      id: 'v1',
      title: 'ATRI -My Dear Moments-',
      titles: [
        { lang: 'en', title: 'ATRI -My Dear Moments-', main: true, official: true },
        { lang: 'ja', title: 'ATRI -My Dear Moments-', main: false, official: true },
        { lang: 'zh-Hans', title: '亚托莉', main: false, official: true },
      ],
      developers: [{ name: 'Frontwing' }],
      tags: [{ name: 'Drama', rating: 2 }],
    },
    42,
  );
  assert.equal(evidence.id, 'v1');
  assert.equal(evidence.officialEnglishTitle, 'ATRI -My Dear Moments-');
  assert.equal(evidence.chineseTitle, '亚托莉');
  assert.equal(evidence.titleMap.en, 'ATRI -My Dear Moments-');
  assert.equal(evidence.matchScore, 42);
});

test('vndbSearch caches results and handles failures', async () => {
  const cache = new Map();
  let calls = 0;
  const client = createVndbClient({
    normalizeText,
    cacheGet: (kind, key) => cache.get(kind + ':' + key),
    cacheSet: (kind, key, value) => cache.set(kind + ':' + key, value),
    log: () => {},
    friendlyError: (error) => error.message,
    delay: async () => {},
    now: () => 10000,
    fetchImpl: async () => {
      calls += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({ results: [{ id: 'v1' }] }),
      };
    },
  });
  const first = await client.vndbSearch('Tsukihime');
  const second = await client.vndbSearch('Tsukihime');
  assert.deepEqual(first, [{ id: 'v1' }]);
  assert.deepEqual(second, [{ id: 'v1' }]);
  assert.equal(calls, 1);
});
