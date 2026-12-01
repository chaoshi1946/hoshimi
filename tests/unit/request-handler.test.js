'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequestHandler } = require('../../src/server/http/request-handler');
const { AppError } = require('../../src/server/shared/errors');

function response() {
  const state = { status: null, body: '', headersSent: false, ended: false };
  return {
    state,
    writeHead: (status) => { state.status = status; },
    end: (body) => { state.body = body || ''; state.ended = true; },
    get headersSent() { return state.headersSent; },
  };
}

function handler(overrides = {}) {
  return createRequestHandler({
    publicDir: overrides.publicDir || 'C:\\public',
    handleApi: overrides.handleApi || (async (req, res) => {
      res.writeHead(200);
      res.end('{}');
    }),
    originAllowed: overrides.originAllowed || (() => true),
    appendLog: overrides.appendLog || (() => {}),
  });
}

test('API requests are delegated to the router', async () => {
  const calls = [];
  const req = { url: '/api/state?x=1', method: 'GET', headers: {} };
  const res = response();
  await handler({
    handleApi: async (request, response, pathname, query) => {
      calls.push({ pathname, query: query.get('x') });
      response.writeHead(200);
      response.end('{"ok":true}');
    },
  })(req, res);
  assert.deepEqual(calls, [{ pathname: '/api/state', query: '1' }]);
  assert.equal(res.state.status, 200);
  assert.equal(res.state.body, '{"ok":true}');
});

test('API errors are converted to JSON responses', async () => {
  const logs = [];
  const req = { url: '/api/bad', method: 'GET', headers: {} };
  const res = response();
  await handler({
    handleApi: async () => { throw new AppError('bad', 400, 'BAD'); },
    appendLog: (line) => logs.push(line),
  })(req, res);
  assert.equal(res.state.status, 400);
  assert.match(res.state.body, /"code":"BAD"/);
  assert.equal(logs.length, 0);
});

test('non-GET API requests require an allowed origin', async () => {
  const req = { url: '/api/state', method: 'POST', headers: { origin: 'https://evil' } };
  const res = response();
  await handler({ originAllowed: () => false })(req, res);
  assert.equal(res.state.status, 403);
  assert.match(res.state.body, /FORBIDDEN_ORIGIN/);
});

test('static traversal is blocked and missing files return 404', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-public-'));
  const req = { url: '/..%2fsecret.txt', method: 'GET', headers: {} };
  const res = response();
  await handler({ publicDir: folder })(req, res);
  assert.equal(res.state.status, 403);
  const missing = response();
  await handler({ publicDir: folder })({ url: '/missing.txt', method: 'GET', headers: {} }, missing);
  assert.equal(missing.state.status, 404);
  fs.rmSync(folder, { recursive: true, force: true });
});
