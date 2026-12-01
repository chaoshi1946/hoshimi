'use strict';

const path = require('node:path');
const { cleanFolderName } = require('../../domain/game/identity');

function cleanSearchTitle(value) {
  let text = String(value || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  text = text.replace(/[（(][^）)]*(汉化|中文|简体|繁体|漢化|漢化组)[^）)]*[）)]/gi, ' ');
  text = text.replace(/(汉化组|汉化|漢化|中文模组启动器|中文模组|中文版|简体中文|繁体中文|完整版|免安装版|硬盘版|破解版|绿色版)/gi, ' ');
  text = text.replace(/^(as[：:]?\s*)/i, '');
  text = text.replace(/\b(TVP\(KIRIKIRI\)|Ethornell|Unity|Ren'Py|KiriKiri)\b.*$/i, ' ');
  text = text.replace(/[\s._-]*(ver|v)\.?\s*\d+(\.\d+)*.*$/i, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  if (/^(qlie|tvp|ethornell|unity|renpy|kirikiri|imosurume|bgi|unknown)$/i.test(text)) return '';
  return text;
}

function buildSearchQueries(game, context, normalizeText) {
  const out = [];
  const seen = new Set();
  const add = (value) => {
    let text = cleanSearchTitle(String(value || '').replace(/_+/g, ' '));
    text = text.replace(/\s+/g, ' ').trim();
    if (text.length < 2 || text.length > 90) return;
    const key = normalizeText(text);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(text);
  };

  const folder = game.folderName || '';
  add(cleanFolderName(folder));
  add(folder);

  const paren = folder.match(/[（(]([^）)]{2,})[）)]/);
  if (paren) {
    add(paren[1]);
    add(folder.replace(/[（(].*?[）)]/g, ' '));
  }

  const noEdition = cleanFolderName(folder)
    .replace(/\b(QHD|FHD|HD|Remake|Edition|Append)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  add(noEdition);

  for (const candidate of (game.candidates || []).slice(0, 4)) {
    add(candidate.productName);
    add(candidate.fileDescription);
    const base = path.basename(candidate.path, path.extname(candidate.path)).replace(/[_-]+/g, ' ').trim();
    if (base.length >= 3 && !/^(start|game|launcher|setup|install|unitycrashhandler|bootstrap)$/i.test(base)) {
      add(base);
    }
  }
  if (context.readme?.title) add(context.readme.title);
  return out.slice(0, 5);
}

function scoreVn(vn, query, folderName, normalizeText) {
  const queries = [query, folderName, cleanFolderName(folderName)]
    .map(normalizeText)
    .filter(Boolean);
  const titles = [vn.title, vn.alttitle, ...(vn.titles || []).map((t) => t.title)]
    .map(normalizeText)
    .filter(Boolean);
  let score = 0;
  const q = queries[0] || '';
  if (q && titles.includes(q)) score += 100;
  if (queries.some((x) => titles.includes(x))) score += 40;
  if (q && titles.some((t) => t.length >= 3 && (t.includes(q) || q.includes(t)))) score += 25;

  const qTokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (qTokens.length) {
    const titleTokens = new Set(titles.flatMap((t) => t.split(/\s+/).filter((x) => x.length >= 2)));
    let overlap = 0;
    for (const token of qTokens) {
      if ([...titleTokens].some((x) => x.includes(token) || token.includes(x))) overlap++;
    }
    score += overlap * 7;
  }
  if ((vn.titles || []).some((t) => t.lang === 'zh-Hans')) score += 5;
  return score;
}

function makeVndbEvidence(vn, matchScore) {
  const titleMap = {};
  const titleList = [];
  for (const t of vn.titles || []) {
    if (!t || !t.lang || !t.title) continue;
    titleMap[t.lang] = t.title;
    titleList.push({ lang: t.lang, title: t.title, main: !!t.main, official: !!t.official });
  }
  const chineseTitle =
    (vn.titles || []).find((t) => t.lang === 'zh-Hans' && t.title)?.title ||
    (vn.titles || []).find((t) => t.lang === 'zh-Hant' && t.title)?.title ||
    '';
  const japaneseTitle =
    (vn.titles || []).find((t) => t.lang === 'ja' && t.title)?.title || vn.alttitle || '';
  const mainTitle = titleList.find((t) => t.main && t.official) || titleList.find((t) => t.main) || null;
  const looksLatinTitle =
    mainTitle &&
    /[A-Za-z]{2}/.test(mainTitle.title) &&
    !/[\u3040-\u30ff\u4e00-\u9fff]/.test(mainTitle.title);
  const officialEnglishTitle = looksLatinTitle ? mainTitle.title : '';
  return {
    source: 'VNDB',
    id: vn.id,
    url: 'https://vndb.org/' + vn.id,
    title: vn.title || '',
    alttitle: vn.alttitle || '',
    displayTitle: vn.title || '',
    chineseTitle,
    japaneseTitle,
    titles: titleList,
    titleMap,
    mainOfficialTitle: mainTitle ? mainTitle.title : '',
    officialEnglishTitle,
    description: String(vn.description || '').replace(/\s+/g, ' ').trim().slice(0, 1000),
    released: vn.released || '',
    developers: (vn.developers || []).map((d) => d.name).filter(Boolean),
    rating: vn.rating || null,
    votecount: vn.votecount || 0,
    image: vn.image
      ? {
          url: vn.image.url || '',
          sexual: vn.image.sexual ?? null,
          violence: vn.image.violence ?? null,
        }
      : null,
    tags: (vn.tags || [])
      .filter((t) => t && t.name && (t.rating == null || t.rating >= 1.5))
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 8)
      .map((t) => t.name),
    matchScore,
  };
}

function createVndbClient({
  normalizeText,
  cacheGet,
  cacheSet,
  log,
  friendlyError,
  delay,
  fetchImpl = globalThis.fetch,
  now = Date.now,
}) {
  let lastVndbAt = 0;
  async function vndbSearch(query) {
    const key = normalizeText(query);
    if (!key) return [];
    const cached = cacheGet('vndb', key);
    if (cached) return cached;

    const wait = 1100 - (now() - lastVndbAt);
    if (wait > 0) await delay(wait);
    lastVndbAt = now();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetchImpl('https://api.vndb.org/kana/vn', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Hoshimi/1.0 (local galgame manager)',
        },
        body: JSON.stringify({
          filters: ['search', '=', query],
          fields:
            'id,title,alttitle,titles{lang,title,main,official},description,released,developers{name},tags{name,rating},image{url,sexual,violence},rating,votecount',
          results: 5,
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('VNDB HTTP ' + res.status);
      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      cacheSet('vndb', key, results);
      log(`VNDB 查询「${query}」：${results.length} 条`);
      return results;
    } catch (error) {
      log(`VNDB 查询「${query}」失败：${friendlyError(error)}`);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    buildSearchQueries: (game, context) => buildSearchQueries(game, context, normalizeText),
    scoreVn: (vn, query, folderName) => scoreVn(vn, query, folderName, normalizeText),
    makeVndbEvidence,
    vndbSearch,
  };
}

module.exports = {
  cleanSearchTitle,
  buildSearchQueries,
  scoreVn,
  makeVndbEvidence,
  createVndbClient,
};
