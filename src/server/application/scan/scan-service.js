'use strict';

const { AppError } = require('../../shared/errors');
const { createScanJob, finishCancelled } = require('../../domain/scanning/scan-job');

function createScanService({
  monitoredRoots,
  isDirectory,
  discoverScanEntries,
  listRootFolders,
  detectScanEntries,
  detectGameUnits,
  collectDetectedCandidates,
  fetchVersionInfo,
  rescoreDetectedUnits,
  getGames,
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
}) {
  let activeScan = null;
function makeScanJob() {
  return createScanJob({ log: appendLog });
}

async function startScan({ useAI = true } = {}) {
  if (activeScan && activeScan.status === 'running') return activeScan;
  const job = makeScanJob();
  activeScan = job;
  runScan(job, useAI).catch(err => {
    job.status = 'error';
    job.error = friendlyError(err);
    job.phase = 'error';
    job.finishedAt = Date.now();
    job.log('扫描失败：' + job.error, 'error');
    appendLog('扫描失败：' + (err.stack || err.message));
  });
  return job;
}

async function runScan(job, useAI) {
  const games = getGames();
  const roots = monitoredRoots().filter(isDirectory);
  if (!roots.length) throw new AppError('没有可用的主文件夹，请先在「获取游戏」里设置', 400, 'ROOT_NOT_FOUND');
  job.log(`开始扫描 ${roots.length} 个主文件夹`);
  const entries = await discoverScanEntries(roots, {
    listRootFolders,
    log: (message, level) => job.log(message, level),
  });
  job.total = entries.length;
  job.phase = 'detecting';

  const detected = await detectScanEntries(entries, {
    detectUnits: detectGameUnits,
    concurrency: 5,
    isCancelled: () => job.cancelled,
    onCurrent: (name) => { job.current = name; },
    onSkipped: (entry) => {
      job.skippedCount++;
      job.log(`跳过「${entry.name}」：没有检测到游戏入口`, 'muted');
    },
    onUnits: (units, entry) => {
      for (const unit of units) {
        job.log(`已识别「${unit.folderName}」`, 'muted');
      }
      if (units.length > 1) job.log(`「${entry.name}」拆分出 ${units.length} 个应用`, 'muted');
    },
    onError: (entry, error) => {
      job.log(`读取「${entry.name}」失败：${error.message}`, 'error');
    },
    onProcessed: () => { job.processed++; },
  });
  if (job.cancelled) return finishCancelled(job);

  job.total = Math.max(detected.length, 0);
  job.processed = Math.max(detected.length, 0);

  const allCandidates = collectDetectedCandidates(detected);
  job.phase = 'metadata';
  job.current = '读取版本信息';
  await fetchVersionInfo(allCandidates);
  rescoreDetectedUnits(detected, allCandidates);

  job.phase = 'merging';
  const discoveredKeys = new Set();
  const newGames = [];
  const updatedGames = [];
  const catalogGames = catalog.games || {};

  for (const info of detected) {
    const key = pathKey(info.folderPath);
    discoveredKeys.add(key);
    const cat = catalogGames[info.folderName] || null;
    let game = games.find(g => pathKey(g.folderPath) === key);

    if (!game) {
      const prepared = prepareNewScanGame(info, {
        catalogEntry: cat,
        known: knownAppFor(info),
        conflicts: findGameConflicts(info),
        now: Date.now,
        setCover,
      });
      if (prepared.skipped) {
        job.skippedCount++;
        job.log(`「${info.folderName}」疑似与已有游戏重复，已跳过；可在「获取游戏」页确认覆盖`, 'warn');
        continue;
      }
      game = prepared.game;
      games.push(game);
      newGames.push(game);
      job.newCount++;
      job.log(`新增「${game.name}」`, 'success');
    } else {
      refreshExistingGame(game, info, cat, { now: Date.now, setCover });
      updatedGames.push(game);
      job.updatedCount++;
    }
  }

  // 目录消失：只处理主文件夹范围内的条目，自由选择的外部路径不标记
  const missingGames = markMissingGames(games, monitoredRoots(), discoveredKeys);
  for (const game of missingGames) {
    job.missingCount++;
    job.log(`未找到「${game.folderName}」，已标记为失效`, 'warn');
  }

  settings.lastScanAt = Date.now();
  saveSettings();
  saveGames();
  job.log(`本地识别完成：新增 ${job.newCount}，更新 ${job.updatedCount}，失效 ${job.missingCount}`);

  const aiTargets = newGames.filter(g => !catalogGames[g.folderName]);
  const canAI = useAI && settings.autoEnrich && !!effectiveApiKey();
  if (canAI && aiTargets.length > 0) {
    job.phase = 'enriching';
    job.aiTotal = aiTargets.length;
    job.log(`正在请 DeepSeek 补全 ${aiTargets.length} 部新游戏…`);
    await enrichGames(aiTargets, job);
  } else if (useAI && settings.autoEnrich && !effectiveApiKey() && aiTargets.length > 0) {
    job.log('未配置 DeepSeek API Key，已跳过 AI 补全', 'muted');
  }

  if (job.cancelled) return finishCancelled(job);
  job.status = 'done';
  job.phase = 'done';
  job.current = '';
  job.finishedAt = Date.now();
  job.log(`扫描完成，共 ${job.newCount} 部新游戏`, 'success');
}

  return {
    startScan,
    getActiveScan: () => activeScan,
  };
}

module.exports = { createScanService };
