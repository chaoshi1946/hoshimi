'use strict';

const { AppError } = require('../../shared/errors');
const { isFile } = require('../../shared/path-utils');
const { coverHashBuffer, coverHashFile } = require('../../domain/cover/image');

function createCoverSearchService({
  settings,
  effectiveApiKey,
  effectiveTavilyKey,
  DEFAULT_COVER_PROMPT,
  appendLog,
  normalizeSearchText,
  decodeHtmlEntities,
  stripHtml,
  downloadImage,
  tavilySearch,
  deepseekChat,
  parseAiJson,
  buildCoverQueries,
  imageRelevanceKeys,
  isRelevantImage,
  deterministicCoverPages,
  isTrustedCoverHost,
  isTrustedTitleArtResult,
  extractSteamAppIds,
  extractPageImageUrls,
  isPageCoverImage,
  coverHostOf,
  isHighResTitleArt,
  isCoverContentHost,
  COVER_BAD_IMAGE,
  COVER_CONTENT_HOSTS,
}) {
async function fetchOnlineCover(game, evidence, { force = false } = {}) {
  if (!force && game.coverPath && isFile(game.coverPath)) return null;

  if (effectiveTavilyKey()) {
    const candidates = await collectTavilyCoverCandidates(game, evidence, { limit: 1 });
    if (candidates.length) {
      return { image: candidates[0].image, credit: candidates[0].credit || 'Tavily 封面' };
    }
  }

  const top = evidence?.vndb?.[0];
  const gameKeys = imageRelevanceKeys(game, null);
  if (top?.image?.url && Number(top.matchScore) >= 8) {
    const vndbHay = normalizeSearchText([top.title, top.alttitle, top.chineseTitle].filter(Boolean).join(' '));
    if (!gameKeys.length || gameKeys.some(key => vndbHay.includes(key))) {
      const image = await downloadImage(top.image.url, 'https://vndb.org/');
      if (image && image.w >= 500 && image.h >= 650) return { image, credit: 'VNDB' };
    }
  }
  return null;
}
async function fetchPageCover(page, deadline) {
  const left = deadline - Date.now();
  if (left < 800) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(3500, left));
  try {
    const res = await fetch(page.url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept-Language': 'zh-CN,zh;q=0.9,ja;q=0.7,en;q=0.5'
      },
      redirect: 'follow',
      signal: controller.signal
    });
    if (!res.ok) return null;
    const type = String(res.headers.get('content-type') || '').toLowerCase();
    if (!type.includes('html')) return null;
    const html = await res.text();
    const pageTitle = decodeHtmlEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim();
    if (COVER_BAD_IMAGE.test(pageTitle) && !/(公式|official|cover|封面|パッケージ|key visual)/i.test(pageTitle)) return null;
    for (const imageUrl of extractPageImageUrls(html, page.url).slice(0, 4)) {
      const remaining = deadline - Date.now();
      if (remaining < 700) break;
      const imageReferer = /(^|\.)vndb\.org$/i.test(coverHostOf(page.url)) ? 'https://vndb.org/' : page.url;
      const image = await downloadImage(imageUrl, imageReferer, Math.min(3000, remaining));
      if (image && isPageCoverImage(image)) return { image, pageTitle, imageUrl };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function chooseCoverPages(game, evidence, pages, deadline) {
  const fallback = deterministicCoverPages(game, pages);
  if (!effectiveApiKey() || !pages.length || deadline - Date.now() < 2200) return fallback;
  try {
    const context = {
      game: {
        name: game.name,
        originalTitle: game.originalTitle,
        folderName: game.folderName,
        evidenceTitles: (evidence.vndb || []).slice(0, 2).map(v => [v.title, v.alttitle, v.chineseTitle].filter(Boolean).join(' / '))
      },
      pages: pages.slice(0, 20).map(page => ({
        url: page.url,
        host: coverHostOf(page.url),
        title: page.title,
        snippet: (page.snippet || '').slice(0, 180)
      }))
    };
    const content = await deepseekChat([
      {
        role: 'system',
        content: '你是 galgame 封面检索规划器。只允许从用户给出的候选页面中选择，不允许编造 URL。只选择最可能是该游戏标题图 / 包装图 / key visual 的可靠页面；拒绝截图、CG、壁纸、二手中古、拍卖、攻略、下载页。最多选 5 个。只输出 JSON：{"pages":["https://..."]}。\n用户额外要求：' + (settings.coverSearchPrompt || DEFAULT_COVER_PROMPT)
      },
      { role: 'user', content: JSON.stringify(context) }
    ], { maxTokens: 600, timeout: Math.min(3000, deadline - Date.now()), temperature: 0.1 });
    const parsed = parseAiJson(content);
    const raw = Array.isArray(parsed?.pages) ? parsed.pages : (Array.isArray(parsed) ? parsed : []);
    const normalized = raw.map(item => {
      if (typeof item === 'string') return item;
      if (item && typeof item.url === 'string') return item.url;
      return '';
    }).filter(Boolean);
    const byUrl = new Map(pages.map(page => [page.url.replace(/\/$/, ''), page]));
    const picked = [];
    for (const url of normalized) {
      const page = byUrl.get(String(url).replace(/\/$/, ''));
      if (page && !picked.includes(page)) picked.push(page);
      if (picked.length >= 5) break;
    }
    return picked.length ? picked : fallback;
  } catch {
    return fallback;
  }
}

async function discoverMoegirl(game, deadline) {
  const searchUrl = 'https://zh.moegirl.org.cn/index.php?title=Special:%E6%90%9C%E7%B4%A2&search=' + encodeURIComponent(game.name);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(3500, deadline - Date.now()));
  try {
    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept-Language': 'zh-CN,zh;q=0.9'
      },
      redirect: 'follow',
      signal: controller.signal
    });
    if (!res.ok) return null;
    let html = await res.text();
    let articleUrl = res.url;
    if (/Special:%E6%90%9C%E7%B4%A2|Special:Search|search=/i.test(articleUrl) && !/\/wiki\//.test(articleUrl)) {
      const links = [...html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
        .map(m => ({
          href: new URL(decodeHtmlEntities(m[1]), 'https://zh.moegirl.org.cn/').href,
          text: decodeHtmlEntities(stripHtml(m[2])).trim()
        }))
        .filter(item => /zh\.moegirl\.org\.cn\/[^/?#]+/i.test(item.href) && item.text);
      const keys = imageRelevanceKeys(game, null);
      const best = links.find(item => keys.some(key => normalizeSearchText(item.text).includes(key))) || links[0];
      if (!best) return null;
      articleUrl = best.href;
      const articleRes = await fetch(articleUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          'Accept-Language': 'zh-CN,zh;q=0.9'
        },
        redirect: 'follow',
        signal: controller.signal
      });
      if (!articleRes.ok) return null;
      html = await articleRes.text();
    }
    const title = decodeHtmlEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim();
    const keys = imageRelevanceKeys(game, null);
    const pageText = normalizeSearchText(title + ' ' + articleUrl);
    const bodyText = normalizeSearchText(stripHtml(html).slice(0, 30000));
    if (keys.length && !keys.some(key => pageText.includes(key) || bodyText.includes(key))) return null;
    const links = [];
    const seen = new Set();
    for (const match of html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      let href = decodeHtmlEntities(match[1]);
      const text = decodeHtmlEntities(stripHtml(match[2])).replace(/\s+/g, ' ').trim();
      if (!/^https?:\/\//i.test(href) || /moegirl\.org\.cn|wikipedia|wikidata|twitter|x\.com|youtube|bilibili|weibo|discord/i.test(href)) continue;
      if (seen.has(href)) continue;
      seen.add(href);
      if (/steam|dlsite|getchu|官网|公式|official/i.test(text + ' ' + href) || isTrustedCoverHost(href)) {
        links.push({ url: href, title: text || href });
      }
      if (links.length >= 6) break;
    }
    const images = [];
    for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
      const tag = match[0];
      const src = (tag.match(/(?:data-src|src)\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
      if (!/storage\.moegirl\.org\.cn|img\.moegirl\.org\.cn/i.test(src)) continue;
      let imageUrl = decodeHtmlEntities(src).split('!/fw/')[0];
      if (imageUrl.startsWith('//')) imageUrl = 'https:' + imageUrl;
      if (!/^https?:\/\//i.test(imageUrl) || seen.has('img:' + imageUrl)) continue;
      seen.add('img:' + imageUrl);
      images.push(imageUrl);
      if (images.length >= 4) break;
    }
    return { articleUrl, title, links, images };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function collectTavilyCoverCandidates(game, evidence, { limit = 5 } = {}) {
  const key = effectiveTavilyKey();
  if (!key) throw new AppError('请先在设置 → 封面搜索填写 AI 网络搜索 Key', 400, 'NO_TAVILY_KEY');
  const existingHashes = new Set((game.coverOptions || []).map(option => option.hash).filter(Boolean));
  if (game.coverPath) {
    const currentHash = coverHashFile(game.coverPath);
    if (currentHash) existingHashes.add(currentHash);
  }
  const candidates = [];
  candidates.timedOut = false;
  candidates.duplicateCount = 0;
  const deadline = Date.now() + 20000;
  const seenHashes = new Set();
  const addCandidate = (image, credit, sourceUrl) => {
    if (candidates.length >= limit || !image) return false;
    const hash = image.hash || coverHashBuffer(image.buffer);
    if (existingHashes.has(hash) || seenHashes.has(hash)) {
      candidates.duplicateCount += 1;
      return false;
    }
    seenHashes.add(hash);
    candidates.push({ image: { ...image, hash }, hash, credit, sourceUrl: sourceUrl || '' });
    return true;
  };

  const pages = [];
  const pageUrls = new Set();
  const addPage = (url, title, snippet) => {
    const clean = String(url || '').trim();
    if (!/^https?:\/\//i.test(clean) || pageUrls.has(clean)) return false;
    if (!isTrustedCoverHost(clean) && !isCoverContentHost(clean)
      && !/(公式サイト|official site|official website|官方网站|官网)/i.test(String(title || '') + ' ' + String(snippet || ''))) return false;
    pageUrls.add(clean);
    pages.push({ url: clean, title: String(title || ''), snippet: String(snippet || ''), host: coverHostOf(clean) });
    return true;
  };

  const title = game.name || game.originalTitle || game.folderName;
  const company = Array.isArray(game.companies) && game.companies[0] ? String(game.companies[0]) : '';
  const aiSources = [
    ...(Array.isArray(game.aiSources) ? game.aiSources : []),
    ...(Array.isArray(game.ai?.sources) ? game.ai.sources : []),
  ].map(String);
  const vndbId = aiSources.map(source => (source.match(/VNDB\s+v?(\d+)/i) || [])[1]).find(Boolean);
  if (vndbId) {
    const vndbPage = { url: 'https://vndb.org/v' + vndbId, title: game.originalTitle || title, snippet: 'VNDB 官方条目', host: 'vndb.org' };
    addPage(vndbPage.url, vndbPage.title, vndbPage.snippet);
    if (candidates.length < limit) {
      const vndbCover = await fetchPageCover(vndbPage, deadline);
      if (vndbCover) addCandidate(vndbCover.image, 'VNDB', vndbPage.url);
    }
  }
  const baseQueries = buildCoverQueries(game, evidence, { cover: true });
  const queries = [
    ...baseQueries.slice(0, 4),
    `"${title}" ${company} game cover art`.trim()
  ].filter(Boolean);
  const tavilyImageUrls = new Set();
  for (const query of [...new Set(queries)].slice(0, 5)) {
    if (deadline - Date.now() < 2500) break;
    const results = await tavilySearch(query, { maxResults: 8, timeoutMs: Math.min(4000, deadline - Date.now()) });
    for (const result of results) addPage(result.url, result.title, result.content);
    for (const imageUrl of (results.images || [])) tavilyImageUrls.add(imageUrl);
  }

  const selected = pages.length ? await chooseCoverPages(game, evidence, pages, deadline) : [];
  if (selected.length) {
    appendLog(`[cover-tavily] ${game.folderName} 选中页面：${selected.map(page => page.url).join(' | ').slice(0, 700)}`);
  }
  const steamIds = new Set();
  for (const page of selected) {
    for (const appId of extractSteamAppIds([{ url: page.url }])) steamIds.add(appId);
  }
  for (const appId of steamIds) {
    for (const asset of ['library_hero_2x.jpg', 'library_600x900_2x.jpg']) {
      if (candidates.length >= limit) break;
      const url = 'https://cdn.akamai.steamstatic.com/steam/apps/' + appId + '/' + asset;
      const image = await downloadImage(url, 'https://store.steampowered.com/', Math.min(3000, deadline - Date.now()));
      if (image) addCandidate(image, 'Steam 官方', url);
    }
  }

  if (candidates.length < limit) {
    const blockedImageHost = /(pinterest|pinimg|tiktok|youtube|ytimg|bilibili|weibo|facebook|instagram|twitter|twimg|reddit|discord|telegram)/i;
    const imageUrls = [...tavilyImageUrls]
      .filter(url => /^https?:\/\//i.test(url) && !COVER_BAD_IMAGE.test(url) && !blockedImageHost.test(url))
      .slice(0, 20);
    const imageResults = await Promise.all(imageUrls.map(async imageUrl => {
      if (deadline - Date.now() < 700) return null;
      const image = await downloadImage(imageUrl, 'https://www.tavily.com/', Math.min(3000, deadline - Date.now()));
      if (!image) return null;
      const portrait = image.h >= image.w;
      const usable = isHighResTitleArt(image)
        || isPageCoverImage(image)
        || (portrait ? image.w >= 320 && image.h >= 400 : image.w >= 480 && image.h >= 270);
      return usable ? image : null;
    }));
    for (const image of imageResults) {
      if (!image || candidates.length >= limit) continue;
      addCandidate(image, 'Tavily 图片 · ' + (coverHostOf(image.url) || '网络'), image.url);
    }
  }

  const fetchable = candidates.length >= limit ? [] : selected.filter(page => !extractSteamAppIds([{ url: page.url }]).length);
  const pageResults = await Promise.all(fetchable.slice(0, 5).map(async page => {
    const result = await fetchPageCover(page, deadline);
    return result ? { ...result, page } : null;
  }));
  for (const result of pageResults) {
    if (!result || candidates.length >= limit) continue;
    addCandidate(result.image, coverHostOf(result.page.url) || '官方页面', result.page.url);
  }

  candidates.timedOut = Date.now() >= deadline;
  appendLog(`[cover-tavily] ${game.folderName} pages=${pages.length} selected=${selected.length} added=${candidates.length} duplicates=${candidates.duplicateCount} timedOut=${candidates.timedOut}`);
  return candidates;
}

  return {
    fetchOnlineCover,
    fetchPageCover,
    chooseCoverPages,
    discoverMoegirl,
    collectTavilyCoverCandidates,
  };
}

module.exports = { createCoverSearchService };
