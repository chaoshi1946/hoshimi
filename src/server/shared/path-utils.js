'use strict';

const path = require('node:path');
const fs = require('node:fs');

function safeExists(target) {
  try {
    return !!target && fs.existsSync(target);
  } catch {
    return false;
  }
}

function isDirectory(target) {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function isFile(target) {
  try {
    return fs.statSync(target).isFile();
  } catch {
    return false;
  }
}

function pathKey(target) {
  return path.resolve(target).replace(/[\\/]+$/, '').toLowerCase();
}

function isInside(parent, child) {
  const p = path.resolve(parent).toLowerCase();
  const c = path.resolve(child).toLowerCase();
  return c === p || c.startsWith(p.endsWith(path.sep) ? p : p + path.sep);
}

function relPosix(parent, child) {
  return path.relative(parent, child).split(path.sep).join('/');
}

function resolveRel(parent, relative) {
  if (!relative) return null;
  const normalized = String(relative).replace(/\\/g, '/');
  if (normalized.includes('..')) return null;
  return path.resolve(parent, normalized);
}

function naturalCompare(a, b) {
  return String(a).localeCompare(String(b), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

module.exports = {
  safeExists,
  isDirectory,
  isFile,
  pathKey,
  isInside,
  relPosix,
  resolveRel,
  naturalCompare,
};
