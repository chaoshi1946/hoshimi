'use strict';

const crypto = require('node:crypto');
const { pathKey } = require('../../shared/path-utils');

function hashString(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex');
}

function paletteFor(seed) {
  const palettes = [
    ['#7c3aed', '#22d3ee'], ['#e11d48', '#f59e0b'], ['#0ea5e9', '#22c55e'],
    ['#f59e0b', '#fb7185'], ['#6366f1', '#f472b6'], ['#14b8a6', '#facc15'],
    ['#8b5cf6', '#f97316'], ['#ec4899', '#38bdf8'], ['#84cc16', '#06b6d4'],
    ['#f43f5e', '#a78bfa'], ['#0ea5e9', '#f59e0b'], ['#a855f7', '#f43f5e'],
  ];
  const index = parseInt(hashString(seed).slice(0, 6), 16) % palettes.length;
  return palettes[index];
}

function genId(folderPath) {
  return 'g_' + crypto.createHash('sha1').update(pathKey(folderPath)).digest('hex').slice(0, 12);
}

function cleanFolderName(name) {
  let normalized = String(name || '').trim();
  normalized = normalized.replace(/[\s._-]*[\(\[]?(ver|v)\.?\s*\d+(\.\d+)*[\)\]]?\s*$/i, '');
  normalized = normalized.replace(/[\s._-]+(ver|v)\d+(\.\d+)*.*$/i, '');
  normalized = normalized.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  return normalized || String(name || '');
}

module.exports = { hashString, paletteFor, genId, cleanFolderName };
