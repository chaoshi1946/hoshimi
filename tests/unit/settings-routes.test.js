'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { handleSettingsRoutes } = require('../../src/server/http/routes/settings');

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

function context(settings) {
  let saves = 0;
  return {
    settings,
    saves: () => saves,
    args: {
      settings,
      saveSettings: () => { saves += 1; },
      presentSettings: () => ({ root: settings.root, autoEnrich: settings.autoEnrich }),
      normalizeBase: (value) => String(value || '').replace(/\/+$/, '').replace(/\/chat\/completions$/, ''),
    },
  };
}

function baseSettings(root) {
  return {
    root,
    monitorRoots: [root],
    deepseek: { apiKey: '', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
    autoEnrich: true,
    coverSearchPrompt: '',
    coverSources: [],
    tavilyApiKey: '',
    detailMode: 'drawer',
    pageStyle: 'editorial',
    recentPlayFilter: '30d',
  };
}

test('GET settings returns the presenter payload', async () => {
  const ctx = context(baseSettings('D:\\Games'));
  const res = response();
  const handled = await handleSettingsRoutes({
    req: req(),
    res,
    method: 'GET',
    pathname: '/api/settings',
    ...ctx.args,
  });
  assert.equal(handled, true);
  const body = res.calls.find((call) => call.body)?.body;
  assert.equal(body.root, 'D:\\Games');
  assert.equal(body.autoEnrich, true);
});

test('POST settings validates root and updates editable fields', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-settings-'));
  const settings = baseSettings(folder);
  const ctx = context(settings);
  const res = response();
  await handleSettingsRoutes({
    req: req({
      root: folder,
      deepseek: { baseUrl: 'https://api.example.com/v1/chat/completions', model: 'custom' },
      autoEnrich: false,
      devMode: true,
      pageStyle: 'archive',
      detailMode: 'full',
      recentPlayFilter: '7d',
    }),
    res,
    method: 'POST',
    pathname: '/api/settings',
    ...ctx.args,
  });
  assert.equal(settings.root, folder);
  assert.equal(settings.deepseek.baseUrl, 'https://api.example.com/v1');
  assert.equal(settings.deepseek.model, 'custom');
  assert.equal(settings.autoEnrich, false);
  assert.equal(settings.devMode, true);
  assert.equal(settings.pageStyle, 'archive');
  assert.equal(settings.detailMode, 'full');
  assert.equal(settings.recentPlayFilter, '7d');
  assert.equal(ctx.saves(), 1);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('POST settings rejects a missing root and preserves masked keys', async () => {
  const settings = baseSettings('D:\\Games');
  settings.deepseek.apiKey = 'sk-secret';
  const ctx = context(settings);
  const res = response();
  await assert.rejects(
    handleSettingsRoutes({
      req: req({ root: 'D:\\missing' }),
      res,
      method: 'POST',
      pathname: '/api/settings',
      ...ctx.args,
    }),
    (error) => error.code === 'ROOT_NOT_FOUND',
  );
  await handleSettingsRoutes({
    req: req({ deepseek: { apiKey: '••••', model: 'next' } }),
    res,
    method: 'POST',
    pathname: '/api/settings',
    ...ctx.args,
  });
  assert.equal(settings.deepseek.apiKey, 'sk-secret');
  assert.equal(settings.deepseek.model, 'next');
});
