'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createImageSearch } = require('../../src/server/infrastructure/images/image-search');

function client(fetchImpl) {
  const logs = [];
  return {
    logs,
    api: createImageSearch({
      log: (line) => logs.push(line),
      friendlyError: (error) => error.message,
      fetchImpl,
    }),
  };
}

test('downloadImage rejects invalid URLs and non-image content', async () => {
  const { api } = client(async () => ({
    ok: true,
    headers: { get: () => 'text/html' },
    arrayBuffer: async () => Buffer.alloc(0),
  }));
  assert.equal(await api.downloadImage('not a url'), null);
  assert.equal(await api.downloadImage('https://example.com/a'), null);
});

test('downloadImage rejects small images', async () => {
  const { api } = client(async () => ({
    ok: true,
    headers: { get: (name) => (name === 'content-type' ? 'image/jpeg' : '100') },
    arrayBuffer: async () => Buffer.alloc(100),
  }));
  assert.equal(await api.downloadImage('https://example.com/a.jpg'), null);
});

test('bingImageSearch parses image results and filters adult entries', async () => {
  const html = `
    <a class="iusc" m="{&quot;murl&quot;:&quot;https://img.example.com/a.jpg&quot;,&quot;purl&quot;:&quot;https://page&quot;,&quot;t&quot;:&quot;Cover&quot;}"></a>
    <a class="iusc" m="{&quot;murl&quot;:&quot;https://img.example.com/r18.jpg&quot;,&quot;t&quot;:&quot;r18&quot;}"></a>
    <a class="iusc" m="not json"></a>`;
  const { api, logs } = client(async () => ({
    ok: true,
    text: async () => html,
  }));
  const results = await api.bingImageSearch('Game');
  assert.equal(results.length, 1);
  assert.equal(results[0].url, 'https://img.example.com/a.jpg');
  assert.equal(results[0].referer, 'https://page');
  assert.equal(logs.some((line) => line.includes('Bing 图片搜索')), true);
});
