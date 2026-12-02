'use strict';

const { cleanFolderName } = require('../../domain/game/identity');
const { decodeHtmlEntities } = require('../../infrastructure/images/image-search');

const COVER_TITLE_ART_HINT =
  /(封面|表紙|パッケージ|package|box ?art|cover|キービジュアル|key ?visual|メインビジュアル|main visual|公式サイト|official site|官方网站)/i;
const COVER_BAD_IMAGE =
  /(screenshot|スクリーンショット|截图|游戏画面|gameplay|実況|プレイ動画|\bCG\b|原画|插画|イラスト|壁紙|wallpaper|攻略|walkthrough|auction|yahoo|中古|二手|下载|torrent)/i;
const COVER_CONTENT_HOSTS = [
  'moegirl.org.cn',
  'zh.moegirl.org.cn',
  'mzh.moegirl.org.cn',
  'moyu.moe',
  'xiaoheihe.cn',
  'www.xiaoheihe.cn',
  'bangumi.tv',
  'bgm.tv',
  'wikipedia.org',
  'wikimedia.org',
  'steamgriddb.com',
  'gog.com',
  'itch.io',
  'nintendo.com',
  'playstation.com',
  'xbox.com',
  'thegamesdb.net',
  'launchbox-app.com',
  'gamesdb.launchbox-app.com',
  'backloggd.com',
  'myanimelist.net',
  'anilist.co',
  '4gamer.net',
  'famitsu.com',
  'cngal.org',
  'ymgal.games',
  '2dfan.com',
  'kungal.com',
  'taptap.cn',
  'indienova.com',
];

function coverHostOf(url) {
  try {
    return new URL(String(url || '')).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function isTrustedCoverHost(url, sources) {
  const host = coverHostOf(url);
  if (!host) return false;
  return sources.some((domain) => host === domain || host.endsWith('.' + domain));
}

function isCoverContentHost(url) {
  const host = coverHostOf(url);
  return (
    !!host && COVER_CONTENT_HOSTS.some((domain) => host === domain || host.endsWith('.' + domain))
  );
}

function isTrustedTitleArtResult(result, sources) {
  const text = String(result.title || '') + ' ' + String(result.referer || '');
  if (COVER_BAD_IMAGE.test(text)) return false;
  if (
    COVER_TITLE_ART_HINT.test(text) &&
    (isTrustedCoverHost(result.referer, sources) ||
      isTrustedCoverHost(result.url, sources) ||
      /(公式サイト|official site|官方网站)/i.test(text))
  ) {
    return true;
  }
  return isCoverContentHost(result.referer) || isCoverContentHost(result.url);
}

function isHighResTitleArt(image) {
  if (!image) return false;
  const portrait = image.h >= image.w * 1.05;
  if (portrait) return image.w >= 600 && image.h >= 800;
  return image.w >= 900 && image.h >= 500;
}

function extractSteamAppIds(results) {
  const ids = new Set();
  for (const result of results || []) {
    const hay = [result.url, result.referer, result.purl].filter(Boolean).join(' ');
    for (const match of hay.matchAll(/(?:steam\/apps|store\.steampowered\.com\/app)\/(\d+)/gi)) {
      ids.add(match[1]);
    }
  }
  return [...ids].slice(0, 2);
}

function extractPageImageUrls(html, pageUrl) {
  const urls = [];
  const add = (value) => {
    let url = decodeHtmlEntities(String(value || '').trim());
    if (!url) return;
    if (url.startsWith('//')) url = 'https:' + url;
    try {
      const absolute = new URL(url, pageUrl).href;
      if (/^https?:/i.test(absolute) && !/\.svg(\?|$)/i.test(absolute)) urls.push(absolute);
    } catch {
      // Skip a malformed image URL.
    }
  };
  for (const match of String(html || '').matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    const key = (tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
    const content = (tag.match(/content\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
    if (
      /^(og:image|og:image:secure_url|og:image:url|twitter:image|twitter:image:src|image)$/i.test(key) &&
      content
    ) {
      add(content);
    }
  }
  for (const match of String(html || '').matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    if (!/rel\s*=\s*["'](?:image_src|apple-touch-icon)["']/i.test(tag)) continue;
    const href = (tag.match(/href\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
    if (href) add(href);
  }
  return [...new Set(urls)];
}

function isPageCoverImage(image) {
  if (!image || image.w < 500 || image.h < 400) return false;
  const portrait = image.h >= image.w * 1.05;
  if (portrait) return image.w >= 500 && image.h >= 600;
  return image.w >= 800 && image.h >= 450;
}

function deterministicCoverPages(game, pages, { sources, normalizeText }) {
  const keys = imageRelevanceKeys(game, null, normalizeText);
  const scored = pages
    .map((page, index) => {
      const host = coverHostOf(page.url);
      const text = normalizeText([page.title, page.snippet, page.url].filter(Boolean).join(' '));
      let score = 0;
      if (host === 'vndb.org') score += 50;
      if (host.endsWith('steampowered.com')) score += 45;
      if (isCoverContentHost(page.url)) score += 30;
      if (/(公式サイト|official|官网|official site)/i.test(page.title || '')) score += 28;
      if (isTrustedCoverHost(page.url, sources)) score += 16;
      if (keys.some((key) => text.includes(key))) score += 20;
      score -= index;
      return { page, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, 5).map((item) => item.page);
}

function buildCoverQueries(game, evidence, { cover = false, normalizeText } = {}) {
  const titles = [];
  const add = (value) => {
    const text = String(value || '').trim();
    if (text.length < 2 || text.length > 80) return;
    if (!titles.some((title) => normalizeText(title) === normalizeText(text))) titles.push(text);
  };
  add(game.name);
  add(game.originalTitle);
  add(cleanFolderName(game.folderName));
  for (const item of (evidence?.vndb || []).slice(0, 2)) {
    add(item.chineseTitle);
    add(item.alttitle);
    add(item.title);
  }
  const companies = Array.isArray(game.companies) ? game.companies.filter(Boolean) : [];
  const company = companies[0] || '';
  const year = game.releaseYear ? String(game.releaseYear) : '';
  const extra = [company, year].filter(Boolean).join(' ');
  const queries = [];
  for (const title of titles.slice(0, 4)) {
    const quoted = `"${title}"`;
    const cjk = /[\u3040-\u30ff\u4e00-\u9fff]/.test(title);
    if (cover) {
      if (cjk) {
        queries.push(`${quoted} 游戏 封面`);
        queries.push(`${quoted} 包装 封面 ${extra}`.trim());
        queries.push(`${quoted} 公式サイト パッケージ`);
      } else {
        queries.push(`${quoted} game cover art`);
        queries.push(`${quoted} box art ${extra}`.trim());
        queries.push(`${quoted} official website key visual`);
      }
    } else if (cjk) {
      queries.push(`${quoted} 游戏 壁纸 高清`);
      queries.push(`${quoted} key visual`);
    } else {
      queries.push(`${quoted} key visual wallpaper`);
      queries.push(`${quoted} 壁纸 高清`);
    }
    if (queries.length >= 6) break;
  }
  return [...new Set(queries)].slice(0, 6);
}

function imageRelevanceKeys(game, evidence, normalizeText) {
  const keys = new Set();
  const addText = (text) => {
    const norm = normalizeText(text);
    if (norm.length < 3) return;
    keys.add(norm);
    if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(norm) && norm.length >= 4) {
      keys.add(norm.slice(0, 4));
      keys.add(norm.slice(-4));
    }
    const base = norm.split(/[～~:：]/)[0].trim();
    if (base.length >= 3) keys.add(base);
    const words = norm.split(' ').filter((word) => word.length >= 6);
    if (words.length >= 2) keys.add(words.slice(0, 2).join(' '));
    for (const word of words.slice(0, 2)) {
      if (/^[a-z]+$/i.test(word)) keys.add(word);
    }
  };
  addText(game.name);
  addText(game.originalTitle);
  addText(cleanFolderName(game.folderName));
  const top = evidence?.vndb?.[0];
  if (top) {
    const topText = normalizeText(
      [top.title, top.alttitle, top.chineseTitle].filter(Boolean).join(' '),
    );
    if (!keys.size || [...keys].some((key) => topText.includes(key))) {
      addText(top.chineseTitle);
      addText(top.alttitle);
      addText(top.title);
    }
  }
  return [...keys];
}

function isRelevantImage(result, keys, normalizeText) {
  const hay = normalizeText([result.title, result.url, result.referer].filter(Boolean).join(' '));
  return keys.length === 0 || keys.some((key) => hay.includes(key));
}

module.exports = {
  COVER_TITLE_ART_HINT,
  COVER_BAD_IMAGE,
  COVER_CONTENT_HOSTS,
  coverHostOf,
  isTrustedCoverHost,
  isCoverContentHost,
  isTrustedTitleArtResult,
  isHighResTitleArt,
  extractSteamAppIds,
  extractPageImageUrls,
  isPageCoverImage,
  deterministicCoverPages,
  buildCoverQueries,
  imageRelevanceKeys,
  isRelevantImage,
};
