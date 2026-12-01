'use strict';

function unwrapBingUrl(url) {
  try {
    const parsed = new URL(String(url || ''));
    if (!/(^|\.)bing\.com$/i.test(parsed.hostname) || parsed.pathname !== '/ck/a') {
      return String(url || '');
    }
    const encoded = parsed.searchParams.get('u');
    if (!encoded || !encoded.startsWith('a1')) return String(url || '');
    const base64 = encoded.slice(2).replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const target = Buffer.from(padded, 'base64').toString('utf8');
    return /^https?:\/\//i.test(target) ? target : String(url || '');
  } catch {
    return String(url || '');
  }
}

function decodeHtmlEntities(text) {
  return String(text || '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function createWebSearch({
  getTavilyKey,
  normalizeText,
  cacheGet,
  cacheSet,
  log,
  friendlyError,
  delay,
  fetchImpl = globalThis.fetch,
  now = Date.now,
}) {
  let lastBingAt = 0;

  async function tavilySearch(query, { maxResults = 8, timeoutMs = 5000 } = {}) {
    const key = getTavilyKey();
    if (!key) return [];
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Math.max(1500, Math.min(8000, timeoutMs || 5000)),
    );
    try {
      const res = await fetchImpl('https://api.tavily.com/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + key,
        },
        body: JSON.stringify({
          api_key: key,
          query,
          search_depth: 'basic',
          include_images: true,
          include_image_descriptions: false,
          include_answer: false,
          max_results: Math.max(1, Math.min(10, maxResults)),
          topic: 'general',
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        log(`Tavily 查询「${query}」失败：HTTP ${res.status}`);
        return [];
      }
      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      const images = (Array.isArray(data.images) ? data.images : [])
        .map((item) => (typeof item === 'string' ? item : item && item.url))
        .filter((item) => /^https?:\/\//i.test(String(item || '')));
      log(`Tavily 查询「${query}」：${results.length} 条，${images.length} 张图`);
      const mapped = results
        .map((item) => ({
          title: String(item.title || ''),
          url: String(item.url || ''),
          content: String(item.content || ''),
        }))
        .filter((item) => item.url);
      mapped.images = images;
      return mapped;
    } catch (error) {
      log(`Tavily 查询「${query}」失败：${friendlyError(error)}`);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function bingSearch(query, { timeoutMs = 20000, first = 1 } = {}) {
    const key = normalizeText(query) + '::' + Math.max(1, first) + '::v2';
    if (!key) return [];
    const cached = cacheGet('bing', key);
    if (cached) return cached;

    const wait = 700 - (now() - lastBingAt);
    if (wait > 0) await delay(wait);
    lastBingAt = now();

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Math.max(1200, Math.min(20000, timeoutMs || 20000)),
    );
    try {
      const res = await fetchImpl(
        'https://cn.bing.com/search?q=' +
          encodeURIComponent(query) +
          '&first=' +
          Math.max(1, first) +
          '&setlang=zh-hans&cc=cn',
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6',
          },
          signal: controller.signal,
        },
      );
      if (!res.ok) throw new Error('Bing HTTP ' + res.status);
      const html = await res.text();
      const blocks = [...html.matchAll(/<li class="b_algo"[\s\S]*?<\/li>/g)]
        .map((match) => match[0])
        .slice(0, 8);
      const results = [];
      for (const block of blocks) {
        const match = block.match(/<h2[^>]*>[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
        if (!match) continue;
        const url = unwrapBingUrl(decodeHtmlEntities(match[1]));
        const title = decodeHtmlEntities(
          String(match[2]).replace(/<[^>]+>/g, ' '),
        ).trim();
        const snippet = decodeHtmlEntities(
          String((block.match(/<p[^>]*>([\s\S]*?)<\/p>/i) || [])[1] || '').replace(/<[^>]+>/g, ' '),
        ).trim();
        if (!title) continue;
        const text = title + ' ' + snippet;
        const gameHint =
          /(galgame|游戏|遊戲|视觉小说|視覺小說|visual novel|\bADV\b|vndb|steam|bangumi|cngal|ymgal|百科|wiki|攻略|汉化|汉化组|开发商|发行商|角色扮演|恋爱|公式サイト|official|官网)/i.test(
            text,
          ) ||
          /(vndb\.org|steampowered|bangumi|cngal|ymgal|baike\.baidu|wiki|moegirl|touchgal|moyu|xiaoheihe|dlsite|getchu)/i.test(
            url,
          );
        const junk = /(dictionary\.cambridge|iciba\.com|merriam-webster|dict\.|translate|词典)/i.test(
          url + ' ' + title,
        );
        const queryTokens = normalizeText(query).split(/\s+/).filter((token) => token.length >= 2);
        const textNorm = normalizeText(text);
        const hasQuery =
          queryTokens.length === 0 || queryTokens.some((token) => textNorm.includes(token));
        if (!gameHint || junk || !hasQuery) continue;
        if (results.some((item) => item.url === url)) continue;
        results.push({ source: 'web', title, url, snippet: snippet.slice(0, 320) });
        if (results.length >= 5) break;
      }
      cacheSet('bing', key, results);
      log(`Bing 查询「${query}」：${results.length} 条`);
      return results;
    } catch (error) {
      log(`Bing 查询「${query}」失败：${friendlyError(error)}`);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  return { tavilySearch, bingSearch };
}

module.exports = { createWebSearch, unwrapBingUrl, decodeHtmlEntities };
