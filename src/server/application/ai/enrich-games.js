'use strict';

const { AppError } = require('../../shared/errors');

const DEFAULT_AI_CONCURRENCY = 4;

async function enrichGames(
  list,
  job,
  options = {},
  {
    hasApiKey,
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
  },
) {
  if (!list.length) return 0;
  if (!hasApiKey()) throw new AppError('还没有配置 DeepSeek API Key', 400, 'NO_API_KEY');
  let applied = 0;
  let lastError = null;
  let stopped = false;
  let cursor = 0;
  const concurrency = Math.max(1, Math.min(8, Number(options.concurrency) || DEFAULT_AI_CONCURRENCY));

  if (job && list.length > 1) {
    job.log(`AI 补全并发 ${Math.min(concurrency, list.length)} 路`, 'muted');
  }

  async function enrichOne(game) {
    try {
      const context = buildAiContext(game);
      const evidence = await collectWebEvidence(game, context);
      const labels = evidenceSourceLabels(evidence);
      if (job) {
        if (evidence.vndb.length) {
          const top = evidence.vndb[0];
          job.log(
            `VNDB 命中「${game.name}」：${top.chineseTitle || top.alttitle || top.title}（匹配 ${top.matchScore}）`,
            'muted',
          );
        } else if (evidence.web.length) {
          job.log(`网络检索「${game.name}」：${evidence.web.length} 条`, 'muted');
        } else {
          job.log(`「${game.name}」没有检索到可靠资料`, 'warn');
        }
      }

      const content = await deepseekChat(aiMessages(context, evidence), {
        maxTokens: 2200,
        timeout: 120000,
        temperature: 0.2,
      });
      const parsed = parseAiJson(content);
      let appliedNow = applyAiResults(parsed, [game], labels, {
        force: !!options.force,
        fillMissing: !!options.fillMissing,
      }) > 0;

      if (!appliedNow) {
        if (job) job.log(`网络资料不足「${game.name}」，尝试根据已有知识识别…`, 'muted');
        try {
          const knowledge = await deepseekChat(knowledgeMessages(context), {
            maxTokens: 1400,
            timeout: 90000,
            temperature: 0.25,
          });
          const parsedKnowledge = parseAiJson(knowledge);
          appliedNow = applyAiResults(parsedKnowledge, [game], ['模型知识'], {
            force: !!options.force,
            fillMissing: !!options.fillMissing,
          }) > 0;
          if (appliedNow && game.ai) {
            game.ai.modelKnowledge = true;
            const knowledgeSources = ['模型知识'];
            if (evidence.vndb[0]) knowledgeSources.push('VNDB ' + evidence.vndb[0].id);
            game.ai.sources = knowledgeSources;
          }
        } catch (error) {
          appendLog(`[ai] ${game.folderName} 模型知识识别失败：${friendlyError(error)}`);
        }
      }

      const fallbackChanged = options.fillMissing
        ? false
        : applyVndbFallback(game, evidence, labels, appliedNow);
      if (!game.coverPath || !isFile(game.coverPath)) {
        try {
          const found = await fetchOnlineCover(game, evidence, { force: false });
          if (found) {
            saveOnlineCover(game, found.image, found.credit);
            appendLog(
              `[cover] ${game.folderName} 使用 ${found.credit} 封面 ${found.image.w}x${found.image.h}`,
            );
            if (job) job.log(`「${game.name}」封面已补全（${found.credit}）`, 'success');
          }
        } catch (error) {
          appendLog(`[cover] ${game.folderName} 联网封面失败：${friendlyError(error)}`);
        }
      }
      if (game.knownApp) {
        if (game.knownName) game.name = game.knownName;
        if (game.knownOriginalTitle) game.originalTitle = game.knownOriginalTitle;
        game.aiError = null;
      }
      if (appliedNow || fallbackChanged) applied++;
      appendLog(
        `[ai] ${game.folderName} vndb=${evidence.vndb.length} web=${evidence.web.length} applied=${appliedNow} fallback=${fallbackChanged} name=${game.name} conf=${game.ai?.confidence ?? '-'} matched=${game.ai?.matched ?? '-'}`,
      );
      saveGames();
      if (job) {
        job.aiDone++;
        if (appliedNow || fallbackChanged) job.log(`DeepSeek 已补全「${game.name}」`, 'success');
        else job.log(`AI 未能确认「${game.name}」`, 'warn');
      }
    } catch (error) {
      lastError = error;
      const message = friendlyError(error);
      game.aiError = game.knownApp ? null : message;
      game.updatedAt = Date.now();
      appendLog(`[ai] ${game.folderName} 失败：${message}`);
      saveGames();
      if (job) {
        job.aiDone++;
        job.log(`AI 补全「${game.name}」失败：${message}`, 'error');
      }
      if (error.status === 401 || error.code === 'NO_API_KEY') stopped = true;
    }
  }

  async function worker() {
    while (!stopped && !job?.cancelled) {
      const game = list[cursor++];
      if (!game) return;
      await enrichOne(game);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, list.length) },
    () => worker(),
  );
  await Promise.all(workers);

  if (!job && list.length === 1 && applied === 0) {
    throw lastError || new AppError(
      'AI 未能确认这部游戏。已尝试 VNDB、Bing 和模型已有知识；可以检查网络，或把游戏原名写进文件夹 / README 后再试。',
      502,
      'AI_UNCERTAIN',
    );
  }
  return applied;
}

module.exports = { enrichGames };
