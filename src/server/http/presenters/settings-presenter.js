'use strict';

const {
  DEFAULT_COVER_PROMPT,
  DEFAULT_SETTINGS,
  normalizeCoverSources,
  normalizeRecentPlayFilter,
} = require('../../domain/settings/defaults');

function presentSettings(
  settings,
  {
    apiKey = '',
    tavilyKey = '',
    monitoredRoots = [],
    rootExists = false,
    deepseekFromEnv = false,
    tavilyFromEnv = false,
  } = {},
) {
  return {
    root: settings.root,
    rootExists,
    monitorRoots: monitoredRoots,
    rootsOnboarded: !!settings.rootsOnboarded,
    downloadDir: settings.downloadDir,
    downloadAutoExtract: settings.downloadAutoExtract !== false,
    downloadAutoAdd: settings.downloadAutoAdd !== false,
    autoEnrich: !!settings.autoEnrich,
    recentPlayFilter: normalizeRecentPlayFilter(settings.recentPlayFilter),
    detailMode: settings.detailMode === 'full' ? 'full' : 'drawer',
    pageStyle: ['editorial', 'store', 'official', 'archive'].includes(settings.pageStyle)
      ? settings.pageStyle
      : 'editorial',
    coverSearchPrompt: settings.coverSearchPrompt || DEFAULT_COVER_PROMPT,
    coverSources: normalizeCoverSources(settings.coverSources),
    tavily: {
      hasKey: !!tavilyKey,
      fromEnv: tavilyFromEnv,
    },
    lastScanAt: settings.lastScanAt || null,
    deepseek: {
      hasKey: !!apiKey,
      keyHint: apiKey
        ? apiKey.startsWith('sk-')
          ? apiKey.slice(0, 5) + '••••' + apiKey.slice(-4)
          : '已配置'
        : '',
      baseUrl: settings.deepseek.baseUrl || DEFAULT_SETTINGS.deepseek.baseUrl,
      model: settings.deepseek.model || DEFAULT_SETTINGS.deepseek.model,
      fromEnv: deepseekFromEnv,
    },
  };
}

module.exports = { presentSettings };
