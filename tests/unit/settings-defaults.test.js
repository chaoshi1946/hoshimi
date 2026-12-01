'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  createDefaultSettings,
  normalizeCoverSources,
  DEFAULT_COVER_PROMPT,
  DEFAULT_COVER_SOURCES,
  normalizeRecentPlayFilter,
} = require('../../src/server/domain/settings/defaults');

test('default settings keep the legacy shape', () => {
  const settings = createDefaultSettings('D:\\Games');
  assert.equal(settings.version, 1);
  assert.equal(settings.root, 'D:\\Games');
  assert.equal(settings.deepseek.baseUrl, 'https://api.deepseek.com');
  assert.equal(settings.coverSearchPrompt, DEFAULT_COVER_PROMPT);
  assert.equal(settings.coverSources.length, DEFAULT_COVER_SOURCES.length);
  assert.equal(settings.downloadAutoExtract, true);
  assert.equal(settings.downloadAutoAdd, true);
  assert.equal(settings.recentPlayFilter, '30d');
});

test('recent play filter normalizes to a supported range', () => {
  assert.equal(normalizeRecentPlayFilter('3d'), '3d');
  assert.equal(normalizeRecentPlayFilter('365d'), '365d');
  assert.equal(normalizeRecentPlayFilter('week'), '30d');
  assert.equal(normalizeRecentPlayFilter(null), '30d');
});

test('cover sources normalize hosts and preserve order', () => {
  assert.deepEqual(
    normalizeCoverSources([
      'https://www.VNDB.org/path',
      'vndb.org',
      'steam',
      'https://store.steampowered.com:443/game',
      '  ',
    ]),
    ['vndb.org', 'store.steampowered.com'],
  );
  assert.deepEqual(normalizeCoverSources('a.com, b.com\nhttps://www.a.com'), ['a.com', 'b.com']);
  assert.deepEqual(normalizeCoverSources(null), []);
});
