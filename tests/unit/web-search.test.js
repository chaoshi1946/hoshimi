'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWebSearch } = require('../../src/server/application/ai/web-search');

function client({ tavilyKey = '', fetchImpl, cache = new Map() } = {}) {
  return createWebSearch({
    getTavilyKey: () => tavilyKey,
    normalizeText: (value) => String(value || '').toLowerCase().trim(),
    cacheGet: (kind, key) => cache.get(kind + ':' + key),
    cacheSet: (kind, key, value) => cache.set(kind + ':' + key, value),
    log: () => {},
    friendlyError: (error) => error.message,
    delay: async () => {},
    now: () => 10000,
    fetchImpl,
  });
}

test('tavilySearch returns [] without a key', async () => {
  const search = client();
  assert.deepEqual(await search.tavilySearch('x'), []);
});

test('tavilySearch maps results and images', async () => {
  const search = client({
    tavilyKey: 'tvly',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        results: [{ title: 'A', url: 'https://a', content: 'content' }],
        images: ['https://img', { url: 'https://img2' }, 'bad'],
      }),
    }),
  });
  const results = await search.tavilySearch('query');
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'A');
  assert.deepEqual(results.images, ['https://img', 'https://img2']);
});

test('bingSearch parses result blocks and filters junk', async () => {
  const html = `
    <li class="b_algo"><h2><a href="https://vndb.org/v1">Tsukihime - VNDB</a></h2><p>A visual novel.</p></li>
    <li class="b_algo"><h2><a href="https://dictionary.cambridge.org/x">Dictionary</a></h2><p>word</p></li>
    <li class="b_algo"><h2><a href="https://example.com/x">Other</a></h2><p>nothing</p></li>`;
  const search = client({
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => html }),
  });
  const results = await search.bingSearch('Tsukihime');
  assert.equal(results.length, 1);
  assert.equal(results[0].url, 'https://vndb.org/v1');
  assert.equal(results[0].source, 'web');
});

test('bingSearch caches by normalized query', async () => {
  let calls = 0;
  const search = client({
    fetchImpl: async () => {
      calls += 1;
      return {
        ok: true,
        status: 200,
        text: async () =>
          '<li class="b_algo"><h2><a href="https://vndb.org/v1">Game VNDB</a></h2><p>galgame</p></li>',
      };
    },
  });
  const first = await search.bingSearch('Game');
  const second = await search.bingSearch('Game');
  assert.equal(first.length, 1);
  assert.deepEqual(second, first);
  assert.equal(calls, 1);
});
