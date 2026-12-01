'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { TOOLS_DIR } = require('../../config/paths');

function findOnPath(names, { pathValue = process.env.PATH || '', isFile: exists = defaultIsFile } = {}) {
  const dirs = String(pathValue).split(path.delimiter).filter(Boolean);
  for (const name of names) {
    for (const dir of dirs) {
      const candidate = path.join(dir, name);
      if (exists(candidate)) return candidate;
    }
  }
  return null;
}

function defaultIsFile(candidate) {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function findAria2({
  env = process.env,
  toolsDir = TOOLS_DIR,
  isFile = defaultIsFile,
  pathValue = process.env.PATH || '',
} = {}) {
  const explicit = env.HOSHIMI_ARIA2;
  if (explicit && isFile(explicit)) return explicit;
  const local = path.join(toolsDir, 'aria2', 'aria2c.exe');
  if (isFile(local)) return local;
  return findOnPath(['aria2c.exe'], { pathValue, isFile });
}

function findSevenZip({
  env = process.env,
  toolsDir = TOOLS_DIR,
  isFile = defaultIsFile,
  pathValue = process.env.PATH || '',
} = {}) {
  const explicit = env.HOSHIMI_7Z;
  if (explicit && isFile(explicit)) return explicit;
  for (const candidate of [
    path.join(toolsDir, '7zip', '7z.exe'),
    path.join(toolsDir, '7z.exe'),
    'D:\\Program Files\\7-Zip\\7z.exe',
    'C:\\Program Files\\7-Zip\\7z.exe',
    'C:\\Program Files (x86)\\7-Zip\\7z.exe',
  ]) {
    if (isFile(candidate)) return candidate;
  }
  return findOnPath(['7z.exe', '7za.exe'], { pathValue, isFile });
}

const ARCHIVE_EXT = new Set(['.zip', '.7z', '.rar', '.tar', '.gz', '.tgz', '.bz2', '.xz', '.iso']);

function isArchive(file) {
  return ARCHIVE_EXT.has(path.extname(String(file || '')).toLowerCase());
}

module.exports = { findOnPath, findAria2, findSevenZip, isArchive, ARCHIVE_EXT };
