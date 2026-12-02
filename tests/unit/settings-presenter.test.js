'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { presentSettings } = require('../../src/server/http/presenters/settings-presenter');
const { createDefaultSettings } = require('../../src/server/domain/settings/defaults');

test('presentSettings masks keys and preserves safe defaults', () => {
  const settings = createDefaultSettings('D:\\Games');
  const view = presentSettings(settings, {
    apiKey: 'sk-abcdefghijkl',
    tavilyKey: 'tvly-secret',
    monitoredRoots: ['D:\\Games'],
    rootExists: true,
  });
  assert.equal(view.root, 'D:\\Games');
  assert.equal(view.rootExists, true);
  assert.equal(view.monitorRoots.length, 1);
  assert.equal(view.deepseek.hasKey, true);
  assert.equal(view.deepseek.keyHint, 'sk-ab••••ijkl');
  assert.equal(view.deepseek.fromEnv, false);
  assert.equal(view.tavily.hasKey, true);
  assert.equal(view.tavily.fromEnv, false);
  assert.equal(view.downloadAutoExtract, true);
  assert.equal(view.autoEnrich, true);
  assert.equal(view.devMode, false);
  assert.equal(view.detailMode, 'drawer');
  assert.equal(view.pageStyle, 'editorial');
  assert.equal(view.recentPlayFilter, '30d');
});

test('presentSettings normalizes unsafe values and reports env keys', () => {
  const settings = createDefaultSettings('D:\\Games');
  settings.coverSearchPrompt = '';
  settings.pageStyle = 'unknown';
  settings.coverSources = ['https://www.vndb.org/path', 'bad'];
  settings.detailMode = 'full';
  settings.devMode = true;
  settings.recentPlayFilter = '365d';
  const view = presentSettings(settings, {
    apiKey: 'custom',
    tavilyKey: 'x',
    deepseekFromEnv: true,
    tavilyFromEnv: true,
  });
  assert.equal(view.deepseek.keyHint, '已配置');
  assert.equal(view.deepseek.fromEnv, true);
  assert.equal(view.tavily.fromEnv, true);
  assert.equal(view.pageStyle, 'editorial');
  assert.equal(view.detailMode, 'full');
  assert.equal(view.devMode, true);
  assert.equal(view.recentPlayFilter, '365d');
  assert.deepEqual(view.coverSources, ['vndb.org']);
  assert.ok(view.coverSearchPrompt.length > 0);
});
