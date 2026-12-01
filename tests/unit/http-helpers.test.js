'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { readBody } = require('../../src/server/infrastructure/http/body');
const { sendJson } = require('../../src/server/infrastructure/http/response');
const { originAllowed } = require('../../src/server/infrastructure/http/origin');

test('readBody parses JSON, BOM, and empty bodies', async () => {
  assert.deepEqual(await readBody(Readable.from([Buffer.from('{"a":1}')])), { a: 1 });
  assert.deepEqual(await readBody(Readable.from([Buffer.from('\ufeff{"b":2}')])), { b: 2 });
  assert.deepEqual(await readBody(Readable.from([])), {});
});

test('readBody rejects malformed JSON and oversized bodies', async () => {
  await assert.rejects(
    readBody(Readable.from([Buffer.from('{bad')])),
    (error) => error.code === 'BAD_JSON',
  );
  await assert.rejects(
    readBody(Readable.from([Buffer.from('1234567890')]), 4),
    (error) => error.code === 'PAYLOAD_TOO_LARGE',
  );
});

test('originAllowed only accepts local origins', () => {
  assert.equal(originAllowed({ headers: {} }), true);
  assert.equal(originAllowed({ headers: { origin: 'http://127.0.0.1:47800' } }), true);
  assert.equal(originAllowed({ headers: { origin: 'http://localhost:5174' } }), true);
  assert.equal(originAllowed({ headers: { origin: 'https://evil.example' } }), false);
  assert.equal(originAllowed({ headers: { origin: 'http://192.168.1.2:47800' } }), false);
});

test('sendJson writes the legacy no-store JSON response', () => {
  const calls = [];
  const response = {
    writeHead: (status, headers) => calls.push({ status, headers }),
    end: (body) => calls.push({ body }),
  };
  sendJson(response, 200, { ok: true });
  assert.equal(calls[0].status, 200);
  assert.equal(calls[0].headers['Content-Type'], 'application/json; charset=utf-8');
  assert.equal(calls[0].headers['Cache-Control'], 'no-store');
  assert.equal(calls[1].body, '{"ok":true}');
});
