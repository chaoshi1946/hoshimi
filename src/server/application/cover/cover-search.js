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
  bingImageSearch,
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
  const top = evidence?.vndb?.[0];
  const gameKeys = imageRelevanceKeys(game, null);
  let vndbFallback = null;
  if (top?.image?.url && Number(top.matchScore) >= 8) {
    const vndbHay = normalizeSearchText([top.title, top.alttitle, top.chineseTitle].filter(Boolean).join(' '));
    if (!gameKeys.length || gameKeys.some(key => vndbHay.includes(key))) {
      const image = await downloadImage(top.image.url, 'https://vndb.org/');
      if (image && image.w >= 250 && image.h >= 350) {
        if (image.w >= 500 && image.h >= 650) return { image, credit: 'VNDB' };
        vndbFallback = { image, credit: 'VNDB' };
      }
    }
  }

  const keys = imageRelevanceKeys(game, evidence);
  const seen = new Set();
  let downloads = 0;
  let bestCover = null;
  let bestLandscape = null;
  let bestAny = null;

  const scan = async (queries, mode) => {
    for (const query of queries) {
      if (bestCover) break;
      if (bestLandscape && mode === 'wallpaper') break;
      if (downloads >= 24) break;
      const results = await bingImageSearch(query);
      for (const result of results.slice(0, 12)) {
        if (downloads >= 24) break;
        if (!result.url || seen.has(result.url)) continue;
        if (keys.length && !isRelevantImage(result, keys)) continue;
        seen.add(result.url);
        downloads++;
        const image = await downloadImage(result.url, result.referer || 'https://cn.bing.com/');
        if (!image) continue;
        const ratio = image.w / image.h;
        const coverLike = ratio >= 0.5 && ratio <= 1.05 && image.w >= 500 && image.h >= 600;
        const bigLandscape = ratio >= 1.2 && ratio <= 2.5 && image.w >= 1200 && image.h >= 650;
        const bigAny = (image.w >= 900 && image.h >= 600) || (image.w >= 600 && image.h >= 800);
        if (mode === 'cover' && coverLike) {
          if (!bestCover || image.w * image.h > bestCover.w * bestCover.h) bestCover = image;
        }
        if (bigLandscape && (!bestLandscape || image.w * image.h > bestLandscape.w * bestLandscape.h)) {
          bestLandscape = image;
        }
        if (bigAny && (!bestAny || image.w * image.h > bestAny.w * bestAny.h)) bestAny = image;
      }
    }
  };

  await scan(buildCoverQueries(game, evidence, { cover: true }), 'cover');
  if (bestCover) return { image: bestCover, credit: 'Bing 封面' };

  await scan(buildCoverQueries(game, evidence, { cover: false }), 'wallpaper');
  if (bestLandscape) return { image: bestLandscape, credit: 'Bing 图片' };

  if (bestAny) return { image: bestAny, credit: 'Bing 图片' };
  if (vndbFallback) return vndbFallback;
  return null;
}

const coverSearchAttempts = new Map();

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
      const image = await downloadImage(imageUrl, page.url, Math.min(3000, remaining));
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
  const queries = [
    ...buildCoverQueries(game, evidence, { cover: true }),
    `"${title}" ${company} game cover art`.trim(),
    `"${title}" (site:steamgriddb.com OR site:thegamesdb.net OR site:launchbox-app.com OR site:wikipedia.org OR site:gog.com OR site:itch.io)`
  ].filter(Boolean);
  const tavilyImageUrls = new Set();
  for (const query of [...new Set(queries)].slice(0, 4)) {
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

  const fetchable = selected.filter(page => !extractSteamAppIds([{ url: page.url }]).length);
  const pageResults = await Promise.all(fetchable.slice(0, 5).map(async page => {
    const result = await fetchPageCover(page, deadline);
    return result ? { ...result, page } : null;
  }));
  for (const result of pageResults) {
    if (!result || candidates.length >= limit) continue;
    addCandidate(result.image, coverHostOf(result.page.url) || '官方页面', result.page.url);
  }

  if (candidates.length < limit) {
    const blockedImageHost = /(pinterest|pinimg|tiktok|youtube|ytimg|bilibili|weibo|facebook|instagram|twitter|twimg|reddit|discord|telegram)/i;
    const imageUrls = [...tavilyImageUrls]
      .filter(url => /^https?:\/\//i.test(url) && !COVER_BAD_IMAGE.test(url) && !blockedImageHost.test(url))
      .slice(0, 12);
    const imageResults = await Promise.all(imageUrls.map(async imageUrl => {
      if (deadline - Date.now() < 700) return null;
      const image = await downloadImage(imageUrl, 'https://www.tavily.com/', Math.min(3000, deadline - Date.now()));
      if (!image) return null;
      const portrait = image.h >= image.w;
      const usable = isHighResTitleArt(image)
        || isPageCoverImage(image)
        || (portrait ? image.w >= 350 && image.h >= 450 : image.w >= 600 && image.h >= 300);
      return usable ? image : null;
    }));
    for (const image of imageResults) {
      if (!image || candidates.length >= limit) continue;
      addCandidate(image, 'Tavily 图片 · ' + (coverHostOf(image.url) || '网络'), image.url);
    }
  }

  if (candidates.length < limit) {
    const bingQueries = buildCoverQueries(game, evidence, { cover: true }).slice(0, 2);
    for (const query of bingQueries) {
      if (candidates.length >= limit || deadline - Date.now() < 2200) break;
      const results = await bingImageSearch(query, {
        timeoutMs: Math.min(3500, deadline - Date.now()),
      });
      for (const result of results.slice(0, 8)) {
        if (candidates.length >= limit || deadline - Date.now() < 700) break;
        if (!result?.url) continue;
        const text = [result.title, result.url, result.referer].filter(Boolean).join(' ');
        if (COVER_BAD_IMAGE.test(text)) continue;
        const image = await downloadImage(result.url, result.referer || 'https://cn.bing.com/', Math.min(3500, deadline - Date.now()));
        if (!image) continue;
        const portrait = image.h >= image.w;
        const usable = isHighResTitleArt(image)
          || isPageCoverImage(image)
          || (portrait ? image.w >= 350 && image.h >= 450 : image.w >= 600 && image.h >= 300);
        if (usable) addCandidate(image, 'Bing 封面', result.referer || result.url);
      }
    }
  }

  candidates.timedOut = Date.now() >= deadline;
  appendLog(`[cover-tavily] ${game.folderName} pages=${pages.length} selected=${selected.length} added=${candidates.length} duplicates=${candidates.duplicateCount} timedOut=${candidates.timedOut}`);
  return candidates;
}

async function collectPageCoverCandidates(game, evidence, { limit = 5 } = {}) {
  const existingHashes = new Set((game.coverOptions || []).map(option => option.hash).filter(Boolean));
  if (game.coverPath) {
    const currentHash = coverHashFile(game.coverPath);
    if (currentHash) existingHashes.add(currentHash);
  }
  const candidates = [];
  candidates.timedOut = false;
  const deadline = Date.now() + 12000;
  const seenHashes = new Set();
  const addCandidate = (image, credit, sourceUrl) => {
    if (candidates.length >= limit || !image) return;
    const hash = image.hash || coverHashBuffer(image.buffer);
    if (existingHashes.has(hash) || seenHashes.has(hash)) return;
    seenHashes.add(hash);
    candidates.push({ image: { ...image, hash }, hash, credit, sourceUrl: sourceUrl || '' });
  };

  const attempt = coverSearchAttempts.get(game.id) || 0;
  coverSearchAttempts.set(game.id, attempt + 1);
  const first = 1 + (attempt % 8) * 10;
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

  const topVndb = evidence?.vndb?.[0];
  if (topVndb?.id) addPage('https://vndb.org/' + topVndb.id, 'VNDB ' + (topVndb.title || ''), 'VNDB 官方条目');

  const steamIds = new Set();
  const moegirl = await discoverMoegirl(game, deadline);
  if (moegirl) {
    addPage(moegirl.articleUrl, moegirl.title, '萌娘百科条目');
    for (const link of moegirl.links) addPage(link.url, link.title, '萌娘百科外链');
    for (const link of moegirl.links) {
      for (const appId of extractSteamAppIds([{ url: link.url }])) steamIds.add(appId);
    }
    const imageResults = await Promise.all(moegirl.images.slice(0, 4).map(async imageUrl => {
      if (deadline - Date.now() < 700) return null;
      const image = await downloadImage(imageUrl, moegirl.articleUrl, Math.min(3000, deadline - Date.now()));
      return image && isPageCoverImage(image) ? image : null;
    }));
    for (const image of imageResults) {
      if (image) addCandidate(image, '萌娘百科', moegirl.articleUrl);
    }
  }

  const contentSites = [...COVER_CONTENT_HOSTS, 'dlsite.com', 'getchu.com'].filter(domain =>
    normalizeCoverSources(settings.coverSources).some(source => source === domain || source.endsWith('.' + domain))
  );
  const title = game.name || game.originalTitle || game.folderName;
  const imageResults = [];
  let tavilyHits = 0;
  if (effectiveTavilyKey()) {
    const tavilyQueries = [
      '"' + title + '" 官方 封面 标题图 key visual',
      '"' + title + '" galgame 萌娘百科 TouchGAL Moyu 小黑盒 官网',
      '"' + (game.originalTitle || title) + '" 公式サイト パッケージ'
    ].filter(Boolean);
    for (const query of [...new Set(tavilyQueries)].slice(0, 3)) {
      if (deadline - Date.now() < 3000) break;
      const results = await tavilySearch(query, { maxResults: 8, timeoutMs: Math.min(3500, deadline - Date.now()) });
      for (const result of results) {
        if (addPage(result.url, result.title, result.content)) tavilyHits++;
        for (const appId of extractSteamAppIds([{ url: result.url }])) steamIds.add(appId);
      }
    }
  }
  if (!tavilyHits) {
    const imageQueries = [...new Set([
      ...buildCoverQueries(game, evidence, { cover: true }),
      ...buildCoverQueries(game, evidence, { cover: false })
    ])].slice(0, 4);
    for (const query of imageQueries) {
      if (deadline - Date.now() < 3000) break;
      const results = await bingImageSearch(query, { first, timeoutMs: Math.min(2500, deadline - Date.now()) });
      imageResults.push(...results);
      for (const result of results) {
        addPage(result.referer, result.title, '图片搜索页面');
        for (const appId of extractSteamAppIds([result])) steamIds.add(appId);
      }
    }
  }

  const selected = pages.length ? await chooseCoverPages(game, evidence, pages, deadline) : [];
  for (const page of selected) {
    for (const appId of extractSteamAppIds([{ url: page.url }])) steamIds.add(appId);
  }

  for (const appId of steamIds) {
    for (const asset of ['library_hero_2x.jpg', 'library_600x900_2x.jpg']) {
      if (candidates.length >= limit) break;
      const url = 'https://cdn.akamai.steamstatic.com/steam/apps/' + appId + '/' + asset;
      const image = await downloadImage(url, 'https://store.steampowered.com/', Math.min(3500, deadline - Date.now()));
      if (image) addCandidate(image, 'Steam 官方', url);
    }
  }

  const fetchable = [];
  for (const page of selected) {
    if (candidates.length >= limit) break;
    if (extractSteamAppIds([{ url: page.url }]).length) continue;
    fetchable.push(page);
  }

  const directImages = imageResults
    .filter(result => {
      const pageUrl = result.referer;
      if (!isTrustedCoverHost(pageUrl) && !isCoverContentHost(pageUrl)) return false;
      const text = String(result.title || '') + ' ' + String(pageUrl || '');
      return !COVER_BAD_IMAGE.test(text) || COVER_TITLE_ART_HINT.test(text);
    })
    .slice(0, 10);

  const [directResults, pageResults] = await Promise.all([
    Promise.all(directImages.map(async result => {
      const image = await downloadImage(result.url, result.referer || 'https://cn.bing.com/', Math.min(3500, deadline - Date.now()));
      if (!image || !isHighResTitleArt(image)) return null;
      return { image, result };
    })),
    Promise.all(fetchable.slice(0, 5).map(async page => {
      const result = await fetchPageCover(page, deadline);
      return result ? { ...result, page } : null;
    }))
  ]);
  for (const item of directResults) {
    if (!item || candidates.length >= limit) continue;
    addCandidate(item.image, coverHostOf(item.result.referer) || '官方标题图', item.result.url);
  }
  for (const result of pageResults) {
    if (!result || candidates.length >= limit) continue;
    addCandidate(result.image, coverHostOf(result.page.url) || '官方页面', result.page.url);
  }

  if (topVndb?.image?.url && candidates.length < limit) {
    const vndbHay = normalizeSearchText([topVndb.title, topVndb.alttitle, topVndb.chineseTitle].filter(Boolean).join(' '));
    const gameKeys = imageRelevanceKeys(game, null);
    if (!gameKeys.length || gameKeys.some(key => vndbHay.includes(key)) || (topVndb.matchScore || 0) >= 35) {
      const image = await downloadImage(topVndb.image.url, 'https://vndb.org/', Math.min(3000, deadline - Date.now()));
      if (image && image.w >= 400 && image.h >= 500) addCandidate(image, 'VNDB 官方封面', topVndb.image.url);
    }
  }

  candidates.timedOut = Date.now() >= deadline;
  appendLog(`[cover-pages] ${game.folderName} pages=${pages.length} selected=${selected.length} added=${candidates.length} timedOut=${candidates.timedOut}`);
  return candidates;
}

async function collectCoverCandidates(game, evidence, { limit = 5 } = {}) {
  const existingHashes = new Set((game.coverOptions || []).map(option => option.hash).filter(Boolean));
  if (game.coverPath) {
    const currentHash = coverHashFile(game.coverPath);
    if (currentHash) existingHashes.add(currentHash);
  }
  const gameKeys = imageRelevanceKeys(game, null);
  const candidates = [];
  candidates.timedOut = false;
  const seenUrls = new Set();
  const deadline = Date.now() + 8000;
  const timeLeft = () => deadline - Date.now();
  const almostOut = () => timeLeft() <= 500;
  const addCandidate = (image, credit, sourceUrl) => {
    if (candidates.length >= limit || !image) return;
    const hash = image.hash || coverHashBuffer(image.buffer);
    if (existingHashes.has(hash) || candidates.some(candidate => candidate.hash === hash)) return;
    candidates.push({ image: { ...image, hash }, hash, credit, sourceUrl: sourceUrl || '' });
  };

  const attempt = coverSearchAttempts.get(game.id) || 0;
  coverSearchAttempts.set(game.id, attempt + 1);
  const first = 1 + (attempt % 10) * 12;
  const coverQuery = buildCoverQueries(game, evidence, { cover: true })[0];
  const firstResults = coverQuery
    ? await bingImageSearch(coverQuery, { first, timeoutMs: Math.min(5000, timeLeft()) })
    : [];

  // 可靠源 1：Steam 官方 CDN 的标题图（library_hero / library_600x900）。
  const steamIds = extractSteamAppIds(firstResults);
  for (const appId of steamIds) {
    for (const asset of ['library_hero_2x.jpg', 'library_600x900_2x.jpg']) {
      if (candidates.length >= limit || almostOut()) break;
      const url = 'https://cdn.akamai.steamstatic.com/steam/apps/' + appId + '/' + asset;
      const image = await downloadImage(url, 'https://store.steampowered.com/', Math.min(5000, timeLeft()));
      if (image) addCandidate(image, 'Steam 官方', url);
    }
  }

  // 可靠源 2：VNDB 的官方封面图。
  const top = evidence?.vndb?.[0];
  if (top?.image?.url && candidates.length < limit && !almostOut()) {
    const vndbHay = normalizeSearchText([top.title, top.alttitle, top.chineseTitle].filter(Boolean).join(' '));
    const relevant = !gameKeys.length || gameKeys.some(key => vndbHay.includes(key)) || (top.matchScore || 0) >= 35;
    if (relevant) {
      const image = await downloadImage(top.image.url, 'https://vndb.org/', Math.min(5000, timeLeft()));
      if (image && image.w >= 400 && image.h >= 500) addCandidate(image, 'VNDB 官方封面', top.image.url);
    }
  }

  // 可靠源 3：只接受官方店 / 官方站点 / 可信媒体的标题图，拒绝截图、CG、壁纸和二手图。
  const prompt = String(settings.coverSearchPrompt || '').trim();
  const promptQuery = prompt
    ? (prompt.includes('{title}') ? prompt.replace(/\{title\}/g, game.name) : (game.name + ' ' + prompt))
    : '';
  const enabledContentSites = COVER_CONTENT_HOSTS.filter(domain =>
    normalizeCoverSources(settings.coverSources).some(source => source === domain || source.endsWith('.' + domain))
  );
  const sourceQuery = enabledContentSites.length
    ? ('"' + game.name + '" (' + enabledContentSites.map(domain => 'site:' + domain).join(' OR ') + ') 封面')
    : '';
  const queries = [...new Set([
    ...buildCoverQueries(game, evidence, { cover: true }),
    ...buildCoverQueries(game, evidence, { cover: false }),
    promptQuery,
    sourceQuery
  ].filter(Boolean))].slice(0, 6);
  const trustedResults = [];
  const addTrustedResults = (results) => {
    for (const result of results.slice(0, 12)) {
      if (trustedResults.length >= 12 || almostOut()) break;
      if (!result.url || seenUrls.has(result.url)) continue;
      if (!isTrustedTitleArtResult(result)) continue;
      seenUrls.add(result.url);
      trustedResults.push(result);
    }
  };

  addTrustedResults(firstResults);
  for (let qIndex = 1; qIndex < queries.length; qIndex++) {
    if (trustedResults.length >= 12 || almostOut() || timeLeft() < 2500) break;
    const results = await bingImageSearch(queries[qIndex], { first, timeoutMs: Math.min(3500, timeLeft()) });
    addTrustedResults(results);
  }

  if (trustedResults.length) {
    const images = await Promise.all(trustedResults.slice(0, 12).map(async result => {
      if (almostOut()) return null;
      const image = await downloadImage(result.url, result.referer || 'https://cn.bing.com/', Math.min(5000, timeLeft()));
      if (!image || !isHighResTitleArt(image)) return null;
      return { image, result };
    }));
    for (const item of images) {
      if (!item || candidates.length >= limit) continue;
      addCandidate(item.image, coverHostOf(item.result.referer) || '官方标题图', item.result.url);
    }
  }
  const trustedDownloads = trustedResults.length;
  candidates.timedOut = Date.now() >= deadline;
  appendLog(`[cover-candidates] ${game.folderName} steam=${steamIds.length} trusted=${trustedDownloads} added=${candidates.length} timedOut=${candidates.timedOut}`);
  return candidates;
}


  return {
    fetchOnlineCover,
    fetchPageCover,
    chooseCoverPages,
    discoverMoegirl,
    collectTavilyCoverCandidates,
    collectPageCoverCandidates,
    collectCoverCandidates,
  };
}

module.exports = { createCoverSearchService };