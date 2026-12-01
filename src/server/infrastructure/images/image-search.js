'use strict';

const { imageDimensions } = require('../../domain/cover/image');

function createImageSearch({
  log,
  friendlyError,
  fetchImpl = globalThis.fetch,
}) {
  async function downloadImage(url, referer = 'https://cn.bing.com/', timeoutMs = 20000) {
    if (!/^https?:\/\//i.test(String(url || ''))) return null;
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Math.max(1200, Math.min(20000, timeoutMs || 20000)),
    );
    try {
      const res = await fetchImpl(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          Referer: referer || 'https://cn.bing.com/',
          Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const type = String(res.headers.get('content-type') || '').toLowerCase();
      if (!type.startsWith('image/') || /svg|gif/.test(type)) return null;
      const declared = Number(res.headers.get('content-length') || 0);
      if (declared > 25 * 1024 * 1024) return null;
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length < 40 * 1024 || buffer.length > 25 * 1024 * 1024) return null;
      const dims = imageDimensions(buffer);
      if (!dims || !dims.w || !dims.h) return null;
      if (dims.w < 320 || dims.h < 240) return null;
      return { ...dims, buffer, type, url };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function bingImageSearch(query, { first = 1, timeoutMs = 20000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Math.max(1200, Math.min(20000, timeoutMs || 20000)),
    );
    try {
      const url =
        'https://cn.bing.com/images/search?q=' +
        encodeURIComponent(query) +
        '&form=HDRSC2&first=' +
        Math.max(1, first) +
        '&adlt=strict&qft=+filterui:imagesize-large';
      const res = await fetchImpl(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6',
        },
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const html = await res.text();
      const out = [];
      const seen = new Set();
      for (const match of html.matchAll(/<a[^>]+class="iusc"[^>]+m="([^"]+)"/g)) {
        try {
          const data = JSON.parse(decodeHtmlEntities(match[1]));
          const media = String(data.murl || '');
          if (!/^https?:\/\//i.test(media) || seen.has(media)) continue;
          if (/(r18|nsfw|hentai|adult|18\+|eroanime|porn)/i.test(media + ' ' + (data.t || ''))) continue;
          seen.add(media);
          out.push({ url: media, referer: String(data.purl || ''), title: String(data.t || '') });
          if (out.length >= 30) break;
        } catch {
          // Skip a malformed result entry.
        }
      }
      log(`Bing 图片搜索「${query}」：${out.length} 条`);
      return out;
    } catch (error) {
      log(`Bing 图片搜索「${query}」失败：${friendlyError(error)}`);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  return { downloadImage, bingImageSearch };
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

module.exports = { createImageSearch, decodeHtmlEntities };
