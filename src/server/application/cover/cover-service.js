'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { COVER_DIR } = require('../../config/paths');
const { isFile, isInside } = require('../../shared/path-utils');
const { coverHashFile, imageDimensions } = require('../../domain/cover/image');

function ensureCoverOption(game, absPath, source, credit, dimensions = null) {
  if (!game.coverOptions) game.coverOptions = [];
  const hash = coverHashFile(absPath);
  let width = dimensions?.w || 0;
  let height = dimensions?.h || 0;
  if (!width || !height) {
    try {
      const dims = imageDimensions(fs.readFileSync(absPath));
      width = dims?.w || 0;
      height = dims?.h || 0;
    } catch {
      // Keep the existing dimensions when the image cannot be read.
    }
  }
  const existing = game.coverOptions.find(
    (option) => option.path === absPath || (hash && option.hash === hash),
  );
  if (existing) {
    existing.path = absPath;
    existing.width = width || existing.width || 0;
    existing.height = height || existing.height || 0;
    existing.hash = hash || existing.hash || '';
    existing.source = source || existing.source;
    if (credit) existing.credit = credit;
    return existing;
  }
  if (game.coverOptions.length >= 10) {
    const removableIndex = game.coverOptions.findLastIndex(
      (option) => option.path !== game.coverPath,
    );
    if (removableIndex >= 0) {
      const [removed] = game.coverOptions.splice(removableIndex, 1);
      if (removed.path && isInside(COVER_DIR, removed.path)) {
        try {
          fs.unlinkSync(removed.path);
        } catch {
          // Ignore a cover file that was already removed.
        }
      }
    } else {
      return null;
    }
  }
  const option = {
    id: 'c_' + (hash ? hash.slice(0, 8) : crypto.randomBytes(4).toString('hex')),
    path: absPath,
    source: source || 'custom',
    credit: credit || '',
    width,
    height,
    hash,
    addedAt: Date.now(),
    sourceUrl: '',
  };
  game.coverOptions.push(option);
  return option;
}

function setCover(game, absPath, source = 'folder', credit = '', dimensions = null) {
  if (!absPath || !isFile(absPath)) return false;
  game.coverPath = absPath;
  try {
    game.coverMtime = Math.round(fs.statSync(absPath).mtimeMs);
  } catch {
    game.coverMtime = Date.now();
  }
  game.coverSource = source;
  game.coverCredit = credit || (source === 'custom' ? game.coverCredit || '' : '');
  if (dimensions && dimensions.w && dimensions.h) {
    game.coverWidth = dimensions.w;
    game.coverHeight = dimensions.h;
  } else {
    try {
      const dims = imageDimensions(fs.readFileSync(absPath));
      if (dims && dims.w && dims.h) {
        game.coverWidth = dims.w;
        game.coverHeight = dims.h;
      }
    } catch {
      // Keep the existing dimensions when the image cannot be read.
    }
  }
  ensureCoverOption(game, absPath, source, game.coverCredit, {
    w: game.coverWidth,
    h: game.coverHeight,
  });
  return true;
}

function clearCover(game) {
  game.coverPath = null;
  game.coverSource = null;
  game.coverMtime = 0;
  game.coverWidth = 0;
  game.coverHeight = 0;
  game.coverCredit = '';
}

module.exports = { ensureCoverOption, setCover, clearCover };
