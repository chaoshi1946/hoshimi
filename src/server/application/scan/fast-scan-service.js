'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { AppError } = require('../../shared/errors');
const { createGameFromInfo } = require('../../domain/game/factory');

const APP_PATH = /(?:^|[\\/])(program files(?:[^\\/]*)?|programdata|program data|windows|winnt|appdata|system volume information|\$recycle\.bin|code|web server)(?:[\\/]|$)/i;
const JUNK_DIR = /^(windows|program files(?: \(x86\))?|programdata|appdata|system volume information|\$recycle\.bin|node_modules|\.git|\.svn|\.hg|\.venv|venv|__pycache__|microsoft|microsoft\.net|google|chrome|chromium|edge|mozilla|firefox|nvidia|intel|amd|drivers?|windowsapps|packages|temp|tmp|cache|caches|logs?|crashdumps?|backups?|recovery|system32|syswow64|winsxs|installer|dist|build|target|obj|coverage|__tests__)$/i;
const KNOWN_APP_DIR = /^(steam|steamapps|epic games|gog galaxy|battle\.net|origin|ea app|ubisoft connect|wegame|chrome|edge|firefox|discord|telegram|wechat|weixin|qq|office|microsoft office|visual studio|vscode|android studio|python|java|jdk|nodejs)$/i;
const GAME_DATA_EXT = new Set(['.xp3', '.arc', '.rpa', '.rpy', '.rpyc', '.pck', '.pak', '.rgss3a', '.rgssad', '.dat', '.ks', '.scn', '.pfs', '.hfa', '.noa', '.bundle', '.assets', '.cpk']);
const GAME_HINT = /(galgame|game|游戏|遊戲|ゲーム|visual|novel|adv|rpg|合集|collection|steamapps|汉化|中文|日文|fd|fan ?disc|append|patch|ディスク|ソフト)/i;
const CONTAINER_DIR = /^(galgame|galgames|game|games|游戏|遊戲|ゲーム|合集|collection|collections|library|visual ?novels?|vn|eroge|ノベル|ソフト|install|downloads?)$/i;
const STRUCTURAL_DIR = /^(bin|bin32|bin64|data|savedata|save|scenario|bgm|sound|voice|images?|scripts?|system|engine|win32|win64|x64|x86)$/i;
const TECHNICAL_NAME = /^(bin|bin32|bin64|data|savedata|save|scenario|bgm|sound|voice|images?|scripts?|system|engine|win32|win64|x64|x86|utils?|tools?|plugins?|assets?|resources?|content|common|steamapps|steamlibrary|cache|temp|logs?|config|settings|runtime|redist|crash|updates?|installer|setup|unins\d*|launcher|client|www|profile|thirdparty|binaries)$/i;
const UTILITY_EXE = /^(unins\d*|uninstall|setup|install|update|updater|patch|config|settings|launcher|launch|crash|report|register|regsvr|dxsetup|vcredist|directx|7z|aria2|steam|epic|battle|origin|ea|uplay|ubisoft|discord|chrome|firefox|edge|msedge|notepad|taskmgr|cmd|powershell|python|java|node)\.(exe|bat|cmd)$/i;

function createFastScanService({
  detectGame,
  getGames,
  pushGame,
  saveGames,
  catalog,
  knownAppFor,
  pathKey,
  getRoots,
  enrichGames,
  autoEnrich,
  friendlyError,
  appendLog,
  concurrency = 4,
}) {
  let active = null;
  const aiJobs = new Map();

  function isInsidePath(parent, child) {
    const rel = path.relative(parent, child);
    return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  }

  function isCoveredByExistingGame(job, dir) {
    if (!job || !dir) return false;
    const currentKey = job.currentRoot ? pathKey(job.currentRoot) : '';
    return getGames().some((game) => {
      if (!game.folderPath) return false;
      const key = pathKey(game.folderPath);
      if (key === currentKey) return false;
      return key === pathKey(dir) || isInsidePath(game.folderPath, dir);
    });
  }
  function shouldSkipManagedRoot(job, dir) {
    if (!job || !dir) return false;
    const currentKey = job.currentRoot ? pathKey(job.currentRoot) : '';
    let roots = [];
    try { roots = typeof getRoots === 'function' ? getRoots() : []; } catch { roots = []; }
    return roots.some((root) => {
      if (pathKey(root) === currentKey) return false;
      return pathKey(root) === pathKey(dir) || isInsidePath(root, dir);
    });
  }

  const CONFIDENCE_ORDER = { high: 0, suspect: 1, low: 2, existing: 3 };

  function sortCandidates(job) {
    if (!job || !Array.isArray(job.candidates)) return;
    job.candidates.sort((a, b) => {
      const rankA = a.imported ? 4 : (CONFIDENCE_ORDER[a.confidence] ?? 5);
      const rankB = b.imported ? 4 : (CONFIDENCE_ORDER[b.confidence] ?? 5);
      if (rankA !== rankB) return rankA - rankB;
      const scoreDiff = (Number(b.score) || 0) - (Number(a.score) || 0);
      if (scoreDiff) return scoreDiff;
      return String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hans-CN');
    });
  }
  function isGameLikeName(name) {
    const value = String(name || '').trim();
    if (!value || value.startsWith('.')) return false;
    if (CONTAINER_DIR.test(value) || TECHNICAL_NAME.test(value)) return false;
    if (/^v?\d+(?:[._-]\d+)+$/i.test(value) || /^\d+$/.test(value)) return false;
    if (/^(build|version|ver)\d*[._-]?\d*$/i.test(value)) return false;
    if (/(?:^|[._\s-])(data|bin|win(?:32|64)|x(?:64|86)|utils?|tools?|engine|plugins?|assets?|resources?|content|common|cache|temp|logs?|save(?:data)?|config|settings|runtime|redist|crash|updates?|installer|setup|unins\d*|launcher|client|www|profile|thirdparty|binaries)(?:$|[._\s-])/i.test(value)) return false;
    if (/[\u4e00-\u9fff]/.test(value)) return value.replace(/\s/g, '').length >= 2;
    if (/[A-Za-z]/.test(value)) {
      const words = value.split(/[\s._-]+/).filter(Boolean);
      if (!words.length) return false;
      if (words.length === 1 && words[0].length < 3) return false;
      return true;
    }
    return false;
  }

  function resolveOutermostGameDir(dir, scanRoot, includeRoot = false) {
    if (!dir || !scanRoot) return null;
    if (isGameLikeName(path.basename(dir))) return dir;
    const rootKey = pathKey(scanRoot);
    let current = dir;
    for (let i = 0; i < 8; i++) {
      if (pathKey(current) === rootKey) return includeRoot && isGameLikeName(path.basename(current)) ? current : null;
      const parent = path.dirname(current);
      if (parent === current) return null;
      if (pathKey(parent) !== rootKey && !isInsidePath(scanRoot, parent)) return null;
      if (pathKey(parent) === rootKey) return includeRoot && isGameLikeName(path.basename(parent)) ? parent : null;
      if (isGameLikeName(path.basename(parent))) return parent;
      current = parent;
    }
    return null;
  }
  function normalizeIndexLabel(value) {
    let text = String(value || '').toLowerCase().trim();
    text = text.replace(/(?:[\s._-]*(?:copy|副本|备份))+$/i, '');
    text = text.replace(/[-_ ]\d+$/, '');
    return text.replace(/[\s._\-()（）\[\]【】·.,:：]+/g, '');
  }

  function findDuplicateGame(info, folderPath) {
    const folderName = normalizeIndexLabel(info.folderName);
    const candidateEntry = path.basename((info.candidates || [])[0]?.path || '').toLowerCase();
    for (const game of getGames()) {
      if (!game.folderPath || pathKey(game.folderPath) === pathKey(folderPath)) continue;
      const existingFolder = normalizeIndexLabel(game.folderName);
      const existingEntry = path.basename(String(game.entry || '').replace(/\\/g, '/')).toLowerCase();
      if (folderName && existingFolder && folderName === existingFolder) return game;
      if (candidateEntry && existingEntry && candidateEntry === existingEntry) {
        const names = new Set([
          normalizeIndexLabel(game.name),
          normalizeIndexLabel(game.originalTitle),
          normalizeIndexLabel(game.folderName),
        ].filter(Boolean));
        const candidateNames = new Set([
          normalizeIndexLabel(info.folderName),
          normalizeIndexLabel(info.catalogName),
        ].filter(Boolean));
        if ([...candidateNames].some(name => names.has(name))) return game;
      }
    }
    return null;
  }
  async function prepareRoot(job, root) {
    job.currentRoot = root;
    try {
      const info = await inspectDirect(root);
      const childCount = (info.dirs || []).length;
      job.rootInclude = !!info.candidate ||
        (childCount <= 2 && isGameLikeName(path.basename(root)) && !CONTAINER_DIR.test(path.basename(root)));
    } catch {
      job.rootInclude = false;
    }
  }

  function publicJob(job) {
    sortCandidates(job);
    if (!job) return { id: '', status: 'idle', phase: 'idle', scanned: 0, created: 0, skipped: 0, checkedGames: 0, missingFolders: 0, missingEntries: 0, current: '', logs: [], results: [] };
    return {
      id: job.id,
      mode: job.mode || 'import',
      status: job.status,
      phase: job.phase,
      scanned: job.scanned,
      created: job.createdCount,
      skipped: job.skippedCount,
      current: job.current,
      total: Number(job.total) || 0,
      done: Number(job.done) || 0,
      checkedGames: Number(job.checkedGames) || 0,
      missingFolders: Number(job.missingFolders) || 0,
      missingEntries: Number(job.missingEntries) || 0,
      progress: job.total ? Math.min(100, Math.round((Number(job.done) || 0) / job.total * 100)) : 0,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt || null,
      error: job.error || '',
      logs: job.logs.slice(-20),
      results: job.results.slice(-100),
      candidates: (job.candidates || []).slice(0, 500),
    };
  }

  function log(job, message) {
    job.logs.push({ t: Date.now(), m: message });
    if (job.logs.length > 80) job.logs.shift();
    appendLog('[fast-scan] ' + message);
  }

  async function inspectDirect(dir) {
    let entries = [];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return { prune: true, candidate: false };
    }
    const dirs = entries.filter(entry => entry.isDirectory()).map(entry => entry.name);
    const files = entries.filter(entry => entry.isFile()).map(entry => entry.name);
    const lower = files.map(name => name.toLowerCase());
    const hasNodeModules = dirs.some(name => /^node_modules$/i.test(name));
    const hasPackage = lower.includes('package.json');
    const hasExe = files.some(name => /\.(exe|bat|cmd|lnk)$/i.test(name));
    const gameExe = files.some(name => /\.(exe|bat|cmd|lnk)$/i.test(name) && !UTILITY_EXE.test(name));
    const dataFile = files.some(name => GAME_DATA_EXT.has(path.extname(name).toLowerCase()));
    const dataDir = dirs.some(name => /^(data|game|savedata|save|scenario|bgm|sound|voice|images?|scripts?|system)$/i.test(name));
    const launcher = files.some(name => /\.lnk$/i.test(name));
    const readme = files.some(name => /^(readme|说明|安装说明|启动说明|游戏说明|how ?to|manual)/i.test(name));
    const uninstaller = files.some(name => /(uninstall|卸载|uninst|unins)/i.test(name));
    const engineRoot = dirs.some(name => /^engine$/i.test(name)) && dirs.some(name => /^(content|binaries|uagame|.*game)$/i.test(name));
    const engineExe = files.some(name => /^(game|start|launch|play|nw|renpy|siglus|bgi|adv|opening|sakura|scene|system)\.(exe|bat|cmd)$/i.test(name));
    let nestedExe = false;
    for (const sub of dirs.filter(name => /^(bin|bin32|bin64|game|engine|win32|win64|x64|x86)$/i.test(name)).slice(0, 6)) {
      try {
        const subEntries = await fsp.readdir(path.join(dir, sub), { withFileTypes: true });
        if (subEntries.some(entry => entry.isFile() && /\.(exe|bat|cmd|lnk)$/i.test(entry.name) && !UTILITY_EXE.test(entry.name))) {
          nestedExe = true;
          break;
        }
      } catch {}
    }
    const nestedGameData = dataDir && await (async () => {
      for (const sub of dirs.filter(name => /^(data|game|savedata|save|scenario|bgm|sound|voice|images?|scripts?|system)$/i.test(name)).slice(0, 4)) {
        try {
          const subEntries = await fsp.readdir(path.join(dir, sub), { withFileTypes: true });
          if (subEntries.some(entry => entry.isFile() && GAME_DATA_EXT.has(path.extname(entry.name).toLowerCase()))) return true;
        } catch {}
      }
      return false;
    })();
    const unityGame = files.some(name => /^UnityPlayer\.dll$/i.test(name)) && dirs.some(name => /_data$/i.test(name));
    const candidate = dataFile || nestedGameData || engineRoot || unityGame || engineExe || launcher;
    const prune = (hasNodeModules && hasPackage && !gameExe && !dataFile) ||
      (hasPackage && /(^|\\|\/)(src|app|build|dist)$/i.test(dir) && !gameExe && !dataFile) ||
      (hasExe && !gameExe && !dataFile && !dataDir);
    return { prune, candidate, hasExe, gameExe, dataFile, dataDir, launcher, readme, uninstaller, engineRoot, engineExe, nestedExe, files, dirs };
  }

  function scoreCandidate(info, direct) {
    const entry = (info.candidates || [])[0] || null;
    let score = 0;
    const signals = [];
    if (direct.dataFile) { score += 5; signals.push('游戏数据文件'); }
    if (info.hasGameData) { score += 4; signals.push('游戏数据'); }
    if (direct.dataDir) { score += 2; signals.push('数据目录'); }
    if (direct.gameExe) { score += 2; signals.push('可执行启动器'); }
    if (direct.engineExe) { score += 2; signals.push('常见游戏启动名'); }
    if (direct.nestedExe) { score += 2; signals.push('启动器位于子目录'); }
    if (direct.uninstaller) { score += 3; signals.push('安装卸载信息'); }
    if (direct.engineRoot) { score += 2; signals.push('引擎目录结构'); }
    if (direct.launcher) { score += 1; signals.push('快捷方式'); }
    if (direct.readme) { score += 1; signals.push('说明文件'); }
    if (entry && Number(entry.score) >= 20) { score += 2; signals.push('入口评分高'); }
    const strict = score >= 4 && (direct.dataFile || info.hasGameData || direct.dataDir || direct.engineExe || direct.nestedExe || direct.uninstaller || direct.engineRoot || (entry && Number(entry.score) >= 20));
    return {
      score,
      strict,
      level: strict ? 'high' : (score >= 2 ? 'suspect' : 'low'),
      signals,
      entry: entry?.path || '',
      entryScore: entry ? Number(entry.score) || 0 : 0,
    };
  }

  async function importDirectory(job, dir) {
    if (job.createdCount >= 200) return false;
    if (getGames().some(game => game.folderPath && pathKey(game.folderPath) === pathKey(dir))) {
      job.skippedCount++;
      job.results.push({ path: dir, name: path.basename(dir), status: 'exists' });
      return false;
    }
    let info;
    try {
      info = await detectGame(dir, { withMeta: false });
    } catch (error) {
      log(job, `读取失败 ${dir}: ${error.message}`);
      return false;
    }
    if (!(info.candidates || []).length && !info.hasGameData) {
      job.skippedCount++;
      return false;
    }
    const catalogEntry = (catalog.games || {})[info.folderName] || null;
    const game = createGameFromInfo(info, {
      catalogEntry,
      known: knownAppFor(info),
      now: Date.now,
    });
    game.source = 'scan';
    game.lowConfidence = info.lowConfidence;
    pushGame(game);
    job.createdCount++;
    job.results.push({ path: dir, name: game.name, status: 'created', gameId: game.id });
    log(job, `导入「${game.name}」${game.entry ? '' : '（无启动器）'}`);
    if (job.createdCount % 5 === 0) saveGames();
    return true;
  }

  async function previewDirectory(job, dir, direct, { kind = 'fuzzy', explicit = false, includeExisting = false } = {}) {
    if ((job.candidates || []).length >= 500) return false;
    if ((job.candidates || []).some(item => pathKey(item.path) === pathKey(dir))) return false;
    const pathExisting = getGames().some(game => game.folderPath && pathKey(game.folderPath) === pathKey(dir));
    if (pathExisting) {
      const existingGame = getGames().find(game => game.folderPath && pathKey(game.folderPath) === pathKey(dir));
      if (existingGame && !existingGame.entry) {
        const nestedEntry = await findNestedEntry(dir, existingGame.folderName || existingGame.name);
        if (nestedEntry) {
          existingGame.entry = nestedEntry;
          existingGame.updatedAt = Date.now();
          saveGames();
          log(job, `已补启动入口「${existingGame.name}」：${nestedEntry}`);
        }
      }
    }
    if (pathExisting && !includeExisting) {
      job.skippedCount++;
      job.results.push({ path: dir, name: path.basename(dir), status: 'exists' });
      return true;
    }
    let info;
    try {
      info = await detectGame(dir, { withMeta: false });
    } catch (error) {
      log(job, `读取失败 ${dir}: ${error.message}`);
      return false;
    }
    if (kind === 'fuzzy' && !(info.candidates || []).length && !info.hasGameData) {
      job.skippedCount++;
      return false;
    }
    const duplicate = pathExisting ? null : findDuplicateGame(info, dir);
    const existing = pathExisting || !!duplicate;
    if (existing && !includeExisting) {
      job.skippedCount++;
      job.results.push({ path: dir, name: path.basename(dir), status: 'exists' });
      return true;
    }
    const scored = scoreCandidate(info, direct);
    const directGameLike = direct.dataFile || direct.engineExe || (direct.gameExe && direct.dataDir) || direct.launcher || direct.uninstaller || direct.engineRoot || (direct.nestedExe && (direct.dataDir || direct.dataFile || direct.readme));
    const gameLike = kind === 'fuzzy' ? (scored.strict || directGameLike || !!info.hasGameData) : directGameLike;
    const forceNoEntry = !gameLike;
    let entryPath = scored.entry || info.entry || '';
    if (entryPath && /(unins|uninstall|卸载|setup|install|updater|crash|report|helper|ace-|sguard|anti.?cheat)/i.test(path.basename(entryPath))) entryPath = '';
    if (!entryPath && !forceNoEntry && (direct.uninstaller || direct.engineRoot || direct.nestedExe)) {
      entryPath = await findNestedEntry(dir, info.folderName) || '';
    }
    const hasEntry = !forceNoEntry && !!entryPath;
    const confidence = existing ? 'existing' : (hasEntry ? 'high' : (scored.level === 'low' ? 'low' : 'suspect'));
    const selected = !existing && (explicit || confidence === 'high');
    if (kind === 'fuzzy' && (!hasEntry || confidence !== 'high')) {
      job.skippedCount++;
      log(job, `跳过非游戏候选「${info.folderName || path.basename(dir)}」`);
      return false;
    }
    const candidate = {
      id: 'fc_' + String(++job.candidateSeq),
      path: dir,
      name: info.folderName || path.basename(dir),
      entry: hasEntry ? entryPath : '',
      entryScore: scored.entryScore,
      score: scored.score,
      kind,
      confidence,
      strict: scored.strict,
      selected,
      hasEntry,
      forceNoEntry,
      signals: scored.signals,
      existing,
      duplicateOf: duplicate?.name || '',
      imported: false,
    };
    job.candidates.push(candidate);
    job.results.push({ path: dir, name: candidate.name, status: existing ? 'exists' : 'candidate', confidence: candidate.confidence });
    log(job, existing
      ? `已在库「${candidate.name}」`
      : `待确认「${candidate.name}」${candidate.hasEntry ? '' : ' · 无启动器'}${candidate.strict ? ' · 高置信' : ' · 低置信'}`);
    return true;
  }

  async function previewSingle(job, dir) {
    job.total = 1;
    job.current = dir;
    const direct = await inspectDirect(dir);
    await previewDirectory(job, dir, direct, { kind: 'single', explicit: true, includeExisting: true });
    job.done = 1;
  }

  async function previewClearRoot(job, root) {
    let children = [];
    try {
      children = (await fsp.readdir(root, { withFileTypes: true }))
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .filter(name => !name.startsWith('.') && !JUNK_DIR.test(name));
    } catch (error) {
      log(job, `无法读取主目录 ${root}: ${error.message}`);
      return;
    }
    job.total += children.length;
    for (const child of children) {
      if (job.cancelled) return;
      const childPath = path.join(root, child);
      job.current = childPath;
      if (shouldSkipManagedRoot(job, childPath)) {
        job.done++;
        log(job, `跳过已有主库 ${childPath}`);
        continue;
      }
      const direct = await inspectDirect(childPath);
      await previewDirectory(job, childPath, direct, { kind: 'clear', includeExisting: true });
      job.done++;
    }
  }
  async function hasGameLikeChildren(dir) {
    let entries = [];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return false;
    }
    const children = entries.filter(entry => entry.isDirectory()).map(entry => entry.name)
      .filter(name => !JUNK_DIR.test(name)).slice(0, 24);
    for (const child of children) {
      const direct = await inspectDirect(path.join(dir, child));
      if (direct.gameExe || direct.launcher || (direct.dataFile && !/^(data|game|savedata|save|scenario|bgm|sound|voice|images?|scripts?|system)$/i.test(child))) return true;
    }
    return false;
  }
  async function findNestedEntry(root, gameName = '') {
    const queue = [{ dir: root, depth: 0 }];
    const skipDirs = /^(engine|_commonredist|directx|dotnet|vcredist|redist|anticheatexpert|anti.?cheat|crashsight\w*|sguard\w*|tenprotect|qbblinktrial|logs?|cache|caches|temp|saved|save|config|plugins?)$/i;
    const utility = /(unins|uninstall|卸载|setup|installer|install|update|updater|crash|report|bug|gpu|dx|vcredist|redist|ace-|sguard|helper|service|assistant|browser|config|settings)/i;
    const normalizedGame = String(gameName || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
    let best = null;
    let bestScore = -Infinity;
    let dirsSeen = 0;
    while (queue.length && dirsSeen < 120) {
      const { dir, depth } = queue.shift();
      dirsSeen++;
      let entries = [];
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (depth >= 4 || skipDirs.test(entry.name) || entry.name.startsWith('.')) continue;
          queue.push({ dir: path.join(dir, entry.name), depth: depth + 1 });
          continue;
        }
        if (!entry.isFile() || !/\.exe$/i.test(entry.name) || utility.test(entry.name)) continue;
        const rel = path.relative(root, path.join(dir, entry.name)).replace(/\\/g, '/');
        let score = 0;
        if (/(binaries|bin64|win64|game|engine)/i.test(rel)) score += 4;
        if (/(game|start|launch|play|client)/i.test(entry.name)) score += 5;
        if (/uagame|arena|breakout/i.test(entry.name + rel)) score += 3;
        if (normalizedGame && normalizedGame.includes(entry.name.toLowerCase().replace(/\.exe$/, ''))) score += 2;
        if (/launcher/i.test(rel)) score -= 3;
        if (score > bestScore) {
          bestScore = score;
          best = rel;
        }
      }
    }
    return best;
  }
  async function childGameDirs(dir) {
    let entries = [];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    const children = entries.filter(entry => entry.isDirectory()).map(entry => entry.name)
      .filter(name => !name.startsWith('.') && !JUNK_DIR.test(name) && !STRUCTURAL_DIR.test(name) && isGameLikeName(name))
      .slice(0, 24);
    const found = [];
    for (const child of children) {
      const childPath = path.join(dir, child);
      const direct = await inspectDirect(childPath);
      if (direct.candidate && isGameLikeName(child)) found.push(childPath);
    }
    return found;
  }

  async function isLauncherContainer(dir, info) {
    const children = await childGameDirs(dir);
    if (!children.length) return false;
    const base = path.basename(dir);
    const outerLooksGame = info.dataFile ||
      (info.gameExe && (info.readme || info.dataDir)) ||
      info.engineExe;
    if (outerLooksGame && children.length < 2) return false;
    if (children.length >= 2 && !info.dataFile) return true;
    if (!isGameLikeName(base)) return true;
    const names = (info.files || []).map(name => name.toLowerCase());
    const launcherOnly = names.some(name => /^(launcher|launch|start|启动器|startup|play)\.(exe|bat|cmd)$/i.test(name));
    return launcherOnly && !info.dataFile;
  }
  async function processCandidate(job, dir, direct) {
    if (job.preview) return previewDirectory(job, dir, direct);
    return importDirectory(job, dir);
  }

  function publicAiJob(job) {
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

  function createAiJob(games) {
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
    aiJobs.set(job.id, job);
    while (aiJobs.size > 20) aiJobs.delete(aiJobs.keys().next().value);
    return job;
  }

  function getAiJob(id) {
    return publicAiJob(aiJobs.get(String(id || '')));
  }
  async function importSelected(ids) {
    if (!active || !active.preview) throw new AppError('没有可确认的扫描结果', 400, 'NO_PREVIEW');
    if (active.status === 'running') throw new AppError('扫描还没完成', 409, 'SCAN_RUNNING');
    const selected = new Set((Array.isArray(ids) ? ids : []).map(String));
    const created = [];
    const createdGames = [];
    for (const candidate of active.candidates || []) {
      if (!selected.has(candidate.id) || candidate.imported) continue;
      if (candidate.existing) {
        candidate.imported = true;
        continue;
      }
      if (getGames().some(game => game.folderPath && pathKey(game.folderPath) === pathKey(candidate.path))) {
        candidate.imported = true;
        candidate.existing = true;
        continue;
      }
      let info;
      try {
        info = await detectGame(candidate.path, { withMeta: false });
      } catch (error) {
        log(active, `导入「${candidate.name}」失败：${error.message}`);
        active.results.push({ path: candidate.path, name: candidate.name, status: 'error', error: error.message });
        continue;
      }
      if (!info) continue;
      if (candidate.kind === 'fuzzy' && !(info.candidates || []).length && !info.hasGameData) continue;
      try {
        const catalogEntry = (catalog.games || {})[info.folderName] || null;
        const game = createGameFromInfo(info, {
          catalogEntry,
          known: knownAppFor(info),
          now: Date.now,
        });
        game.source = 'scan';
        game.lowConfidence = info.lowConfidence;
        if (candidate.forceNoEntry) game.entry = '';
        pushGame(game);
        createdGames.push(game);
        candidate.imported = true;
        active.createdCount++;
        created.push({ id: game.id, name: game.name });
        active.results.push({ path: candidate.path, name: game.name, status: 'created', gameId: game.id });
        log(active, `确认导入「${game.name}」${game.entry ? '' : '（无启动器）'}`);
      } catch (error) {
        log(active, `导入「${candidate.name}」失败：${error.message}`);
      }
    }
    if (created.length) saveGames();
    let enriching = false;
    let aiJobId = '';
    if (createdGames.length && typeof autoEnrich === 'function' && autoEnrich() && typeof enrichGames === 'function') {
      enriching = true;
      const aiJob = createAiJob(createdGames);
      aiJobId = aiJob.id;
      log(active, `开始 AI 补全 ${createdGames.length} 个游戏`);
      enrichGames(createdGames, aiJob).then(() => {
        aiJob.failed = createdGames.filter(game => game.aiError).length;
        aiJob.aiDone = aiJob.aiDone || createdGames.length;
        aiJob.status = aiJob.failed === createdGames.length ? 'error' : 'done';
        aiJob.error = aiJob.failed === createdGames.length
          ? (createdGames.find(game => game.aiError)?.aiError || 'AI 补全失败')
          : '';
        aiJob.finishedAt = Date.now();
      }).catch((error) => {
        const message = typeof friendlyError === 'function' ? friendlyError(error) : String(error?.message || error);
        for (const game of createdGames) {
          if (!game.aiError) game.aiError = message;
        }
        saveGames();
        aiJob.status = 'error';
        aiJob.error = message;
        aiJob.failed = createdGames.length;
        aiJob.finishedAt = Date.now();
        log(active, 'AI 补全失败：' + message);
      });
    }
    return { created, createdCount: active.createdCount, enriching, aiJobId, scan: publicJob(active) };
  }
  async function walk(job, dir, depth, budget) {
    if (job.cancelled || job.createdCount >= 200 || job.scanned >= 1500) return;
    const base = path.basename(dir);
    if (APP_PATH.test(dir)) return;
    if (depth > 0 && (JUNK_DIR.test(base) || KNOWN_APP_DIR.test(base))) return;
    if (depth > 0 && shouldSkipManagedRoot(job, dir)) {
      log(job, `跳过已有主库 ${dir}`);
      return;
    }
    if (depth > 0 && isCoveredByExistingGame(job, dir)) {
      log(job, `跳过已在库的游戏目录 ${dir}`);
      return;
    }
    const info = await inspectDirect(dir);
    if (info.prune) return;
    const namedContainer = CONTAINER_DIR.test(base);
    if (!namedContainer && info.candidate) {
      const launcher = await isLauncherContainer(dir, info);
      if (!launcher) {
        const target = resolveOutermostGameDir(dir, job.currentRoot, !!job.rootInclude);
        if (!target) {
          log(job, `跳过无法确认游戏名的目录 ${dir}`);
          return;
        }
        if (shouldSkipManagedRoot(job, target) || isCoveredByExistingGame(job, target)) {
          log(job, `跳过已在库的游戏目录 ${target}`);
          return;
        }
        let targetInfo = info;
        if (pathKey(target) !== pathKey(dir)) {
          log(job, `归入最外层游戏目录 ${target}`);
          targetInfo = await inspectDirect(target);
        }
        job.scanned++;
        job.current = path.basename(target);
        await processCandidate(job, target, targetInfo);
        return;
      }
      log(job, `外层是启动器目录 ${base}，继续识别内部游戏`);
    }
    if (namedContainer) log(job, `进入容器目录 ${base}，继续查找内部游戏`);
    if (depth >= 5 || budget <= 0) return;
    let children = [];
    try {
      children = (await fsp.readdir(dir, { withFileTypes: true }))
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .filter(name => !JUNK_DIR.test(name));
    } catch {
      return;
    }
    children.sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
    for (const child of children) {
      if (job.cancelled || job.createdCount >= 200 || job.scanned >= 1500) break;
      const childPath = path.join(dir, child);
      const hint = GAME_HINT.test(child) ? 1 : 0;
      await walk(job, childPath, depth + 1, Math.min(4, budget - 1 + hint));
    }
  }

  async function verifyExistingGames(job) {
    const games = getGames().slice();
    job.checkedGames = games.length;
    job.missingFolders = 0;
    job.missingEntries = 0;
    let changed = false;
    job.phase = 'checking';
    job.current = '检查已入库游戏';
    if (!games.length) {
      log(job, '没有已入库游戏需要检查');
      return;
    }
    log(job, `检查 ${games.length} 个已入库游戏的文件夹…`, 'muted');
    for (const game of games) {
      if (job.cancelled) break;
      let folderExists = false;
      let entryExists = false;
      if (game.folderPath) {
        try {
          folderExists = (await fsp.stat(game.folderPath)).isDirectory();
        } catch {}
      }
      if (folderExists && game.entry) {
        try {
          entryExists = (await fsp.stat(path.resolve(game.folderPath, game.entry))).isFile();
        } catch {}
      }
      if (!folderExists) job.missingFolders++;
      else if (!entryExists && game.entry) job.missingEntries++;
      if (!!game.folderMissing !== !folderExists) {
        game.folderMissing = !folderExists;
        game.updatedAt = Date.now();
        changed = true;
      }
    }
    if (changed) saveGames();
    log(job, `检查完成：${games.length} 个游戏，${job.missingFolders} 个文件夹失效，${job.missingEntries} 个入口失效`, job.missingFolders ? 'warn' : 'success');
  }
  async function run(job, roots) {
    job.status = 'running';
    job.phase = 'scanning';
    if (job.mode === 'clear' || job.mode === 'combined') {
      await verifyExistingGames(job);
      if (job.mode === 'clear' && !roots.length) {
        job.total = job.checkedGames;
        job.done = job.checkedGames;
      }
    }
    if (job.mode === 'single') {
      const target = roots[0];
      if (target && fs.existsSync(target)) {
        await prepareRoot(job, target);
        log(job, `正在识别 ${target}`);
        await previewSingle(job, target);
      }
    } else if (job.mode === 'clear' || job.mode === 'combined') {
      for (const root of roots) {
        if (job.cancelled) break;
        if (!root || !fs.existsSync(root)) continue;
        await prepareRoot(job, root);
        log(job, `清晰扫描 ${root}`);
        await previewClearRoot(job, root);
        if (job.mode === 'combined' && !job.cancelled) {
          log(job, `模糊扫描 ${root}`);
          await walk(job, root, 0, 3);
        }
      }
    } else {
      for (const root of roots) {
        if (job.cancelled) break;
        if (!root || !fs.existsSync(root)) continue;
        await prepareRoot(job, root);
        job.current = root;
        log(job, `开始扫描 ${root}`);
        await walk(job, root, 0, 3);
      }
    }
    if (!job.preview) saveGames();
    job.status = job.cancelled ? 'cancelled' : 'done';
    job.phase = job.status;
    job.finishedAt = Date.now();
    log(job, job.preview
      ? `扫描完成：发现 ${job.candidates.length} 个候选，等待确认`
      : `扫描完成：导入 ${job.createdCount}，跳过 ${job.skippedCount}`);
  }

  function start({ roots, path: singlePath, mode = 'import' } = {}) {
    if (!['preview', 'clear', 'single', 'combined'].includes(mode)) mode = 'preview';
    if (active && active.status === 'running') return publicJob(active);
    const scanRoots = Array.isArray(roots) && roots.length
      ? roots
      : [singlePath].filter(Boolean);
    if (!scanRoots.length && mode !== 'clear') throw new AppError('请选择一个要扫描的目录', 400, 'NO_SCAN_PATH');
    const job = {
      id: 'fs_' + Date.now().toString(36),
      status: 'running',
      phase: 'starting',
      scanned: 0,
      createdCount: 0,
      skippedCount: 0,
      current: '',
      mode,
      preview: true,
      candidateSeq: 0,
      total: 0,
      done: 0,
      candidates: [],
      results: [],
      logs: [],
      cancelled: false,
      startedAt: Date.now(),
      finishedAt: null,
      error: '',
    };
    active = job;
    run(job, scanRoots).catch(error => {
      job.status = 'error';
      job.phase = 'error';
      job.error = error.message || String(error);
      job.finishedAt = Date.now();
      log(job, '扫描失败：' + job.error);
    });
    return publicJob(job);
  }

  function status() {
    return publicJob(active);
  }

  function cancel() {
    if (active) active.cancelled = true;
    return publicJob(active);
  }

  return { start, status, cancel, importSelected, getAiJob };
}

module.exports = { createFastScanService };
