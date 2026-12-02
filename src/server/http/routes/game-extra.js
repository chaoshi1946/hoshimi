'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { AppError } = require('../../shared/errors');
const { isFile, isInside, resolveRel } = require('../../shared/path-utils');
const { readBody } = require('../../infrastructure/http/body');
const { sendJson } = require('../../infrastructure/http/response');

async function handleGameExtraRoutes({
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
}) {
  const coverOnlineMatch = pathname.match(/^\/api\/games\/([^/]+)\/cover\/online$/);
  if (method === 'POST' && coverOnlineMatch) {
    const game = findGame(coverOnlineMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    const context = buildAiContext(game);
    const evidence = await collectWebEvidence(game, context);
    const found = await fetchOnlineCover(game, evidence, { force: true });
    if (!found) {
      if (game.coverPath && isFile(game.coverPath)) {
        appendLog(`[cover] ${game.folderName} 没有找到更合适的新图，保留当前封面`);
        sendJson(res, 200, {
          ok: true,
          game: publicGame(game),
          credit: game.coverCredit || '当前封面',
          kept: true,
          message: '没有找到更合适的新封面，已保留当前封面',
        });
        return true;
      }
      throw new AppError('没有找到相关高清图片，可以手动更换封面', 404, 'COVER_NOT_FOUND');
    }
    const currentPixels = (game.coverWidth || 0) * (game.coverHeight || 0);
    const foundPixels = found.image.w * found.image.h;
    if (currentPixels > 0 && foundPixels < currentPixels * 0.9) {
      appendLog(
        `[cover] ${game.folderName} 新图 ${found.image.w}x${found.image.h} 低于当前封面 ${game.coverWidth}x${game.coverHeight}，保留当前封面`,
      );
      sendJson(res, 200, {
        ok: true,
        game: publicGame(game),
        credit: game.coverCredit || '当前封面',
        kept: true,
        message: '没有找到更清晰的新封面，已保留当前封面',
      });
      return true;
    }
    saveOnlineCover(game, found.image, found.credit);
    appendLog(`[cover] ${game.folderName} 手动联网封面：${found.credit} ${found.image.w}x${found.image.h}`);
    sendJson(res, 200, { ok: true, game: publicGame(game), credit: found.credit });
    return true;
  }

  const coverSearchMatch = pathname.match(/^\/api\/games\/([^/]+)\/cover\/list\/search$/);
  if (method === 'POST' && coverSearchMatch) {
    const game = findGame(coverSearchMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    const nonNetwork = (game.coverOptions || []).filter(
      (option) => option.source !== 'network' || option.path === game.coverPath,
    );
    if (nonNetwork.length >= 10) {
      throw new AppError('封面库已满（最多 10 个），请先删除一个再搜索', 400, 'COVER_LIBRARY_FULL');
    }
    if (!effectiveTavilyKey()) {
      throw new AppError('请先在设置 → 封面搜索填写 AI 网络搜索 Key', 400, 'NO_TAVILY_KEY');
    }
    const candidates = await collectTavilyCoverCandidates(
      game,
      { vndb: [], web: [] },
      { limit: Math.min(5, 10 - nonNetwork.length) },
    );
    const added = [];
    if (candidates.length) clearNetworkCoverOptions(game);
    for (const candidate of candidates) {
      const option = addCoverOption(game, candidate.image, 'network', candidate.credit, candidate.sourceUrl);
      if (option && !added.includes(option.id)) added.push(option.id);
      if ((game.coverOptions || []).length >= 10) break;
    }
    game.updatedAt = Date.now();
    saveGames();
    appendLog(`[cover] ${game.folderName} 联网候选：请求 ${candidates.length}，新增 ${added.length}`);
    sendJson(res, 200, {
      ok: true,
      game: publicGame(game),
      added: added.length,
      message: added.length
        ? 'AI 网络搜索已刷新，新增 ' +
          added.length +
          ' 张' +
          (candidates.timedOut ? '（已到 20 秒上限）' : '')
        : candidates.timedOut
          ? 'AI 网络搜索超过 20 秒，已停止等待；这次没有找到新的候选图'
          : candidates.duplicateCount > 0
            ? '搜索到的封面和当前封面/封面库重复，已跳过；这不是网络故障。删除旧候选后再试即可。'
            : '搜索到了页面，但没有找到符合可信源和清晰度要求的新封面。',
    });
    return true;
  }

  const coverActivateMatch = pathname.match(
    /^\/api\/games\/([^/]+)\/cover\/list\/([^/]+)\/activate$/,
  );
  if (method === 'POST' && coverActivateMatch) {
    const game = findGame(coverActivateMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    const option = (game.coverOptions || []).find(
      (item) => item.id === decodeURIComponent(coverActivateMatch[2]),
    );
    if (!option) throw new AppError('封面不存在', 404, 'COVER_NOT_FOUND');
    if (!activateCoverOption(game, option)) {
      throw new AppError('封面文件不存在', 404, 'COVER_NOT_FOUND');
    }
    saveGames();
    sendJson(res, 200, { ok: true, game: publicGame(game) });
    return true;
  }

  const coverDeleteMatch = pathname.match(/^\/api\/games\/([^/]+)\/cover\/list\/([^/]+)$/);
  if (method === 'DELETE' && coverDeleteMatch) {
    const game = findGame(coverDeleteMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    if (!removeCoverOption(game, decodeURIComponent(coverDeleteMatch[2]))) {
      throw new AppError('封面不存在', 404, 'COVER_NOT_FOUND');
    }
    saveGames();
    sendJson(res, 200, { ok: true, game: publicGame(game) });
    return true;
  }

  const coverOptionMatch = pathname.match(/^\/api\/games\/([^/]+)\/cover\/option\/([^/]+)$/);
  if (method === 'GET' && coverOptionMatch) {
    const game = findGame(coverOptionMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    const option = (game.coverOptions || []).find(
      (item) => item.id === decodeURIComponent(coverOptionMatch[2]),
    );
    if (!option || !isFile(option.path)) throw new AppError('封面不存在', 404, 'COVER_NOT_FOUND');
    serveFile(req, res, option.path, { cache: true });
    return true;
  }

  const coverMatch = pathname.match(/^\/api\/games\/([^/]+)\/cover$/);
  if (coverMatch) {
    const game = findGame(coverMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    if (method === 'GET') {
      if (!game.coverPath || !isFile(game.coverPath)) {
        throw new AppError('封面不存在', 404, 'COVER_NOT_FOUND');
      }
      serveFile(req, res, game.coverPath, { cache: true });
      return true;
    }
    if (method === 'POST') {
      const body = await readBody(req);
      if (body.reset) {
        clearCover(game);
        game.updatedAt = Date.now();
        saveGames();
        sendJson(res, 200, { ok: true, game: publicGame(game) });
        return true;
      }
      let absolute;
      if (body.rel !== undefined && body.rel !== null && body.rel !== '') {
        const relative = String(body.rel).replace(/\\/g, '/');
        absolute = resolveRel(game.folderPath, relative);
        if (!absolute || !isInside(game.folderPath, absolute)) {
          throw new AppError('图片路径不合法', 400, 'BAD_IMAGE_PATH');
        }
      } else {
        absolute = path.resolve(String(body.path || ''));
      }
      if (!isFile(absolute)) throw new AppError('图片不存在', 400, 'IMAGE_NOT_FOUND');
      const extension = path.extname(absolute).toLowerCase();
      if (!IMAGE_EXT.has(extension)) {
        throw new AppError('只支持 jpg / png / webp / bmp 图片', 400, 'BAD_IMAGE');
      }
      const stat = fs.statSync(absolute);
      if (stat.size > 30 * 1024 * 1024) {
        throw new AppError('图片过大（上限 30MB）', 400, 'IMAGE_TOO_LARGE');
      }
      const credit = body.credit ? String(body.credit).slice(0, 40) : '手动上传';
      const buffer = fs.readFileSync(absolute);
      const dims = imageDimensions(buffer);
      if (!dims || !dims.w || !dims.h) throw new AppError('无法读取图片尺寸', 400, 'BAD_IMAGE');
      if ((game.coverOptions || []).length >= 10) {
        throw new AppError('封面库已满（最多 10 个），请先删除一个再上传', 400, 'COVER_LIBRARY_FULL');
      }
      const option = addCoverOption(
        game,
        { buffer, w: dims.w, h: dims.h, ext: extension, hash: coverHashBuffer(buffer) },
        'upload',
        credit,
      );
      if (!option) {
        throw new AppError('封面库已满（最多 10 个），请先删除一个再上传', 400, 'COVER_LIBRARY_FULL');
      }
      activateCoverOption(game, option);
      saveGames();
      sendJson(res, 200, { ok: true, game: publicGame(game) });
      return true;
    }
  }

  const imageMatch = pathname.match(/^\/api\/games\/([^/]+)\/image$/);
  if (method === 'GET' && imageMatch) {
    const game = findGame(imageMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    const relative = query.get('rel') || '';
    const absolute = resolveRel(game.folderPath, relative);
    if (!absolute || !isInside(game.folderPath, absolute) || !isFile(absolute)) {
      throw new AppError('图片不存在', 404, 'IMAGE_NOT_FOUND');
    }
    if (!IMAGE_EXT.has(path.extname(absolute).toLowerCase())) {
      throw new AppError('不是图片', 400, 'BAD_IMAGE');
    }
    serveFile(req, res, absolute, { cache: true });
    return true;
  }

  const imagesMatch = pathname.match(/^\/api\/games\/([^/]+)\/images$/);
  if (method === 'GET' && imagesMatch) {
    const game = findGame(imagesMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    sendJson(res, 200, { images: await listImages(game) });
    return true;
  }

  const enrichMatch = pathname.match(/^\/api\/games\/([^/]+)\/enrich$/);
  if (method === 'POST' && enrichMatch) {
    const game = findGame(enrichMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    if (!effectiveApiKey()) {
      throw new AppError('还没有配置 DeepSeek API Key，请先在设置中填写', 400, 'NO_API_KEY');
    }
    const body = await readBody(req);
    const applied = await enrichGames([game], null, {
      force: !!body.force,
      fillMissing: !!body.fillMissing,
    });
    if (!applied) throw new AppError('AI 没有返回可用的补全内容', 502, 'AI_EMPTY');
    saveGames();
    sendJson(res, 200, { ok: true, game: publicGame(game) });
    return true;
  }

  const redetectMatch = pathname.match(/^\/api\/games\/([^/]+)\/redetect$/);
  if (method === 'POST' && redetectMatch) {
    const game = findGame(redetectMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    const info = await detectGame(game.folderPath, { withMeta: true });
    game.candidates = info.candidates;
    game.lowConfidence = info.lowConfidence;
    if (!game.userEdited.entry) {
      const picked = chooseEntry(
        { ...game, candidates: info.candidates },
        (catalog.games || {})[game.folderName] || null,
      );
      game.entry = picked.entry;
    }
    game.updatedAt = Date.now();
    saveGames();
    sendJson(res, 200, { ok: true, game: publicGame(game) });
    return true;
  }

  const revealMatch = pathname.match(/^\/api\/games\/([^/]+)\/reveal$/);
  if (method === 'POST' && revealMatch) {
    const game = findGame(revealMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    if (game.entry) {
      const absolute = resolveRel(game.folderPath, game.entry);
      if (absolute && isFile(absolute)) {
        sendJson(res, 200, { ok: true, opened: revealFile(absolute) });
        return true;
      }
    }
    openFolder(game.folderPath);
    sendJson(res, 200, { ok: true, opened: true });
    return true;
  }

  const openMatch = pathname.match(/^\/api\/games\/([^/]+)\/open$/);
  if (method === 'POST' && openMatch) {
    const game = findGame(openMatch[1]);
    if (!game) throw new AppError('游戏不存在', 404, 'GAME_NOT_FOUND');
    openFolder(game.folderPath);
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}

module.exports = { handleGameExtraRoutes };
