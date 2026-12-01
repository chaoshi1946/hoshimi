'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createDeepSeekChat } = require('../../src/server/infrastructure/ai/deepseek-client');

function client(fetchImpl, config = {}) {
  return createDeepSeekChat({
    getConfig: () => ({
      key: 'sk-test',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-chat',
      ...config,
    }),
    friendlyError: (error) => error.message,
    fetchImpl,
  });
}

test('deepseekChat sends JSON mode and returns content', async () => {
  const requests = [];
  const chat = client(async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ choices: [{ message: { content: '{"name":"Game"}' } }] }),
    };
  });
  const content = await chat([{ role: 'user', content: 'hello' }], { maxTokens: 100 });
  assert.equal(content, '{"name":"Game"}');
  assert.equal(requests[0].url, 'https://api.deepseek.com/chat/completions');
  assert.equal(requests[0].body.response_format.type, 'json_object');
  assert.equal(requests[0].body.max_tokens, 100);
});

test('deepseekChat retries without JSON mode when unsupported', async () => {
  const requests = [];
  const chat = client(async (url, options) => {
    requests.push(JSON.parse(options.body));
    if (requests.length === 1) {
      return { ok: false, status: 400, text: async () => 'response_format not supported' };
    }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ choices: [{ message: { content: 'OK' } }] }),
    };
  });
  const content = await chat([{ role: 'user', content: 'hello' }]);
  assert.equal(content, 'OK');
  assert.equal(requests.length, 2);
  assert.equal(requests[1].response_format, undefined);
});

test('deepseekChat surfaces auth and empty responses', async () => {
  const auth = client(async () => ({
    ok: false,
    status: 401,
    text: async () => '{"error":{"message":"bad key"}}',
  }));
  await assert.rejects(
    auth([{ role: 'user', content: 'x' }]),
    (error) => error.code === 'AI_HTTP_401' && error.status === 401,
  );
  const empty = client(async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ choices: [] }),
  }));
  await assert.rejects(
    empty([{ role: 'user', content: 'x' }]),
    (error) => error.code === 'AI_EMPTY',
  );
});
