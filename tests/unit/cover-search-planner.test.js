'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  coverHostOf,
  isTrustedCoverHost,
  isCoverContentHost,
  extractPageImageUrls,
  isPageCoverImage,
  extractSteamAppIds,
  buildCoverQueries,
  imageRelevanceKeys,
} = require('../../src/server/application/cover/search-planner');

const normalizeText = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[《》「」『』【】（）()\[\]{}<>〈〉,，.。!！?？:：;；、\/\\|·・'"“”‘’_\-—~～]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

test('cover host helpers distinguish trusted and content hosts', () => {
  assert.equal(coverHostOf('https://www.vndb.org/v1'), 'vndb.org');
  assert.equal(coverHostOf('bad'), '');
  assert.equal(isTrustedCoverHost('https://vndb.org/v1', ['vndb.org']), true);
  assert.equal(isTrustedCoverHost('https://evil.example', ['vndb.org']), false);
  assert.equal(isCoverContentHost('https://zh.moegirl.org.cn/page'), true);
});

test('extractPageImageUrls reads og:image and resolves relative URLs', () => {
  const html = `
    <meta property="og:image" content="//cdn.example.com/a.jpg">
    <meta name="twitter:image" content="/b.png">
    <link rel="image_src" href="c.webp">
    <meta property="og:image" content="https://cdn.example.com/icon.svg">`;
  const urls = extractPageImageUrls(html, 'https://page.example/game');
  assert.deepEqual(urls, [
    'https://cdn.example.com/a.jpg',
    'https://page.example/b.png',
    'https://page.example/c.webp',
  ]);
});

test('isPageCoverImage enforces the legacy minimum sizes', () => {
  assert.equal(isPageCoverImage({ w: 600, h: 800 }), true);
  assert.equal(isPageCoverImage({ w: 1000, h: 560 }), true);
  assert.equal(isPageCoverImage({ w: 600, h: 450 }), false);
  assert.equal(isPageCoverImage(null), false);
});

test('extractSteamAppIds and query builders preserve legacy behavior', () => {
  assert.deepEqual(
    extractSteamAppIds([{ url: 'https://store.steampowered.com/app/12345/Game/' }]),
    ['12345'],
  );
  const queries = buildCoverQueries(
    { name: 'Game', originalTitle: 'ゲーム', folderName: 'Game_ver1.0' },
    { vndb: [] },
    { cover: true, normalizeText },
  );
  assert.equal(queries.length >= 1, true);
  assert.match(queries[0], /封面|cover/);
  const keys = imageRelevanceKeys(
    { name: 'Game', originalTitle: '', folderName: 'Game_ver1.0' },
    null,
    normalizeText,
  );
  assert.equal(keys.includes('game'), true);
});
