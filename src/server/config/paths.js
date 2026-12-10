'use strict';

const path = require('node:path');

const APP_NAME = '星见';
const APP_VERSION = '4.3.4';
const BASE_DIR = path.resolve(__dirname, '..', '..', '..');
const PUBLIC_DIR = path.join(BASE_DIR, 'public');
const DATA_DIR = path.resolve(process.env.HOSHIMI_DATA_DIR || path.join(BASE_DIR, 'data'));
const COVER_DIR = path.join(DATA_DIR, 'covers');
const LOG_DIR = path.join(DATA_DIR, 'logs');
const TMP_DIR = path.join(DATA_DIR, 'tmp');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const GAMES_FILE = path.join(DATA_DIR, 'games.json');
const COLLECTIONS_FILE = path.join(DATA_DIR, 'collections.json');
const DOWNLOADS_FILE = path.join(DATA_DIR, 'downloads.json');
const TOOLS_DIR = path.join(BASE_DIR, 'tools');
const ARIA2_EXE = path.join(TOOLS_DIR, 'aria2', 'aria2c.exe');
const CATALOG_FILE = path.join(DATA_DIR, 'catalog.json');
const AI_CACHE_FILE = path.join(DATA_DIR, 'ai-cache.json');
const RUNTIME_FILE = path.join(DATA_DIR, 'runtime.json');
const APP_LOG = path.join(LOG_DIR, 'app.log');

module.exports = {
  APP_NAME,
  APP_VERSION,
  BASE_DIR,
  PUBLIC_DIR,
  DATA_DIR,
  COVER_DIR,
  LOG_DIR,
  TMP_DIR,
  SETTINGS_FILE,
  GAMES_FILE,
  COLLECTIONS_FILE,
  DOWNLOADS_FILE,
  TOOLS_DIR,
  ARIA2_EXE,
  CATALOG_FILE,
  AI_CACHE_FILE,
  RUNTIME_FILE,
  APP_LOG,
};
