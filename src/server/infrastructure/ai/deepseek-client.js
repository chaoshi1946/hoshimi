'use strict';

const { AppError } = require('../../shared/errors');

function deepseekErrorMessage(status, body) {
  const text = String(body || '');
  if (status === 401 || status === 403) return 'API Key 无效或没有权限（401/403）';
  if (status === 402) return 'DeepSeek 账户余额不足（402）';
  if (status === 404) return 'API 地址或模型不存在（404），请检查 Base URL 与模型名';
  if (status === 429) return '请求过于频繁或额度受限（429）';
  if (status >= 500) return `DeepSeek 服务暂时不可用（${status}）`;
  try {
    const parsed = JSON.parse(text);
    const message = parsed?.error?.message || parsed?.message;
    if (message) return `DeepSeek 返回错误：${message}`;
  } catch {
    // Fall through to the generic message.
  }
  return `DeepSeek 请求失败（${status}）${text ? '：' + text.slice(0, 160) : ''}`;
}

function createDeepSeekChat({ getConfig, friendlyError, fetchImpl = globalThis.fetch }) {
  return async function deepseekChat(
    messages,
    { maxTokens = 1600, timeout = 90000, temperature = 0.35, signal } = {},
  ) {
    const { key, baseUrl, model } = getConfig();
    if (!key) throw new AppError('还没有配置 DeepSeek API Key', 400, 'NO_API_KEY');
    const base = String(baseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
    const endpoint = base.endsWith('/chat/completions') ? base : base + '/chat/completions';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const onAbort = () => controller.abort();
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    const doFetch = async (withJsonMode) => {
      const body = {
        model: model || 'deepseek-chat',
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
      };
      if (withJsonMode) body.response_format = { type: 'json_object' };
      return fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + key,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    };

    try {
      let response = await doFetch(true);
      let text = await response.text();
      if (response.status === 400 && /response_format/i.test(text)) {
        response = await doFetch(false);
        text = await response.text();
      }
      if (!response.ok) {
        throw new AppError(
          deepseekErrorMessage(response.status, text),
          response.status === 401 ? 401 : 502,
          'AI_HTTP_' + response.status,
        );
      }
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new AppError('DeepSeek 返回了无法解析的响应', 502, 'AI_BAD_JSON');
      }
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new AppError('DeepSeek 没有返回内容', 502, 'AI_EMPTY');
      return content;
    } catch (error) {
      if (error.name === 'AbortError') throw new AppError('DeepSeek 请求超时', 504, 'AI_TIMEOUT');
      if (error instanceof AppError) throw error;
      throw new AppError(friendlyError(error), 502, 'AI_NETWORK');
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  };
}

module.exports = { createDeepSeekChat, deepseekErrorMessage };
