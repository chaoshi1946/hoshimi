'use strict';

const path = require('node:path');
const { AppError } = require('../../shared/errors');
const { isDirectory } = require('../../shared/path-utils');
const { readBody } = require('../../infrastructure/http/body');
const { sendJson } = require('../../infrastructure/http/response');
const {
  DEFAULT_COVER_PROMPT,
  DEFAULT_COVER_SOURCES,
  normalizeCoverSources,
  normalizeRecentPlayFilter,
} = require('../../domain/settings/defaults');

async function handleSettingsRoutes({
  req,
  res,
  method,
  pathname,
  settings,
  saveSettings,
  presentSettings,
  normalizeBase,
}) {
  if (method === 'GET' && pathname === '/api/settings') {
    sendJson(res, 200, presentSettings());
    return true;
  }

  if (method === 'POST' && pathname === '/api/settings') {
    const body = await readBody(req);
    if (body.root !== undefined) {
      const root = String(body.root || '').trim();
      if (!isDirectory(root)) throw new AppError('目录不存在：' + root, 400, 'ROOT_NOT_FOUND');
      settings.root = root;
      if (!Array.isArray(settings.monitorRoots)) settings.monitorRoots = [];
      if (!settings.monitorRoots.some((item) => path.resolve(item) === path.resolve(root))) {
        settings.monitorRoots.unshift(root);
      }
    }
    if (body.deepseek && typeof body.deepseek === 'object') {
      const deepseek = body.deepseek;
      if (deepseek.apiKey !== undefined && deepseek.apiKey !== null) {
        const key = String(deepseek.apiKey).trim();
        if (key && /^[•*]+$/.test(key)) {
          // Masked placeholder: keep the stored key.
        } else if (key === '') {
          if (body.clearKey) settings.deepseek.apiKey = '';
        } else {
          settings.deepseek.apiKey = key;
        }
      }
      if (deepseek.baseUrl !== undefined) {
        settings.deepseek.baseUrl = normalizeBase(deepseek.baseUrl);
      }
      if (deepseek.model !== undefined) {
        settings.deepseek.model = String(deepseek.model || '').trim() || 'deepseek-chat';
      }
    }
    if (body.autoEnrich !== undefined) settings.autoEnrich = !!body.autoEnrich;
    if (body.devMode !== undefined) settings.devMode = body.devMode === true;
    if (body.recentPlayFilter !== undefined) {
      settings.recentPlayFilter = normalizeRecentPlayFilter(body.recentPlayFilter);
    }
    if (body.coverSearchPrompt !== undefined) {
      settings.coverSearchPrompt =
        String(body.coverSearchPrompt || '').trim().slice(0, 500) || DEFAULT_COVER_PROMPT;
    }
    if (body.coverSources !== undefined) {
      const sources = normalizeCoverSources(body.coverSources);
      settings.coverSources = sources.length ? sources : [...DEFAULT_COVER_SOURCES];
    }
    if (body.tavilyKey !== undefined && body.tavilyKey !== null) {
      const key = String(body.tavilyKey).trim();
      if (key && !/^[•*]+$/.test(key)) settings.tavilyApiKey = key;
      if (key === '' && body.clearTavily) settings.tavilyApiKey = '';
    }
    if (body.detailMode !== undefined) {
      settings.detailMode = body.detailMode === 'full' ? 'full' : 'drawer';
    }
    if (body.pageStyle !== undefined) {
      settings.pageStyle = ['editorial', 'store', 'official', 'archive'].includes(body.pageStyle)
        ? body.pageStyle
        : 'editorial';
    }
    saveSettings();
    sendJson(res, 200, { ok: true, settings: presentSettings() });
    return true;
  }

  return false;
}

module.exports = { handleSettingsRoutes };
