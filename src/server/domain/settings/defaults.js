'use strict';

const os = require('node:os');
const path = require('node:path');

const DEFAULT_ROOTS = [
  'D:\\Game\\galgame\\galgame',
  'D:\\Game\\galgame',
  'D:\\Game',
  'C:\\Games',
];

const DEFAULT_COVER_PROMPT = '只选择可靠 galgame 资料页或官网：VNDB、Steam、官方站点、萌娘百科、TouchGAL、Moyu、小黑盒、Bangumi、DLsite、Getchu。必须和游戏标题 / 原名 / 开发商匹配；只选标题图 / 包装图 / key visual 页面；拒绝截图、CG、壁纸、二手中古、拍卖、攻略和下载页。';

const RECENT_PLAY_FILTERS = ['3d', '7d', '30d', '365d'];
const DEFAULT_RECENT_PLAY_FILTER = '30d';

function normalizeRecentPlayFilter(value) {
  return RECENT_PLAY_FILTERS.includes(value) ? value : DEFAULT_RECENT_PLAY_FILTER;
}

const DEFAULT_COVER_SOURCES = [
  'vndb.org', 'steamstatic.com', 'steampowered.com', 'steamcontent.com',
  'getchu.com', 'amazon.co.jp', 'media-amazon.com', 'dengekionline.com',
  'famitsu.com', 'gamewith.jp', '4gamer.net', 'gamer.ne.jp',
  'nintendo.com', 'nintendo.co.jp', 'nintendo-europe.com', 'playstation.com',
  'sega.jp', 'sega.com', 'capcom.co.jp', 'capcom.com', 'konami.com',
  'bandainamcoent.co.jp', 'bandainamcoent.com', 'marvelous.com', 'marvelous.jp',
  'prototype.co.jp', 'palettesoft.co.jp', 'key.visualarts.gr.jp', 'type-moon.com',
  'dlsite.com', 'dmm.com', 'sofmap.com', 'suruga-ya.jp', 'yodobashi.com',
  'bs-g.co.jp', 'moegirl.org.cn', 'zh.moegirl.org.cn', 'mzh.moegirl.org.cn',
  'touchgal.ink', 'moyu.moe', 'xiaoheihe.cn', 'www.xiaoheihe.cn',
  'bangumi.tv', 'bgm.tv', '9-nine-project.com',
];

function createDefaultSettings(defaultRoot) {
  return {
    version: 1,
    root: defaultRoot,
    deepseek: {
      apiKey: '',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-chat',
    },
    autoEnrich: true,
    detailMode: 'drawer',
    pageStyle: 'editorial',
    recentPlayFilter: DEFAULT_RECENT_PLAY_FILTER,
    coverSearchPrompt: DEFAULT_COVER_PROMPT,
    coverSources: [...DEFAULT_COVER_SOURCES],
    tavilyApiKey: '',
    lastScanAt: null,
    monitorRoots: [],
    downloadDir: path.join(os.homedir(), 'Downloads', 'Hoshimi'),
    downloadAutoExtract: true,
    downloadAutoAdd: true,
  };
}

function normalizeCoverSources(value) {
  const raw = Array.isArray(value) ? value : String(value || '').split(/[\n,]+/);
  const seen = new Set();
  const output = [];
  for (const item of raw) {
    let host = String(item || '').trim().toLowerCase();
    if (!host) continue;
    host = host.replace(/^https?:\/\//, '').split('/')[0].split(':')[0].replace(/^www\./, '');
    host = host.replace(/[^a-z0-9.\-]/g, '');
    if (!host || !host.includes('.') || seen.has(host)) continue;
    seen.add(host);
    output.push(host);
    if (output.length >= 80) break;
  }
  return output;
}

module.exports = {
  DEFAULT_ROOTS,
  DEFAULT_COVER_PROMPT,
  DEFAULT_COVER_SOURCES,
  RECENT_PLAY_FILTERS,
  DEFAULT_RECENT_PLAY_FILTER,
  createDefaultSettings,
  normalizeCoverSources,
  normalizeRecentPlayFilter,
};
