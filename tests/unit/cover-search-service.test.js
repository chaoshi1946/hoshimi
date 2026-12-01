'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createCoverSearchService } = require('../../src/server/application/cover/cover-search');
const planner = require('../../src/server/application/cover/search-planner');

function service(overrides = {}) {
  return createCoverSearchService({
    settings: { coverSources: [], coverSearchPrompt: '' },
    effectiveApiKey: () => '',
    effectiveTavilyKey: () => '',
    DEFAULT_COVER_PROMPT: 'prompt',
    appendLog: () => {},
    normalizeSearchText: (value) => String(value || '').toLowerCase(),
    decodeHtmlEntities: (value) => String(value || ''),
    stripHtml: (value) => String(value || ''),
    downloadImage: async () => ({ w: 1200, h: 800, buffer: Buffer.from('image') }),
    bingImageSearch: async () => [],
    tavilySearch: async () => [],
    deepseekChat: async () => '{}',
    parseAiJson: () => ({}),
    buildCoverQueries: () => [],
    imageRelevanceKeys: () => [],
    isRelevantImage: () => true,
    deterministicCoverPages: (game, pages) => pages,
    isTrustedCoverHost: () => false,
    isTrustedTitleArtResult: () => false,
    extractSteamAppIds: () => [],
    extractPageImageUrls: planner.extractPageImageUrls,
    isPageCoverImage: planner.isPageCoverImage,
    coverHostOf: planner.coverHostOf,
    isHighResTitleArt: () => true,
    isCoverContentHost: () => false,
    COVER_BAD_IMAGE: planner.COVER_BAD_IMAGE,
    COVER_CONTENT_HOSTS: planner.COVER_CONTENT_HOSTS,
    ...overrides,
  });
}

test('fetchPageCover downloads an og:image that passes the size gate', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    headers: { get: () => 'text/html' },
    text: async () =>
      '<html><head><title>Game</title><meta property="og:image" content="https://img/a.jpg"></head></html>',
  });
  try {
    const cover = await service().fetchPageCover({ url: 'https://page/game' }, Date.now() + 5000);
    assert.equal(cover.imageUrl, 'https://img/a.jpg');
    assert.equal(cover.image.w, 1200);
  } finally {
    global.fetch = originalFetch;
  }
});

test('chooseCoverPages falls back without an API key', async () => {
  const pages = [{ url: 'https://vndb.org/v1', title: 'Game', snippet: '' }];
  const picked = await service().chooseCoverPages(
    { name: 'Game', folderName: 'Game', originalTitle: '' },
    { vndb: [] },
    pages,
    Date.now() + 5000,
  );
  assert.deepEqual(picked, pages);
});
