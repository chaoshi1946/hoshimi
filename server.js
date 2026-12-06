#!/usr/bin/env node
'use strict';

/*
 * 星见 / HOSHIMI — Galgame Library
 * 一个零依赖的本地 galgame 管理器。
 *
 * 设计原则：
 *  - 只做「管理 + 启动」，不注入、不修改游戏文件
 *  - 扫描根目录的每个一级子文件夹，视为一个游戏
 *  - 入口识别优先「汉化 / 中文」线索，其次参考 readme、文件大小、版本信息
 *  - DeepSeek 只用于补全名称 / 简介 / 标签，绝不参与入口选择
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const net = require('net');
const dns = require('dns');
const crypto = require('crypto');
const { spawn } = require('child_process');

const {
  APP_NAME,
  APP_VERSION,
  BASE_DIR,
  PUBLIC_DIR,
  DATA_DIR,
  COVER_DIR,
  LOG_DIR,
  TMP_DIR,
  SETTINGS_FILE,
  GAMES_FILE,
  COLLECTIONS_FILE,
  DOWNLOADS_FILE,
  TOOLS_DIR,
  ARIA2_EXE,
  CATALOG_FILE,
  AI_CACHE_FILE,
  RUNTIME_FILE,
  APP_LOG,
} = require('./src/server/config/paths');
const { ensureDirs } = require('./src/server/infrastructure/fs/directories');
const { stripBom, readJsonSync, writeJsonAtomic } = require('./src/server/infrastructure/fs/json-store');
const { appendLog } = require('./src/server/infrastructure/logging/logger');
const {
  safeExists,
  isDirectory,
  isFile,
  pathKey,
  isInside,
  relPosix,
  resolveRel,
  naturalCompare,
} = require('./src/server/shared/path-utils');
const { AppError } = require('./src/server/shared/errors');
const { decodeSmart, stripHtml } = require('./src/server/domain/text/decoder');
const { hashString, paletteFor, genId, cleanFolderName } = require('./src/server/domain/game/identity');
const { normalizeGame } = require('./src/server/domain/game/model');
const { chooseEntry } = require('./src/server/domain/game/entry');
const { createGameFromInfo } = require('./src/server/domain/game/factory');
const { JsonGameRepository } = require('./src/server/infrastructure/persistence/json-game-repository');
const { JsonCollectionRepository } = require('./src/server/infrastructure/persistence/json-collection-repository');
const { JsonDownloadRepository, normalizeDownloadLink } = require('./src/server/infrastructure/persistence/json-download-repository');
const {
  DEFAULT_ROOTS,
  DEFAULT_COVER_PROMPT,
  DEFAULT_COVER_SOURCES,
  createDefaultSettings,
  normalizeCoverSources,
} = require('./src/server/domain/settings/defaults');
const gameRepository = new JsonGameRepository(GAMES_FILE);
const collectionRepository = new JsonCollectionRepository(COLLECTIONS_FILE);
const downloadRepository = new JsonDownloadRepository(DOWNLOADS_FILE);
const { coverHashBuffer, coverHashFile, imageDimensions } = require('./src/server/domain/cover/image');
const { splitArgs } = require('./src/server/domain/launcher/args');
const { resolveLaunchTarget, buildElevatedCommand, buildDirectCommand } = require('./src/server/domain/launcher/launch-spec');
const { LaunchService } = require('./src/server/application/launch/launch-service');
const { listGameProcesses } = require('./src/server/application/launch/game-process-monitor');
const { readBody } = require('./src/server/infrastructure/http/body');
const { sendJson } = require('./src/server/infrastructure/http/response');
const { originAllowed } = require('./src/server/infrastructure/http/origin');
const { serveFile } = require('./src/server/infrastructure/http/static-file');
const { presentGame } = require('./src/server/http/presenters/game-presenter');
const { presentSettings } = require('./src/server/http/presenters/settings-presenter');
const { presentCollections } = require('./src/server/http/presenters/collection-presenter');
const { presentDownloads } = require('./src/server/http/presenters/download-presenter');
const { presentState } = require('./src/server/http/presenters/state-presenter');
const { handleCollectionRoutes } = require('./src/server/http/routes/collections');
const { handleSettingsRoutes } = require('./src/server/http/routes/settings');
const { handleRootRoutes } = require('./src/server/http/routes/roots');
const { handleScanRoutes } = require('./src/server/http/routes/scans');
const { handleGameRoutes } = require('./src/server/http/routes/games');
const { handleGameExtraRoutes } = require('./src/server/http/routes/game-extra');
const { createRequestHandler } = require('./src/server/http/request-handler');
const { openFolder, revealFile, runPowerShell, chooseFolder, chooseFolders, chooseFile } = require('./src/server/infrastructure/windows/shell');
const { handleDownloadRoutes } = require('./src/server/http/routes/downloads');
const { discoverScanEntries } = require('./src/server/application/scan/discover-entries');
const { detectScanEntries } = require('./src/server/application/scan/detect-scan-entries');
const { createFastScanService } = require('./src/server/application/scan/fast-scan-service');
const { handleFastScanRoutes } = require('./src/server/http/routes/fast-scan');
const { collectDetectedCandidates, rescoreDetectedUnits } = require('./src/server/application/scan/rescore-units');
const { markMissingGames } = require('./src/server/application/scan/mark-missing');
const { refreshExistingGame } = require('./src/server/application/scan/refresh-game');
const { prepareNewScanGame } = require('./src/server/application/scan/prepare-new-game');
const { applyGamePatch } = require('./src/server/application/game/update-game');
const { deleteGame } = require('./src/server/application/game/delete-game');
const { addLocalGames } = require('./src/server/application/game/add-local-games');
const { createDownloadTask: createDownloadTaskUseCase } = require('./src/server/application/downloads/create-download-task');
const { createDownloadEngine } = require('./src/server/application/downloads/download-engine');
const { routeHost, probeDownloadRoute, resolveRouteCandidates, chooseDownloadRoutes, startPinnedProxy, closeRouteProxy } = require('./src/server/infrastructure/downloads/route-probe');
const { createImageSearch, decodeHtmlEntities } = require('./src/server/infrastructure/images/image-search');
const { findAria2, findSevenZip, isArchive } = require('./src/server/infrastructure/downloads/tools');
const imageSearch = createImageSearch({ log: appendLog, friendlyError });
const { downloadImage } = imageSearch;
const { currentDownloadLink, taskLog, updateDownloadAggregate } = require('./src/server/domain/downloads/model');
const { createDeepSeekChat } = require('./src/server/infrastructure/ai/deepseek-client');
const { enrichGames: runEnrichGames } = require('./src/server/application/ai/enrich-games');
const aiPrompts = require('./src/server/application/ai/ai-prompts');
const { buildAiContext, extractReadmeTitle, collectReadmesSync } = require('./src/server/application/ai/context');
const { createVndbClient } = require('./src/server/application/ai/vndb-client');
const { createWebSearch } = require('./src/server/application/ai/web-search');
const { createEvidenceCollector } = require('./src/server/application/ai/evidence');
const webSearch = createWebSearch({
  getTavilyKey: effectiveTavilyKey,
  normalizeText: normalizeSearchText,
  cacheGet,
  cacheSet,
  log: appendLog,
  friendlyError,
  delay,
});
const { tavilySearch, bingSearch } = webSearch;
const vndbClient = createVndbClient({
  normalizeText: normalizeSearchText,
  cacheGet,
  cacheSet,
  log: appendLog,
  friendlyError,
  delay,
});
const { buildSearchQueries, scoreVn, makeVndbEvidence, vndbSearch } = vndbClient;
const { setCover, clearCover } = require('./src/server/application/cover/cover-service');
const coverPlanner = require('./src/server/application/cover/search-planner');
const { createCoverSearchService } = require('./src/server/application/cover/cover-search');
const {
  CN_RE,
  SIMPLIFIED_RE,
  UTILITY_RE,
  HELPER_RE,
  readmeHints,
  normalizeForMatch,
  scoreCandidate,
  nameKey,
} = require('./src/server/domain/game/entry-scoring');
const { createScanner } = require('./src/server/domain/scanning/folder-scanner');
const { createScanJob, scanSummary, finishCancelled } = require('./src/server/domain/scanning/scan-job');
const { createScanService } = require('./src/server/application/scan/scan-service');
const { findGameConflicts: detectGameConflicts } = require('./src/server/domain/game/conflicts');
const gameScanner = createScanner({ fetchVersionInfo });
const {
  SKIP_DIR_RE,
  NON_GAME_CHILD_RE,
  GAME_DATA_EXT,
  IMAGE_EXT,
  README_EXT,
  listRootFolders,
  inspectFolder,
  collectReadmes,
  detectGame,
  usableUnitCandidate,
  detectGameUnits,
  entrySignature,
  infoSignature,
} = gameScanner;

const OPEN_BROWSER = !process.argv.includes('--no-open');
const PORT_FLAG = (process.argv.find(a => /^--port=\d+$/.test(a)) || '').slice(7);
const IS_WIN = process.platform === 'win32';




// ---------------------------------------------------------------------------
// 基础工具
// ---------------------------------------------------------------------------

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function fmtBytes(n) {
  if (!n) return '0 B';
  if (n >= 1024 * 1024 * 1024) return (n / 1024 / 1024 / 1024).toFixed(1) + ' GB';
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
  if (n >= 1024) return (n / 1024).toFixed(0) + ' KB';
  return n + ' B';
}

const KNOWN_APPS = [
  {
    match: /genshin|yuanshen/,
    name: '原神',
    originalTitle: 'Genshin Impact',
    description: '米哈游开发的开放世界动作角色扮演游戏。玩家在提瓦特大陆探索七国，收集不同元素的角色并组队战斗，推进主线与地区故事。',
    tags: ['开放世界', '动作', '角色扮演', '二次元']
  },
  {
    match: /star\s*rail|starrail|honkai[^\n]*rail/,
    name: '崩坏：星穹铁道',
    originalTitle: 'Honkai: Star Rail',
    description: '米哈游开发的回合制策略角色扮演游戏。玩家乘坐星穹列车穿越不同世界，组建角色队伍，在回合制战斗中推进星神与开拓之旅。',
    tags: ['回合制', '策略', '角色扮演', '二次元']
  },
  {
    match: /march7th|三月七助手/,
    name: '三月七助手',
    originalTitle: 'March7th Assistant',
    description: '面向《崩坏：星穹铁道》的第三方辅助工具，提供日常任务、模拟宇宙等自动化功能，适合用来处理重复性内容。',
    tags: ['工具', '辅助', '启动器', '星穹铁道']
  },
  {
    match: /snap[.\s_-]*hutao|胡桃工具箱/,
    name: '胡桃工具箱',
    originalTitle: 'Snap.Hutao',
    description: '面向《原神》的第三方工具箱，提供养成计算、成就管理、抽卡记录等辅助功能，方便集中管理游戏数据。',
    tags: ['工具', '辅助', '启动器', '原神']
  }
];

function knownAppFor(info) {
  const text = (
    String(info.folderName || '') + ' ' +
    (info.candidates || []).slice(0, 4).map(c => c.name || c.path || '').join(' ')
  ).toLowerCase();
  return KNOWN_APPS.find(app => app.match.test(text)) || null;
}

// ---------------------------------------------------------------------------
// 设置 / 数据库
// ---------------------------------------------------------------------------

function defaultRoot() {
  for (const p of DEFAULT_ROOTS) if (isDirectory(p)) return p;
  return DEFAULT_ROOTS[0];
}

const DEFAULT_SETTINGS = createDefaultSettings('');

let settings = loadSettings();
let games = loadGames();
let collections = loadCollections();
let downloads = loadDownloads();
let catalog = loadCatalog();
let aiCache = loadAiCache();
ensureCollections();
const running = new Map(); // gameId -> { child, pid, startedAt }
const launchService = new LaunchService({
  running,
  save: saveGames,
  log: appendLog,
  processMonitor: listGameProcesses,
});

function loadSettings() {
  ensureDirs();
  const raw = readJsonSync(SETTINGS_FILE, null);
  if (!raw || typeof raw !== 'object') {
    const initial = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    writeJsonAtomic(SETTINGS_FILE, initial);
    return initial;
  }
  const merged = {
    ...JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    ...raw,
    deepseek: { ...DEFAULT_SETTINGS.deepseek, ...(raw.deepseek || {}) }
  };
  merged.coverSearchPrompt = String(merged.coverSearchPrompt || DEFAULT_COVER_PROMPT).slice(0, 500);
  if (!merged.coverSearchPrompt || /只选择可靠 galgame 资料页|TouchGAL、Moyu/.test(merged.coverSearchPrompt)) {
    merged.coverSearchPrompt = DEFAULT_COVER_PROMPT;
  }
  const retiredCoverSources = new Set([
    'touchgal.ink',
    'steamcontent.com',
    'metacritic.com',
    'opencritic.com',
    'igdb.com',
    'mobygames.com',
    'giantbomb.com',
    'gamefaqs.gamespot.com',
    'wiki.gg',
    'fandom.com',
    'pcgamingwiki.com',
    'gematsu.com',
  ]);
  merged.coverSources = normalizeCoverSources([
    ...merged.coverSources.filter(source => !retiredCoverSources.has(source)),
    ...DEFAULT_COVER_SOURCES,
  ]);
  if (!merged.coverSources.length) merged.coverSources = [...DEFAULT_COVER_SOURCES];
  const rawRoots = Array.isArray(raw.monitorRoots) ? raw.monitorRoots.map(String).filter(Boolean) : [];
  if (typeof raw.rootsOnboarded !== 'boolean') {
    const legacyRoots = [...rawRoots];
    if (raw.root && isDirectory(raw.root)) legacyRoots.unshift(raw.root);
    merged.rootsOnboarded = legacyRoots.length > 0;
    if (legacyRoots.length) {
      merged.monitorRoots = [...new Set(legacyRoots.map(p => path.resolve(p)))];
    }
  }
  const roots = Array.isArray(merged.monitorRoots) ? merged.monitorRoots.map(String).filter(Boolean) : [];
  merged.monitorRoots = [...new Set(roots.map(p => path.resolve(p)))];
  if (!merged.rootsOnboarded) merged.monitorRoots = [];
  merged.root = merged.monitorRoots[0] || '';
  merged.downloadDir = String(merged.downloadDir || path.join(os.homedir(), 'Downloads', 'Hoshimi'));
  merged.downloadAutoExtract = merged.downloadAutoExtract !== false;
  merged.downloadAutoAdd = merged.downloadAutoAdd !== false;
  return merged;
}

function monitoredRoots() {
  return [...new Set((Array.isArray(settings.monitorRoots) ? settings.monitorRoots : [])
    .map(String).filter(Boolean).map(p => path.resolve(p)))];
}

function saveSettings() {
  writeJsonAtomic(SETTINGS_FILE, settings);
}

function loadGames() {
  return gameRepository.load();
}

function saveGames() {
  gameRepository.save(games);
}

function loadCollections() {
  return collectionRepository.load();
}

function saveCollections() {
  collectionRepository.save(collections);
}

function ensureCollections() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch {}
  if (!collections || !Array.isArray(collections.folders)) collections = { version: 1, folders: [] };
  let changed = false;
  let gamesChanged = false;
  const validIds = new Set(games.map(g => g.id));

  let def = collections.folders.find(f => f.id === 'default');
  if (!def) {
    def = { id: 'default', name: '我的收藏', system: true, createdAt: Date.now(), gameIds: [] };
    collections.folders.unshift(def);
    changed = true;
  }
  if (def.name !== '我的收藏') { def.name = '我的收藏'; changed = true; }
  if (!def.system) { def.system = true; changed = true; }
  const beforeDefault = JSON.stringify(def.gameIds || []);
  def.gameIds = (Array.isArray(def.gameIds) ? def.gameIds : []).filter(id => validIds.has(id));
  for (const game of games) {
    if (game.favorite && !def.gameIds.includes(game.id)) {
      def.gameIds.push(game.id);
      changed = true;
    }
  }
  for (const id of [...def.gameIds]) {
    const game = games.find(g => g.id === id);
    if (game && !game.favorite) {
      game.favorite = true;
      gamesChanged = true;
      changed = true;
    }
  }
  if (JSON.stringify(def.gameIds) !== beforeDefault) changed = true;

  for (const folder of collections.folders) {
    if (folder.id === 'default') continue;
    const before = JSON.stringify(folder.gameIds || []);
    folder.gameIds = (Array.isArray(folder.gameIds) ? folder.gameIds : []).filter(id => validIds.has(id));
    if (folder.name.length > 30) { folder.name = folder.name.slice(0, 30); changed = true; }
    if (JSON.stringify(folder.gameIds) !== before) changed = true;
  }

  collections.folders.sort((a, b) => (b.id === 'default') - (a.id === 'default') || a.createdAt - b.createdAt);
  if (changed) saveCollections();
  if (gamesChanged) saveGames();
}

function publicCollections() {
  return presentCollections(collections);
}

function setDefaultMembership(gameId, member) {
  const def = collections.folders.find(f => f.id === 'default');
  if (!def) return;
  const exists = def.gameIds.includes(gameId);
  if (member && !exists) def.gameIds.push(gameId);
  if (!member && exists) def.gameIds = def.gameIds.filter(id => id !== gameId);
}

function removeGameFromCollections(gameId) {
  for (const folder of collections.folders) {
    folder.gameIds = folder.gameIds.filter(id => id !== gameId);
  }
}

function loadDownloads() {
  return downloadRepository.load();
}

function saveDownloads() {
  downloadRepository.save(downloads);
}
function publicDownloads() {
  return presentDownloads(downloads);
}

function isInsideAnyRoot(target) {
  const resolved = path.resolve(target);
  return monitoredRoots().some(root => isInside(root, resolved));
}

function loadCatalog() {
  const raw = readJsonSync(CATALOG_FILE, null);
  return raw && raw.games ? raw : { version: 1, games: {} };
}

function loadAiCache() {
  const raw = readJsonSync(AI_CACHE_FILE, null);
  const cache = raw && typeof raw === 'object' ? raw : {};
  if (!cache.vndb || typeof cache.vndb !== 'object') cache.vndb = {};
  if (!cache.bing || typeof cache.bing !== 'object') cache.bing = {};
  const cutoff = Date.now() - 30 * 86400000;
  for (const kind of ['vndb', 'bing']) {
    for (const [key, entry] of Object.entries(cache[kind])) {
      if (!entry || !entry.at || entry.at < cutoff) delete cache[kind][key];
    }
  }
  return cache;
}

function saveAiCache() {
  try {
    for (const kind of ['vndb', 'bing']) {
      const entries = Object.entries(aiCache[kind] || {});
      if (entries.length > 250) {
        entries.sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0));
        aiCache[kind] = Object.fromEntries(entries.slice(0, 250));
      }
    }
    writeJsonAtomic(AI_CACHE_FILE, aiCache);
  } catch (err) {
    appendLog('写入 AI 缓存失败：' + err.message);
  }
}

function cacheGet(kind, key) {
  const entry = aiCache?.[kind]?.[key];
  if (!entry || !entry.at || Date.now() - entry.at > 30 * 86400000) return null;
  return entry.data;
}

function cacheSet(kind, key, data) {
  if (!aiCache[kind]) aiCache[kind] = {};
  aiCache[kind][key] = { at: Date.now(), data };
  saveAiCache();
}

function publicSettings() {
  const apiKey = effectiveApiKey();
  return presentSettings(settings, {
    apiKey,
    tavilyKey: effectiveTavilyKey(),
    monitoredRoots: monitoredRoots(),
    rootExists: isDirectory(settings.root),
    deepseekFromEnv: !settings.deepseek.apiKey && !!process.env.DEEPSEEK_API_KEY,
    tavilyFromEnv: !settings.tavilyApiKey && !!process.env.TAVILY_API_KEY,
  });
}

function effectiveApiKey() {
  return String(settings.deepseek.apiKey || process.env.DEEPSEEK_API_KEY || '').trim();
}

function effectiveTavilyKey() {
  return String(settings.tavilyApiKey || process.env.TAVILY_API_KEY || '').trim();
}

function publicGame(game) {
  return presentGame(game, { isRunning: running.has(game.id) });
}

function publicState() {
  return presentState({
    appName: APP_NAME,
    appVersion: APP_VERSION,
    games: games.map(publicGame),
    collections: publicCollections(),
    settings: publicSettings(),
    activeScan: scanService.getActiveScan() ? scanSummary(scanService.getActiveScan()) : null,
  });
}

// ---------------------------------------------------------------------------
// 文件夹检查
// ---------------------------------------------------------------------------

async function fetchVersionInfo(candidates) {
  if (!IS_WIN || candidates.length === 0) return;
  const paths = [...new Set(candidates.map(c => path.join(c.folderPath, c.rel || c.path)))].slice(0, 600);
  const inputFile = path.join(TMP_DIR, `meta-in-${process.pid}.json`);
  const outputFile = path.join(TMP_DIR, `meta-out-${process.pid}.json`);
  try {
    fs.writeFileSync(inputFile, JSON.stringify(paths), 'utf8');
    const script = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$paths = Get-Content -LiteralPath $env:HOSHIMI_META_IN -Raw -Encoding UTF8 | ConvertFrom-Json
$out = @()
foreach ($p in @($paths)) {
  if (Test-Path -LiteralPath $p) {
    $item = Get-Item -LiteralPath $p
    $v = $item.VersionInfo
    $out += [pscustomobject]@{
      path = $p
      fileDescription = [string]$v.FileDescription
      productName = [string]$v.ProductName
      companyName = [string]$v.CompanyName
      fileVersion = [string]$v.FileVersion
    }
  }
}
ConvertTo-Json -InputObject @($out) -Compress -Depth 4 | Set-Content -LiteralPath $env:HOSHIMI_META_OUT -Encoding UTF8
`;
    await runPowerShell(script, { HOSHIMI_META_IN: inputFile, HOSHIMI_META_OUT: outputFile }, 30000);
    const raw = stripBom(fs.readFileSync(outputFile, 'utf8'));
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed ? [parsed] : []);
    const byPath = new Map(list.map(item => [path.resolve(item.path).toLowerCase(), item]));
    for (const c of candidates) {
      const abs = path.resolve(c.folderPath, c.rel || c.path).toLowerCase();
      const info = byPath.get(abs);
      if (info) {
        c.fileDescription = info.fileDescription || '';
        c.productName = info.productName || '';
        c.companyName = info.companyName || '';
        c.fileVersion = info.fileVersion || '';
      }
    }
  } catch (err) {
    appendLog('读取 exe 版本信息失败（将仅使用文件名）：' + err.message);
  } finally {
    try { fs.unlinkSync(inputFile); } catch {}
    try { fs.unlinkSync(outputFile); } catch {}
  }
}

function findGameConflicts(info, options) {
  return detectGameConflicts(info, games, options);
}
function removeConflictingGames(conflicts) {
  const ids = new Set(conflicts.map(c => c.gameId));
  if (!ids.size) return;
  games = games.filter(g => !ids.has(g.id));
  for (const id of ids) removeGameFromCollections(id);
  saveGames();
  saveCollections();
}

const downloadAiJobs = new Map();

function publicDownloadAiJob(job) {
  if (!job) return null;
  return {
    id: job.id,
    status: job.status,
    total: job.total,
    done: Math.min(job.total, job.aiDone || 0),
    failed: job.failed || 0,
    error: job.error || '',
    createdAt: job.createdAt,
    finishedAt: job.finishedAt || null,
    logs: job.logs.slice(-30),
    names: job.names,
  };
}

function createDownloadAiJob(games) {
  const job = {
    id: 'ai_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    status: 'running',
    total: games.length,
    aiDone: 0,
    failed: 0,
    error: '',
    createdAt: Date.now(),
    finishedAt: null,
    names: games.map(game => game.name),
    logs: [],
    cancelled: false,
    log(message, type = '') {
      this.logs.push({ t: Date.now(), m: String(message), type });
      if (this.logs.length > 80) this.logs.shift();
    },
  };
  downloadAiJobs.set(job.id, job);
  while (downloadAiJobs.size > 20) downloadAiJobs.delete(downloadAiJobs.keys().next().value);
  return job;
}

function getDownloadAiJob(id) {
  return publicDownloadAiJob(downloadAiJobs.get(String(id || '')));
}
function addDetectedUnits(units, task = null) {
  const created = [];
  for (const info of units) {
    if (games.some(g => pathKey(g.folderPath) === pathKey(info.folderPath))) continue;
    const cat = (catalog.games || {})[info.folderName] || null;
    const known = knownAppFor(info);
    const game = createGameFromInfo(info, { catalogEntry: cat, known, now: Date.now });
    const cover = cat?.cover ? resolveRel(info.folderPath, cat.cover) : null;
    if (cover && isFile(cover)) setCover(game, cover, 'catalog');
    games.push(game);
    created.push(game);
  }
  if (created.length) {
    saveGames();
    if (settings.autoEnrich && effectiveApiKey()) {
      const aiJob = createDownloadAiJob(created);
      if (task) task.aiJobId = aiJob.id;
      enrichGames(created, aiJob).then(() => {
        aiJob.failed = created.filter(game => game.aiError).length;
        aiJob.aiDone = aiJob.aiDone || created.length;
        aiJob.status = aiJob.failed === created.length ? 'error' : 'done';
        aiJob.error = aiJob.failed === created.length
          ? (created.find(game => game.aiError)?.aiError || 'AI 补全失败')
          : '';
        aiJob.finishedAt = Date.now();
      }).catch(err => {
        const message = friendlyError(err);
        for (const game of created) {
          if (!game.aiError) game.aiError = message;
        }
        saveGames();
        aiJob.status = 'error';
        aiJob.error = message;
        aiJob.failed = created.length;
        aiJob.finishedAt = Date.now();
        appendLog('[ai] 下载导入后补全失败：' + message);
      });
    }
  }
  return created;
}

const downloadEngine = createDownloadEngine({
  getDownloads: () => downloads,
  settings,
  isInsideAnyRoot,
  isFile,
  isArchive,
  findAria2,
  findSevenZip,
  detectGameUnits,
  addDetectedUnits,
  removeConflictingGames,
  saveDownloads,
  taskLog,
  updateDownloadAggregate,
  currentDownloadLink,
  friendlyError,
  normalizeForMatch,
  createDownloadTaskUseCase,
  chooseDownloadRoutes,
  startPinnedProxy,
  closeRouteProxy,
  findGameConflicts,
});
const { stopDownloadRuntime, pumpDownloads, createDownloadTask, resolveDownloadConflict, retryExtract } = downloadEngine;

function guessCover(folderPath, imageFiles, folderName) {
  const exts = new Set(IMAGE_EXT);
  const filtered = [];
  for (const abs of imageFiles) {
    if (!safeExists(abs)) continue;
    const name = path.basename(abs).toLowerCase();
    if (/(signature|screenshot|savedata|save_|preview|staff|logo|wallpaper|壁紙|wall_|thumb)/i.test(name)) continue;
    let stat = null;
    try { stat = fs.statSync(abs); } catch {}
    if (!stat || stat.size < 80 * 1024 || stat.size > 25 * 1024 * 1024) continue;
    let score = 0;
    if (/(cover|package|pack|jacket|key|visual|title|main|poster|封面|パッケージ)/i.test(name)) score += 40;
    if (path.dirname(abs) === folderPath) score += 10;
    if (name.includes(normalizeForMatch(folderName).slice(0, 4))) score += 5;
    filtered.push({ abs, score, size: stat.size, mtime: stat.mtimeMs });
  }
  filtered.sort((a, b) => b.score - a.score || b.size - a.size);
  return filtered[0]?.abs || null;
}

function addCoverOption(game, image, source = 'network', credit = '', sourceUrl = '') {
  if (!game.coverOptions) game.coverOptions = [];
  const hash = image.hash || coverHashBuffer(image.buffer);
  const existing = game.coverOptions.find(option => option.hash === hash || option.path === image.path);
  if (existing) return existing;
  if (game.coverOptions.length >= 10) return null;
  const id = 'c_' + crypto.randomBytes(4).toString('hex');
  const ext = image.ext || '.jpg';
  const target = path.join(COVER_DIR, game.id + '-' + id + ext);
  fs.writeFileSync(target, image.buffer);
  const option = {
    id,
    path: target,
    source,
    credit,
    width: image.w,
    height: image.h,
    hash,
    addedAt: Date.now(),
    sourceUrl
  };
  game.coverOptions.push(option);
  return option;
}

function activateCoverOption(game, option) {
  if (!option || !isFile(option.path)) return false;
  game.coverPath = option.path;
  game.coverSource = option.source === 'catalog' ? 'catalog' : 'custom';
  game.coverCredit = option.credit || '';
  game.coverWidth = option.width || 0;
  game.coverHeight = option.height || 0;
  try { game.coverMtime = Math.round(fs.statSync(option.path).mtimeMs); } catch { game.coverMtime = Date.now(); }
  game.updatedAt = Date.now();
  return true;
}

function clearNetworkCoverOptions(game) {
  if (!Array.isArray(game.coverOptions)) return;
  const activePath = game.coverPath;
  game.coverOptions = game.coverOptions.filter(option => {
    if (option.source !== 'network' || option.path === activePath) return true;
    if (option.path && isInside(COVER_DIR, option.path)) {
      try { fs.unlinkSync(option.path); } catch {}
    }
    return false;
  });
}

function removeCoverOption(game, optionId) {
  if (!game.coverOptions) return false;
  const index = game.coverOptions.findIndex(option => option.id === optionId);
  if (index < 0) return false;
  const [removed] = game.coverOptions.splice(index, 1);
  const wasActive = game.coverPath && removed.path === game.coverPath;
  if (removed.path && isInside(COVER_DIR, removed.path)) {
    try { fs.unlinkSync(removed.path); } catch {}
  }
  if (wasActive) {
    if (game.coverOptions.length) activateCoverOption(game, game.coverOptions[0]);
    else clearCover(game);
  }
  game.updatedAt = Date.now();
  return true;
}

const {
  COVER_TITLE_ART_HINT,
  COVER_BAD_IMAGE,
  COVER_CONTENT_HOSTS,
  coverHostOf,
  isCoverContentHost,
  isHighResTitleArt,
  extractSteamAppIds,
  extractPageImageUrls,
  isPageCoverImage,
} = coverPlanner;

function buildCoverQueries(game, evidence, options = {}) {
  return coverPlanner.buildCoverQueries(game, evidence, {
    ...options,
    normalizeText: normalizeSearchText,
  });
}

function imageRelevanceKeys(game, evidence) {
  return coverPlanner.imageRelevanceKeys(game, evidence, normalizeSearchText);
}

function isRelevantImage(result, keys) {
  return coverPlanner.isRelevantImage(result, keys, normalizeSearchText);
}

function isTrustedCoverHost(url) {
  return coverPlanner.isTrustedCoverHost(url, normalizeCoverSources(settings.coverSources));
}

function isTrustedTitleArtResult(result) {
  return coverPlanner.isTrustedTitleArtResult(result, normalizeCoverSources(settings.coverSources));
}

function deterministicCoverPages(game, pages) {
  return coverPlanner.deterministicCoverPages(game, pages, {
    sources: normalizeCoverSources(settings.coverSources),
    normalizeText: normalizeSearchText,
  });
}



function saveOnlineCover(game, image, credit) {
  const ext = image.ext || '.jpg';
  const target = path.join(COVER_DIR, game.id + '-cover' + ext);
  const old = game.coverPath;
  fs.writeFileSync(target, image.buffer);
  if (old && old !== target && isInside(COVER_DIR, old)) {
    try { fs.unlinkSync(old); } catch {}
  }
  setCover(game, target, 'custom', credit, { w: image.w, h: image.h });
  game.updatedAt = Date.now();
  saveGames();
}

// ---------------------------------------------------------------------------
// 扫描任务
// ---------------------------------------------------------------------------

const scanService = createScanService({
  monitoredRoots,
  isDirectory,
  discoverScanEntries,
  listRootFolders,
  detectScanEntries,
  detectGameUnits,
  collectDetectedCandidates,
  fetchVersionInfo,
  rescoreDetectedUnits,
  getGames: () => games,
  catalog,
  pathKey,
  findGameConflicts,
  knownAppFor,
  createGameFromInfo,
  setCover,
  refreshExistingGame,
  markMissingGames,
  prepareNewScanGame,
  settings,
  saveSettings,
  saveGames,
  enrichGames,
  effectiveApiKey,
  friendlyError,
  appendLog,
});
const startScan = scanService.startScan;

const fastScanService = createFastScanService({
  detectGame,
  getGames: () => games,
  pushGame: (game) => games.push(game),
  saveGames,
  catalog,
  knownAppFor,
  pathKey,
  getRoots: monitoredRoots,
  enrichGames,
  autoEnrich: () => !!(settings.autoEnrich && effectiveApiKey()),
  friendlyError,
  appendLog,
});

function normalizeBase(base) {
  let value = String(base || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(value)) value = 'https://' + value;
  return value;
}

const deepseekChat = createDeepSeekChat({
  getConfig: () => ({
    key: effectiveApiKey(),
    baseUrl: normalizeBase(settings.deepseek.baseUrl),
    model: settings.deepseek.model,
  }),
  friendlyError,
});
function friendlyError(err) {
  const message = err?.message || String(err);
  const code = err?.cause?.code || err?.code || '';
  const all = message + ' ' + code;
  if (/ENOTFOUND|EAI_AGAIN/i.test(all)) return '无法解析 DeepSeek 域名，请检查网络或 Base URL';
  if (/ECONNREFUSED/i.test(all)) return '连接被拒绝，请检查 API 地址和代理设置';
  if (/ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|timeout/i.test(all)) return '网络连接超时，请检查网络或代理';
  if (/certificate|SSL|TLS|self.signed/i.test(all)) return 'TLS 证书校验失败，请检查系统时间或代理';
  if (/ECONNRESET|EPIPE/i.test(all)) return '连接被重置，请检查网络或代理';
  if (/fetch failed/i.test(message)) return '无法连接 DeepSeek，请检查网络、代理或 Base URL';
  return message;
}

function modelsEndpoint(base) {
  return normalizeBase(base).replace(/\/chat\/completions$/i, '') + '/models';
}

async function testDeepSeek({ apiKey, baseUrl, model }) {
  const oldKey = settings.deepseek.apiKey;
  const oldBase = settings.deepseek.baseUrl;
  const oldModel = settings.deepseek.model;
  if (apiKey !== undefined && apiKey !== null && apiKey !== '') settings.deepseek.apiKey = String(apiKey).trim();
  if (baseUrl) settings.deepseek.baseUrl = String(baseUrl).trim();
  if (model) settings.deepseek.model = String(model).trim();
  const started = Date.now();
  try {
    const key = effectiveApiKey();
    if (!key) throw new AppError('请先填写 API Key', 400, 'NO_API_KEY');
    const base = normalizeBase(settings.deepseek.baseUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(modelsEndpoint(base), {
        headers: { 'Authorization': 'Bearer ' + key },
        signal: controller.signal
      });
      if (res.ok) {
        let models = [];
        try { const data = await res.json(); models = (data.data || []).map(m => m.id).filter(Boolean); } catch {}
        return { ok: true, latency: Date.now() - started, models, model: settings.deepseek.model, text: '连接成功' };
      }
      if (res.status === 401 || res.status === 403) {
        throw new AppError('API Key 无效或没有权限（' + res.status + '）', 401, 'AI_AUTH');
      }
      if (res.status !== 404 && res.status !== 405) {
        throw new AppError('连接失败（HTTP ' + res.status + '）', 502, 'AI_HTTP');
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err.name === 'AbortError') throw new AppError('连接超时', 504, 'AI_TIMEOUT');
      throw new AppError(friendlyError(err), 502, 'AI_NETWORK');
    } finally {
      clearTimeout(timer);
    }
    // 有些 OpenAI 兼容服务不提供 /models，退回到一次最小对话
    const content = await deepseekChat([{ role: 'user', content: '只回复 OK' }], { maxTokens: 4, timeout: 20000 });
    return { ok: true, latency: Date.now() - started, models: [], model: settings.deepseek.model, text: '连接成功（' + content.slice(0, 20) + '）' };
  } finally {
    settings.deepseek.apiKey = oldKey;
    settings.deepseek.baseUrl = oldBase;
    settings.deepseek.model = oldModel;
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[《》「」『』【】（）()\[\]{}<>〈〉,，.。!！?？:：;；、\/\\|·・'"“”‘’_\-—~～]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const collectWebEvidence = createEvidenceCollector({
  buildSearchQueries,
  vndbSearch,
  scoreVn,
  makeVndbEvidence,
  bingSearch,
});

const { evidenceSourceLabels, aiMessages, knowledgeMessages, parseAiJson } = aiPrompts;

const coverSearch = createCoverSearchService({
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
});
const { fetchOnlineCover, collectTavilyCoverCandidates } = coverSearch;


function applyAiResults(parsed, batch, sourceLabels = [], options = {}) {
  return aiPrompts.applyAiResults(parsed, batch, sourceLabels, {
    ...options,
    model: settings.deepseek.model,
    now: Date.now,
  });
}

function applyVndbFallback(game, evidence, sourceLabels = [], aiApplied = false) {
  return aiPrompts.applyVndbFallback(game, evidence, sourceLabels, aiApplied, {
    model: settings.deepseek.model,
    now: Date.now,
    normalizeText: normalizeSearchText,
  });
}


function enrichGames(list, job, options = {}) {
  return runEnrichGames(list, job, options, {
    hasApiKey: () => !!effectiveApiKey(),
    buildAiContext,
    collectWebEvidence,
    evidenceSourceLabels,
    aiMessages,
    deepseekChat,
    parseAiJson,
    applyAiResults,
    knowledgeMessages,
    applyVndbFallback,
    isFile,
    fetchOnlineCover,
    saveOnlineCover,
    appendLog,
    saveGames,
    friendlyError,
  });
}

function findGame(id) {
  return games.find(g => g.id === id) || null;
}

// ---------------------------------------------------------------------------
// 启动 / 资源管理器 / 对话框
// ---------------------------------------------------------------------------

function launchGame(game) {
  return launchService.launch(game);
}

async function listImages(game) {
  if (!isDirectory(game.folderPath)) return [];
  const out = [];
  async function walk(dir, depth, relDir) {
    let entries = [];
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (out.length >= 60) return;
      const abs = path.join(dir, e.name);
      const rel = relDir ? relDir + '/' + e.name : e.name;
      if (e.isDirectory()) {
        if (depth >= 2) continue;
        if (SKIP_DIR_RE.test(e.name)) continue;
        await walk(abs, depth + 1, rel);
      } else if (e.isFile()) {
        const ext = path.extname(e.name).toLowerCase();
        if (!IMAGE_EXT.has(ext)) continue;
        let stat = null;
        try { stat = await fsp.stat(abs); } catch {}
        if (!stat || stat.size < 30 * 1024 || stat.size > 30 * 1024 * 1024) continue;
        out.push({
          rel,
          name: e.name,
          size: stat.size,
          url: `/api/games/${game.id}/image?rel=${encodeURIComponent(rel)}`
        });
      }
    }
  }
  await walk(game.folderPath, 0, '');
  out.sort((a, b) => {
    const ac = /(cover|package|jacket|key|visual|title|main|poster|封面)/i.test(a.name) ? 1 : 0;
    const bc = /(cover|package|jacket|key|visual|title|main|poster|封面)/i.test(b.name) ? 1 : 0;
    return bc - ac || a.rel.localeCompare(b.rel);
  });
  return out;
}

// HTTP
// ---------------------------------------------------------------------------

async function handleApi(req, res, pathname, query) {
  const method = req.method.toUpperCase();

  if (method === 'GET' && pathname === '/api/ping') {
    return sendJson(res, 200, { ok: true, app: APP_NAME, version: APP_VERSION, pid: process.pid });
  }

  if (method === 'GET' && pathname === '/api/state') {
    return sendJson(res, 200, publicState());
  }

  if (await handleSettingsRoutes({
    req,
    res,
    method,
    pathname,
    settings,
    saveSettings,
    presentSettings: publicSettings,
    normalizeBase,
  })) return;

  if (method === 'POST' && pathname === '/api/settings/test') {
    const body = await readBody(req);
    const result = await testDeepSeek({
      apiKey: body.apiKey,
      baseUrl: body.baseUrl,
      model: body.model
    });
    return sendJson(res, 200, result);
  }

  if (await handleFastScanRoutes({
    req,
    res,
    method,
    pathname,
    fastScanService,
    getRoots: monitoredRoots,
    getAiJob: getDownloadAiJob,
  })) return;

  if (await handleScanRoutes({
    req,
    res,
    method,
    pathname,
    startScan,
    getActiveScan: () => scanService.getActiveScan(),
    scanSummary,
  })) return;

  if (await handleRootRoutes({
    req,
    res,
    method,
    pathname,
    query,
    settings,
    saveSettings,
    monitoredRoots,
    presentSettings: publicSettings,
    listRootFolders,
    games,
  })) return;

  if (await handleCollectionRoutes({
    req,
    res,
    method,
    pathname,
    collections,
    games,
    saveCollections,
    saveGames,
    presentCollections: publicCollections,
  })) return;

  if (await handleDownloadRoutes({
    req,
    res,
    method,
    pathname,
    getDownloads: () => downloads,
    setDownloads: (next) => {
      downloads = next;
      downloadEngine.setDownloads(next);
    },
    createDownloadTask,
    stopDownloadRuntime,
    saveDownloads,
    presentDownloads: publicDownloads,
    findAria2,
    findSevenZip,
    updateDownloadAggregate,
    taskLog,
    pumpDownloads,
    resolveDownloadConflict,
    retryExtract,
    openFolder,
  })) return;

  if (method === 'POST' && pathname === '/api/games') {
    const body = await readBody(req);
    const folderPath = path.resolve(String(body.path || '').trim());
    if (!isDirectory(folderPath)) throw new AppError('目录不存在：' + folderPath, 400, 'FOLDER_NOT_FOUND');
    const { created, skipped } = await addLocalGames({
      folderPath,
      overwrite: !!body.overwrite,
      detectUnits: detectGameUnits,
      findConflicts: (info) => findGameConflicts(info),
      removeConflicts: removeConflictingGames,
      getGames: () => games,
      pushGame: (game) => games.push(game),
      catalog,
      knownAppFor,
      setCover,
      saveGames,
      autoEnrich: settings.autoEnrich,
      hasApiKey: !!effectiveApiKey(),
      enrichGames,
      friendlyError,
    });
    return sendJson(res, 200, {
      ok: true,
      game: publicGame(created[0]),
      games: created.map(publicGame),
      skipped,
    });
  }

  if (await handleGameRoutes({
    req,
    res,
    method,
    pathname,
    getGames: () => games,
    setGames: (next) => { games = next; },
    findGame,
    setDefaultMembership,
    saveCollections,
    saveGames,
    presentGame: publicGame,
    presentCollections: publicCollections,
    removeGameFromCollections,
    running,
    launchGame,
  })) return;

  if (await handleGameExtraRoutes({
    req,
    res,
    method,
    pathname,
    query,
    findGame,
    publicGame,
    saveGames,
    appendLog,
    buildAiContext,
    collectWebEvidence,
    fetchOnlineCover,
    saveOnlineCover,
    effectiveTavilyKey,
    collectTavilyCoverCandidates,
    clearNetworkCoverOptions,
    addCoverOption,
    activateCoverOption,
    removeCoverOption,
    clearCover,
    serveFile,
    imageDimensions,
    coverHashBuffer,
    IMAGE_EXT,
    listImages,
    enrichGames,
    effectiveApiKey,
    detectGame,
    chooseEntry,
    catalog,
    revealFile,
    openFolder,
  })) return;

  if (method === 'POST' && pathname === '/api/dialog/folder') {
    const body = await readBody(req);
    const selected = await chooseFolder(body.title || '选择文件夹', body.initialDir);
    return sendJson(res, 200, { ok: true, path: selected || null, cancelled: !selected });
  }

  if (method === 'POST' && pathname === '/api/dialog/folders') {
    const body = await readBody(req);
    const paths = await chooseFolders(body.title || '选择游戏文件夹（可多选）');
    return sendJson(res, 200, { ok: true, paths, cancelled: paths.length === 0 });
  }

  if (method === 'POST' && pathname === '/api/dialog/image') {
    const body = await readBody(req);
    const selected = await chooseFile(body.title || '选择封面图片', '图片 (*.jpg;*.jpeg;*.png;*.webp;*.bmp)|*.jpg;*.jpeg;*.png;*.webp;*.bmp|所有文件 (*.*)|*.*', body.initialDir);
    return sendJson(res, 200, { ok: true, path: selected || null, cancelled: !selected });
  }

  if (method === 'POST' && pathname === '/api/dialog/exe') {
    const body = await readBody(req);
    const selected = await chooseFile(body.title || '选择启动文件', '可执行文件 (*.exe;*.bat;*.cmd;*.lnk)|*.exe;*.bat;*.cmd;*.lnk|所有文件 (*.*)|*.*', body.initialDir);
    return sendJson(res, 200, { ok: true, path: selected || null, cancelled: !selected });
  }

  if (method === 'POST' && pathname === '/api/open-data') {
    openFolder(DATA_DIR);
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/shutdown') {
    sendJson(res, 200, { ok: true });
    setTimeout(() => {
      const rt = readJsonSync(RUNTIME_FILE, null);
      if (rt && rt.pid === process.pid) {
        try { fs.unlinkSync(RUNTIME_FILE); } catch {}
      }
      appendLog('收到退出请求，服务停止');
      process.exit(0);
    }, 300);
    return;
  }

  throw new AppError('接口不存在', 404, 'NOT_FOUND');
}

const handleRequest = createRequestHandler({
  publicDir: PUBLIC_DIR,
  handleApi,
  originAllowed,
  appendLog,
});

// 浏览器 / 启动
// ---------------------------------------------------------------------------

async function pingServer(port, timeout = 700) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const res = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json();
    return data && data.app === APP_NAME;
  } catch {
    return false;
  }
}

function findBrowser() {
  if (!IS_WIN) return null;
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ];
  return candidates.find(p => safeExists(p)) || null;
}

function openAppWindow(port) {
  const browser = findBrowser();
  const url = `http://127.0.0.1:${port}/`;
  if (!browser) {
    if (IS_WIN) {
      const child = spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true });
      child.unref();
    }
    return;
  }
  const args = [
    `--app=${url}`,
    '--window-size=1600,1000',
    '--window-position=160,40',
    `--user-data-dir=${path.join(DATA_DIR, 'browser-profile')}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-crash-restore-bubble',
    '--disable-sync',
    '--disable-features=TranslateUI',
    '--disable-background-networking',
    '--disable-component-update'
  ];
  const child = spawn(browser, args, { detached: true, stdio: 'ignore', windowsHide: false });
  child.on('error', err => appendLog('打开浏览器失败：' + err.message));
  child.unref();
}

function getFreePort(start) {
  return new Promise((resolve, reject) => {
    let port = start;
    let attempts = 0;
    const tryPort = () => {
      if (attempts++ > 40) return reject(new Error('没有可用端口'));
      const server = net.createServer();
      server.once('error', () => { port++; tryPort(); });
      server.once('listening', () => server.close(() => resolve(port)));
      server.listen(port, '127.0.0.1');
    };
    tryPort();
  });
}

async function main() {
  ensureDirs();
  setTimeout(() => { try { pumpDownloads(); } catch {} }, 1200);
  setInterval(() => {
    let changed = false;
    for (const task of downloads) {
      if (task.status !== 'downloading') continue;
      if (Date.now() - (task.updatedAt || 0) < 60000) continue;
      const link = currentDownloadLink(task);
      if (link) link.status = 'paused';
      task.status = 'paused';
      task.speed = 0;
      task.eta = 0;
      task.error = '';
      stopDownloadRuntime(task);
      taskLog(task, '超过 60 秒没有进度，已自动暂停；可点继续从断点恢复');
      changed = true;
    }
    if (changed) {
      saveDownloads();
      pumpDownloads();
    }
  }, 10000);
  appendLog(`${APP_NAME} v${APP_VERSION} 启动，Node ${process.version}`);

  if (!process.argv.includes('--no-reuse')) {
    const rt = readJsonSync(RUNTIME_FILE, null);
    if (rt && rt.port && await pingServer(rt.port)) {
      appendLog(`已有实例运行在 ${rt.port}，打开窗口`);
      if (OPEN_BROWSER) openAppWindow(rt.port);
      return;
    }
  }

  const port = PORT_FLAG ? Number(PORT_FLAG) : await getFreePort(47810);
  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch(err => {
      appendLog('未捕获错误：' + (err.stack || err.message));
      if (!res.headersSent) sendJson(res, 500, { error: '服务器内部错误', code: 'INTERNAL' });
    });
  });
  server.on('clientError', (err, socket) => {
    appendLog('HTTP 客户端错误：' + (err.message || err));
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
  });
  server.on('error', err => {
    appendLog('服务监听失败：' + (err.stack || err.message));
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}/`;
    appendLog(`服务已启动：${url}`);
    writeJsonAtomic(RUNTIME_FILE, { port, pid: process.pid, startedAt: Date.now() });
    if (OPEN_BROWSER) setTimeout(() => openAppWindow(port), 250);
  });

  const shutdown = () => {
    downloadEngine.killAllProcesses();
    const rt = readJsonSync(RUNTIME_FILE, null);
    if (rt && rt.pid === process.pid) {
      try { fs.unlinkSync(RUNTIME_FILE); } catch {}
    }
    appendLog('服务已停止');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('uncaughtException', err => appendLog('未捕获异常：' + (err.stack || err.message)));
  process.on('unhandledRejection', err => appendLog('未处理的 Promise：' + (err?.stack || err)));
}

main().catch(err => {
  console.error(err);
  appendLog('启动失败：' + (err.stack || err.message));
  process.exit(1);
});

