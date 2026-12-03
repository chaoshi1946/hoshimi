'use strict';

const os = require('node:os');
const path = require('node:path');

const DEFAULT_ROOTS = [
  'D:\\Game\\galgame\\galgame',
  'D:\\Game\\galgame',
  'D:\\Game',
  'C:\\Games',
];

const DEFAULT_COVER_PROMPT = '优先选择能直接提供游戏标题图 / 包装图 / key visual 的可靠页面：官方站点与官方商店（Steam、GOG、itch.io、PlayStation、Xbox、Nintendo、DLsite、Getchu）、Wikipedia / Wikimedia、SteamGridDB、TheGamesDB、LaunchBox、Backloggd、Bangumi、萌娘百科、VNDB、Moyu、小黑盒、2dfan、Cngal、Ymgal、4Gamer、Famitsu。适用于 galgame / 视觉小说，也适用于 PC、主机、独立、同人、手游等普通游戏。必须核对标题 / 原名 / 英文名 / 日文名 / 会社 / 发行年 / 平台；有明确版本标识时选当前版本；不要选截图、CG、插画、壁纸、攻略、下载、二手、拍卖、mod 和视频封面；优先能直接抓到 og:image 的页面。';

const RECENT_PLAY_FILTERS = ['3d', '7d', '30d', '365d'];
const DEFAULT_RECENT_PLAY_FILTER = '30d';

function normalizeRecentPlayFilter(value) {
  return RECENT_PLAY_FILTERS.includes(value) ? value : DEFAULT_RECENT_PLAY_FILTER;
}

const DEFAULT_COVER_SOURCES = [
  'vndb.org',
  'steamstatic.com',
  'steampowered.com',
  'steamgriddb.com',
  'gog.com',
  'itch.io',
  'nintendo.com',
  'playstation.com',
  'xbox.com',
  'getchu.com',
  'dlsite.com',
  'dmm.com',
  'moegirl.org.cn',
  'bangumi.tv',
  'bgm.tv',
  'moyu.moe',
  'xiaoheihe.cn',
  'cngal.org',
  'ymgal.games',
  '2dfan.com',
  'kungal.com',
  '4gamer.net',
  'famitsu.com',
  'wikipedia.org',
  'wikimedia.org',
  'myanimelist.net',
  'anilist.co',
  'thegamesdb.net',
  'launchbox-app.com',
  'gamesdb.launchbox-app.com',
  'backloggd.com',
  'taptap.cn',
  'indienova.com',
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
    rootsOnboarded: false,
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
