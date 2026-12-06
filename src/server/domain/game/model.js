'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { COVER_DIR } = require('../../config/paths');
const { isInside, isFile } = require('../../shared/path-utils');
const { cleanFolderName, paletteFor } = require('./identity');
const { coverHashBuffer, coverHashFile, imageDimensions } = require('../cover/image');

const AGE_RATINGS = ['R18', 'R16', 'R12', 'R8', '全年龄', '其他'];

function normalizeAgeRating(value) {
  const text = String(value == null ? '' : value).trim();
  return AGE_RATINGS.includes(text) ? text : null;
}

function normalizePositiveNumber(value, max = 100000) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.min(max, Math.round(number * 10) / 10);
}

function normalizeReleaseYear(value) {
  if (value === null || value === undefined || value === '') return null;
  const year = Number(value);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return null;
  return year;
}

function normalizeGame(game) {
  let coverPath = game.coverPath || null;
  let coverSource = game.coverSource || null;
  const portableCover = coverPath ? path.join(COVER_DIR, path.basename(coverPath)) : null;
  if (!coverSource && coverPath) {
    const looksPortable =
      isInside(COVER_DIR, coverPath) ||
      (!!portableCover && isFile(portableCover) && !isInside(game.folderPath, coverPath));
    coverSource = looksPortable ? 'custom' : 'folder';
  }
  if (coverSource === 'custom' && coverPath) {
    if (portableCover && isFile(portableCover)) coverPath = portableCover;
    else if (!isFile(coverPath)) coverPath = null;
  }

  let coverWidth = game.coverWidth || 0;
  let coverHeight = game.coverHeight || 0;
  if (coverPath && (!coverWidth || !coverHeight)) {
    try {
      const dimensions = imageDimensions(fs.readFileSync(coverPath));
      if (dimensions && dimensions.w && dimensions.h) {
        coverWidth = dimensions.w;
        coverHeight = dimensions.h;
      }
    } catch {
      // Missing or unreadable cover keeps zero dimensions.
    }
  }

  let coverOptions = [];
  const seenOptionPaths = new Set();
  for (const sourceOption of Array.isArray(game.coverOptions) ? game.coverOptions : []) {
    if (!sourceOption || !sourceOption.path) continue;
    let optionPath = String(sourceOption.path);
    if (!isFile(optionPath)) {
      const portable = path.join(COVER_DIR, path.basename(optionPath));
      if (isFile(portable)) optionPath = portable;
      else continue;
    }
    if (seenOptionPaths.has(optionPath)) continue;
    seenOptionPaths.add(optionPath);

    let optionWidth = Number(sourceOption.width) || 0;
    let optionHeight = Number(sourceOption.height) || 0;
    let optionHash = sourceOption.hash || '';
    if (!optionWidth || !optionHeight || !optionHash) {
      try {
        const buffer = fs.readFileSync(optionPath);
        const dimensions = imageDimensions(buffer);
        if (!optionWidth || !optionHeight) {
          optionWidth = dimensions?.w || 0;
          optionHeight = dimensions?.h || 0;
        }
        if (!optionHash) optionHash = coverHashBuffer(buffer);
      } catch {
        // Keep metadata even if the image cannot be decoded.
      }
    }
    coverOptions.push({
      id: sourceOption.id || 'c_' + coverHashBuffer(Buffer.from(optionPath)).slice(0, 8),
      path: optionPath,
      source: sourceOption.source || coverSource || 'custom',
      credit: sourceOption.credit || '',
      width: optionWidth,
      height: optionHeight,
      hash: optionHash,
      addedAt: sourceOption.addedAt || game.createdAt || Date.now(),
      sourceUrl: sourceOption.sourceUrl || '',
    });
  }

  if (coverPath && !coverOptions.some((option) => option.path === coverPath)) {
    coverOptions.unshift({
      id: 'c_' + coverHashBuffer(Buffer.from(coverPath)).slice(0, 8),
      path: coverPath,
      source: coverSource || 'custom',
      credit: game.coverCredit || '',
      width: coverWidth,
      height: coverHeight,
      hash: coverHashFile(coverPath),
      addedAt: game.createdAt || Date.now(),
      sourceUrl: '',
    });
  }
  if (coverPath) {
    const activeIndex = coverOptions.findIndex((option) => option.path === coverPath);
    if (activeIndex > 0) coverOptions.unshift(...coverOptions.splice(activeIndex, 1));
  }
  coverOptions = coverOptions.slice(0, 10);

  return {
    id: game.id,
    folderPath: game.folderPath,
    folderName: game.folderName || path.basename(game.folderPath),
    name: game.name || cleanFolderName(game.folderName || path.basename(game.folderPath)),
    originalTitle: game.originalTitle || '',
    releaseYear: normalizeReleaseYear(game.releaseYear),
    ageRating: normalizeAgeRating(game.ageRating),
    textLength: normalizePositiveNumber(game.textLength, 100000),
    playTimeNormal: normalizePositiveNumber(game.playTimeNormal, 10000),
    playTimeSlow: normalizePositiveNumber(game.playTimeSlow, 10000),
    companies: (Array.isArray(game.companies)
      ? game.companies
      : (typeof game.company === 'string' && game.company.trim() ? [game.company] : []))
      .filter((company) => typeof company === 'string')
      .map((company) => company.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 12),
    description: game.description || '',
    tags: Array.isArray(game.tags)
      ? game.tags.filter((tag) => typeof tag === 'string').slice(0, 12)
      : [],
    entry: game.entry || null,
    candidates: Array.isArray(game.candidates) ? game.candidates : [],
    coverPath,
    coverSource,
    coverMtime: game.coverMtime || 0,
    coverWidth,
    coverHeight,
    coverCredit: game.coverCredit || '',
    coverOptions,
    accent:
      Array.isArray(game.accent) && game.accent.length >= 2
        ? game.accent
        : paletteFor(game.name || game.folderName || ''),
    favorite: !!game.favorite,
    userEdited: {
      name: !!game.userEdited?.name,
      description: !!game.userEdited?.description,
      tags: !!game.userEdited?.tags,
      entry: !!game.userEdited?.entry,
      releaseYear: !!game.userEdited?.releaseYear,
      ageRating: !!game.userEdited?.ageRating,
      companies: !!game.userEdited?.companies,
      textLength: !!game.userEdited?.textLength,
      playTimeNormal: !!game.userEdited?.playTimeNormal,
      playTimeSlow: !!game.userEdited?.playTimeSlow,
    },
    knownApp: !!game.knownApp,
    knownName: game.knownName || '',
    knownOriginalTitle: game.knownOriginalTitle || '',
    source: game.source || 'auto',
    ai: game.ai || null,
    aiError: game.aiError || null,
    createdAt: game.createdAt || Date.now(),
    updatedAt: game.updatedAt || Date.now(),
    playCount: game.playCount || 0,
    playSeconds: game.playSeconds || 0,
    lastPlayedAt: game.lastPlayedAt || null,
    args: game.args || '',
    runAsAdmin: !!game.runAsAdmin,
    folderMissing: !!game.folderMissing,
    lowConfidence: !!game.lowConfidence,
  };
}

module.exports = { normalizeGame, normalizeReleaseYear, normalizePositiveNumber, normalizeAgeRating, AGE_RATINGS };
