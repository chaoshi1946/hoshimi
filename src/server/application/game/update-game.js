'use strict';

const { AppError } = require('../../shared/errors');
const { normalizeReleaseYear, normalizePositiveNumber, normalizeAgeRating } = require('../../domain/game/model');
const { resolveRel, isInside, isFile } = require('../../shared/path-utils');

function applyGamePatch(game, body) {
  let favoriteChanged = false;

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) throw new AppError('名称不能为空', 400, 'EMPTY_NAME');
    game.name = name.slice(0, 120);
    game.userEdited.name = true;
  }
  if (body.description !== undefined) {
    game.description = String(body.description || '').trim().slice(0, 2000);
    game.userEdited.description = true;
  }
  if (body.originalTitle !== undefined) {
    game.originalTitle = String(body.originalTitle || '').trim().slice(0, 160);
  }
  if (body.companies !== undefined) {
    game.companies = (Array.isArray(body.companies) ? body.companies : [])
      .filter((company) => typeof company === 'string')
      .map((company) => company.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 12);
    game.userEdited.companies = true;
  }
  if (body.releaseYear !== undefined) {
    const raw = body.releaseYear;
    if (raw === null || raw === '') {
      game.releaseYear = null;
    } else {
      const year = normalizeReleaseYear(raw);
      if (year === null) {
        throw new AppError('发行年份需要是 1900 到 2100 之间的整数', 400, 'INVALID_RELEASE_YEAR');
      }
      game.releaseYear = year;
    }
    game.userEdited.releaseYear = true;
  }
  if (body.ageRating !== undefined) {
    if (body.ageRating === null || body.ageRating === '') {
      game.ageRating = null;
    } else {
      const ageRating = normalizeAgeRating(body.ageRating);
      if (!ageRating) {
        throw new AppError('游戏类型需要是 R18、R16、R12、R8、全年龄或其他', 400, 'INVALID_AGE_RATING');
      }
      game.ageRating = ageRating;
    }
    game.userEdited.ageRating = true;
  }  if (body.textLength !== undefined) {
    if (body.textLength === null || body.textLength === '') {
      game.textLength = null;
    } else {
      const textLength = normalizePositiveNumber(body.textLength, 100000);
      if (textLength === null) {
        throw new AppError('文本量需要是大于 0 的数字（单位：万字）', 400, 'INVALID_TEXT_LENGTH');
      }
      game.textLength = textLength;
    }
    game.userEdited.textLength = true;
  }
  if (body.playTimeNormal !== undefined) {
    if (body.playTimeNormal === null || body.playTimeNormal === '') {
      game.playTimeNormal = null;
    } else {
      const hours = normalizePositiveNumber(body.playTimeNormal, 10000);
      if (hours === null) throw new AppError('正常游玩时长需要是大于 0 的小时数', 400, 'INVALID_PLAY_TIME');
      game.playTimeNormal = hours;
    }
    game.userEdited.playTimeNormal = true;
  }
  if (body.playTimeSlow !== undefined) {
    if (body.playTimeSlow === null || body.playTimeSlow === '') {
      game.playTimeSlow = null;
    } else {
      const hours = normalizePositiveNumber(body.playTimeSlow, 10000);
      if (hours === null) throw new AppError('慢玩/细致游玩时长需要是大于 0 的小时数', 400, 'INVALID_PLAY_TIME');
      game.playTimeSlow = hours;
    }
    game.userEdited.playTimeSlow = true;
  }
  if (game.playTimeNormal && game.playTimeSlow && game.playTimeSlow < game.playTimeNormal) {
    throw new AppError('慢玩时长不能小于正常游玩时长', 400, 'INVALID_PLAY_TIME_RANGE');
  }
  if (body.tags !== undefined && Array.isArray(body.tags)) {    game.tags = body.tags
      .filter((tag) => typeof tag === 'string')
      .map((tag) => tag.trim().slice(0, 20))
      .filter(Boolean)
      .slice(0, 12);
    game.userEdited.tags = true;
  }
  if (body.entry !== undefined) {
    if (body.entry === null || body.entry === '') {
      game.entry = null;
      game.userEdited.entry = true;
    } else {
      const relative = String(body.entry).replace(/\\/g, '/');
      const absolute = resolveRel(game.folderPath, relative);
      if (!absolute || !isInside(game.folderPath, absolute) || !isFile(absolute)) {
        throw new AppError('入口文件不存在，或不在游戏目录内', 400, 'ENTRY_NOT_FOUND');
      }
      game.entry = relative;
      game.userEdited.entry = true;
    }
  }
  if (body.args !== undefined) {
    game.args = String(body.args || '').slice(0, 500);
  }
  if (body.runAsAdmin !== undefined) {
    game.runAsAdmin = !!body.runAsAdmin;
  }
  if (body.favorite !== undefined) {
    game.favorite = !!body.favorite;
    favoriteChanged = true;
  }
  if (body.accent !== undefined && Array.isArray(body.accent) && body.accent.length >= 2) {
    game.accent = body.accent.slice(0, 3).map(String);
  }

  return { favoriteChanged };
}

module.exports = { applyGamePatch };
