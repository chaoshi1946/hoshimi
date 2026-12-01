'use strict';

/*
 * Hoshimi API regression suite.
 * Runs a disposable server with an isolated data directory; never touches the real library.
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

const APP_DIR = path.resolve(__dirname, '..');
const SERVER = path.join(APP_DIR, 'server.js');

let tempRoot;
let dataDir;
let library;
let external;
let server;
let baseUrl;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.once('error', reject);
    socket.once('listening', () => {
      const port = socket.address().port;
      socket.close(() => resolve(port));
    });
    socket.listen(0, '127.0.0.1');
  });
}

async function call(route, options = {}) {
  const init = { method: options.method || 'GET', headers: {} };
  if (options.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }
  if (options.headers) Object.assign(init.headers, options.headers);
  const response = await fetch(baseUrl + route, init);
  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : {}; } catch {}
  return { status: response.status, headers: response.headers, text, json };
}

async function makeFile(file, text = 'fixture') {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, text);
}

async function waitForPing() {
  for (let i = 0; i < 80; i++) {
    try {
      const result = await call('/api/ping');
      if (result.status === 200 && result.json?.app === '星见') return;
    } catch {}
    await sleep(120);
  }
  throw new Error('test server did not start');
}

async function scan() {
  const started = await call('/api/scan', { method: 'POST', body: { ai: false } });
  assert.equal(started.status, 200, started.text);
  const id = started.json.job.id;
  for (let i = 0; i < 120; i++) {
    await sleep(120);
    const result = await call('/api/scan/' + encodeURIComponent(id));
    if (result.status !== 200) continue;
    if (result.json.status !== 'running') return result.json;
  }
  throw new Error('scan did not finish');
}

before(async () => {
  tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'hoshimi-test-'));
  dataDir = path.join(tempRoot, 'data');
  library = path.join(tempRoot, 'library');
  external = path.join(tempRoot, 'external');

  await makeFile(path.join(library, 'GameA', 'GameA.exe'), 'MZ fixture A');
  await makeFile(path.join(library, 'GameA', 'data.xp3'), 'xp3 fixture');
  await makeFile(path.join(library, 'GameB', 'Beta.exe'), 'MZ fixture B');
  await makeFile(path.join(library, 'GameB', 'readme.txt'), 'fixture readme');
  await makeFile(path.join(external, 'Extra', 'Extra.exe'), 'MZ fixture extra');

  await fsp.mkdir(dataDir, { recursive: true });
  await fsp.writeFile(path.join(dataDir, 'settings.json'), JSON.stringify({
    version: 1,
    root: library,
    deepseek: { apiKey: '', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
    autoEnrich: false,
    monitorRoots: [library],
    downloadDir: path.join(tempRoot, 'downloads'),
    downloadAutoExtract: false,
    downloadAutoAdd: false
  }, null, 2), 'utf8');

  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [SERVER, '--no-open', '--no-reuse', `--port=${port}`], {
    cwd: APP_DIR,
    env: { ...process.env, HOSHIMI_DATA_DIR: dataDir, HOSHIMI_QUIET: '1' },
    stdio: 'ignore',
    windowsHide: true
  });
  server.once('exit', code => {
    if (code && code !== 0) process.stderr.write(`test server exited ${code}\n`);
  });
  await waitForPing();
});

after(async () => {
  if (server && !server.killed) {
    try { server.kill(); } catch {}
    for (let i = 0; i < 30; i++) {
      if (server.exitCode !== null) break;
      await sleep(100);
    }
  }
  if (tempRoot) {
    for (let i = 0; i < 5; i++) {
      try { await fsp.rm(tempRoot, { recursive: true, force: true }); break; } catch { await sleep(250); }
    }
  }
});

test('ping and empty state are healthy', async () => {
  const ping = await call('/api/ping');
  assert.equal(ping.status, 200);
  assert.equal(ping.json.app, '星见');
  assert.equal(typeof ping.json.version, 'string');

  const state = await call('/api/state');
  assert.equal(state.status, 200);
  assert.equal(state.json.games.length, 0);
  assert.equal(state.json.settings.root, library);
  assert.deepEqual(state.json.settings.monitorRoots, [library]);
  assert.ok(Array.isArray(state.json.collections.folders));
  assert.equal(state.json.collections.folders.find(folder => folder.id === 'default').system, true);
});

test('static files support ETag revalidation and block traversal', async () => {
  const index = await call('/');
  assert.equal(index.status, 200);
  assert.match(index.text, /星见/);
  const etag = index.headers.get('etag');
  assert.ok(etag);

  const cached = await call('/', { headers: { 'If-None-Match': etag } });
  assert.equal(cached.status, 304);
  assert.equal(cached.text, '');

  const css = await call('/styles.css');
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type') || '', /text\/css/);

  const traversal = await call('/..%2Fserver.js');
  assert.notEqual(traversal.status, 200);
  assert.doesNotMatch(traversal.text, /HOSHIMI_DATA_DIR/);
});

test('scan discovers two games and lists indexed folders', async () => {
  const job = await scan();
  assert.equal(job.status, 'done');

  const state = await call('/api/state');
  assert.equal(state.json.games.length, 2);
  const names = state.json.games.map(game => game.folderName).sort();
  assert.deepEqual(names, ['GameA', 'GameB']);
  for (const game of state.json.games) {
    assert.equal(game.folderExists, true);
    assert.equal(game.entryExists, true);
    assert.ok(game.entry.endsWith('.exe'));
  }

  const folders = await call('/api/folders');
  assert.equal(folders.status, 200);
  assert.equal(folders.json.root, library);
  assert.deepEqual(folders.json.folders.map(folder => folder.name).sort(), ['GameA', 'GameB']);
  assert.ok(folders.json.folders.every(folder => folder.indexed));
});

test('duplicate add returns a conflict and overwrite keeps one entry', async () => {
  const before = await call('/api/state');
  const first = before.json.games.find(game => game.folderName === 'GameA');
  assert.ok(first);

  const conflict = await call('/api/games', { method: 'POST', body: { path: path.join(library, 'GameA') } });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.json.code, 'GAME_CONFLICT');
  assert.ok(conflict.json.details.conflicts.length >= 1);

  const overwrite = await call('/api/games', {
    method: 'POST',
    body: { path: path.join(library, 'GameA'), overwrite: true }
  });
  assert.equal(overwrite.status, 200, overwrite.text);
  const after = await call('/api/state');
  assert.equal(after.json.games.length, 2);
});

test('external free-add survives a root scan and collections enforce invariants', async () => {
  const added = await call('/api/games', { method: 'POST', body: { path: path.join(external, 'Extra') } });
  assert.equal(added.status, 200, added.text);
  let state = await call('/api/state');
  assert.equal(state.json.games.length, 3);
  const extra = state.json.games.find(game => game.folderName === 'Extra');
  assert.ok(extra);

  await scan();
  state = await call('/api/state');
  assert.equal(state.json.games.length, 3, 'external game must not be marked missing by a root scan');

  const created = await call('/api/collections', { method: 'POST', body: { name: '测试收藏' } });
  assert.equal(created.status, 200);
  const collectionId = created.json.collection.id;

  const addedGame = await call(`/api/collections/${encodeURIComponent(collectionId)}/games`, {
    method: 'POST',
    body: { gameId: extra.id }
  });
  assert.equal(addedGame.status, 200);
  assert.ok(addedGame.json.collection.gameIds.includes(extra.id));

  const renamed = await call(`/api/collections/${encodeURIComponent(collectionId)}`, {
    method: 'PATCH',
    body: { name: '改名收藏' }
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.json.collection.name, '改名收藏');

  const removedGame = await call(`/api/collections/${encodeURIComponent(collectionId)}/games/${encodeURIComponent(extra.id)}`, {
    method: 'DELETE'
  });
  assert.equal(removedGame.status, 200);
  assert.ok(!removedGame.json.collection.gameIds.includes(extra.id));

  const deleted = await call(`/api/collections/${encodeURIComponent(collectionId)}`, { method: 'DELETE' });
  assert.equal(deleted.status, 200);

  const defaultDelete = await call('/api/collections/default', { method: 'DELETE' });
  assert.equal(defaultDelete.status, 400);
  assert.equal(defaultDelete.json.code, 'SYSTEM_COLLECTION');
});

test('settings validates roots and only exposes a masked key', async () => {
  const invalid = await call('/api/settings', {
    method: 'POST',
    body: { root: path.join(tempRoot, 'missing-root') }
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.json.code, 'ROOT_NOT_FOUND');

  const saved = await call('/api/settings', {
    method: 'POST',
    body: { autoEnrich: false, coverSearchPrompt: 'fixture prompt', deepseek: { model: 'deepseek-chat' } }
  });
  assert.equal(saved.status, 200, saved.text);
  assert.equal(saved.json.settings.autoEnrich, false);
  assert.equal(saved.json.settings.coverSearchPrompt, 'fixture prompt');
  assert.equal(typeof saved.json.settings.deepseek.hasKey, 'boolean');
  assert.equal(saved.json.settings.deepseek.apiKey, undefined);
});

test('bad JSON, forbidden origin and invalid downloads are rejected', async () => {
  const badJson = await call('/api/collections', { method: 'POST', body: '{broken' });
  assert.equal(badJson.status, 400);
  assert.equal(badJson.json.code, 'BAD_JSON');

  const forbidden = await call('/api/collections', {
    method: 'POST',
    body: { name: 'evil' },
    headers: { Origin: 'http://evil.example' }
  });
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.json.code, 'FORBIDDEN_ORIGIN');

  const noLinks = await call('/api/downloads', { method: 'POST', body: {} });
  assert.equal(noLinks.status, 400);

  const badProtocol = await call('/api/downloads', {
    method: 'POST',
    body: { links: [{ url: 'http://example.com/a.zip' }], targetDir: path.join(tempRoot, 'downloads') }
  });
  assert.equal(badProtocol.status, 400);
  assert.equal(badProtocol.json.code, 'BAD_URL');

  const mixed = await call('/api/downloads', {
    method: 'POST',
    body: {
      links: [{ url: 'https://example.com/a.zip' }, { url: 'http://example.com/b.zip' }],
      targetDir: path.join(tempRoot, 'downloads')
    }
  });
  assert.equal(mixed.status, 400);
  assert.equal(mixed.json.code, 'BAD_URL');

  const downloads = await call('/api/downloads');
  assert.equal(downloads.status, 200);
  assert.equal(downloads.json.downloads.length, 0);

  const missingScan = await call('/api/scan/does-not-exist');
  assert.equal(missingScan.status, 404);

  const missingGameLaunch = await call('/api/games/does-not-exist/launch', { method: 'POST', body: {} });
  assert.equal(missingGameLaunch.status, 404);
});

test('root add/remove and state reads stay consistent', async () => {
  const extraRoot = path.join(tempRoot, 'library2');
  await makeFile(path.join(extraRoot, 'GameC', 'GameC.exe'), 'MZ fixture C');
  const added = await call('/api/roots', { method: 'POST', body: { path: extraRoot } });
  assert.equal(added.status, 200, added.text);
  assert.ok(added.json.roots.includes(extraRoot));

  const duplicate = await call('/api/roots', { method: 'POST', body: { path: extraRoot } });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.json.roots.filter(root => root === extraRoot).length, 1);

  await scan();
  const state = await call('/api/state');
  assert.equal(state.json.games.length, 4);
  assert.ok(state.json.games.some(game => game.folderName === 'GameC'));

  const removed = await call('/api/roots', { method: 'DELETE', body: { path: extraRoot } });
  assert.equal(removed.status, 200);
  assert.ok(!removed.json.roots.includes(extraRoot));

  const elapsed = Date.now();
  await call('/api/state');
  assert.ok(Date.now() - elapsed < 2000, 'state endpoint should remain responsive');
});
