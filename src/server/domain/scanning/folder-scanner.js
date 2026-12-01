'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');

const { AppError } = require('../../shared/errors');
const {
  isDirectory,
  isFile,
  isInside,
  resolveRel,
  naturalCompare,
} = require('../../shared/path-utils');
const {
  readmeHints,
  scoreCandidate,
  UTILITY_RE,
  HELPER_RE,
} = require('../game/entry-scoring');
const { decodeSmart, stripHtml } = require('../text/decoder');

const SKIP_DIR_RE = /^(savedata.*|backup|backups|原版备份|汉化补丁|汉化补丁备份|免dvd.*|修正补丁.*|官方修正补丁备份|voice editor|__pycache__|config|scene|壁紙集|サウンドトラック.*|特典.*|全cg存档|全CG存档|game|lib|renpy|\.git|node_modules)$/i;
const NON_GAME_CHILD_RE = /^(.*_data|data|assets|beyondassets|plugins?|runtimes?|locales?|buildhost.*|libraries|logs?|temp|cache|config|settings|publish|resources?|webview.*|thirdparty|3rdparty|bin|bin32|bin64|tools?|utilities?|support|redist)$/i;
const GAME_DATA_EXT = new Set(['.xp3', '.pac', '.arc', '.int', '.pck', '.pfs', '.hfa', '.noa', '.rpy', '.pak', '.rgss3a', '.ks', '.assets', '.bundle', '.dat', '.wav', '.ogg']);
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);
const README_EXT = new Set(['.txt', '.md', '.html', '.htm']);

function createScanner({ fetchVersionInfo = null } = {}) {
  async function listRootFolders(root) {
    if (!isDirectory(root)) {
      throw new AppError('库目录不存在：' + root, 400, 'ROOT_NOT_FOUND');
    }
    const entries = await fsp.readdir(root, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => !/^(\$|\.|System Volume Information$)/i.test(name))
      .sort(naturalCompare);
  }

  async function inspectFolder(folderPath) {
    const folderName = path.basename(folderPath);
    const result = {
      folderPath,
      folderName,
      candidates: [],
      topFiles: [],
      readmeText: '',
      readmeName: '',
      hasGameData: false,
      imageFiles: [],
    };

    let rootEntries = [];
    try {
      rootEntries = await fsp.readdir(folderPath, { withFileTypes: true });
    } catch {
      return result;
    }

    for (const entry of rootEntries) {
      if (!entry.isFile()) continue;
      result.topFiles.push(entry.name);
      const extension = path.extname(entry.name).toLowerCase();
      if (IMAGE_EXT.has(extension)) {
        result.imageFiles.push(path.join(folderPath, entry.name));
      }
    }
    result.topFiles = result.topFiles.sort(naturalCompare).slice(0, 120);

    async function walk(directory, depth, relativeDir, fromRoot) {
      let entries = [];
      try {
        entries = await fsp.readdir(directory, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const absolute = path.join(directory, entry.name);
        const relative = relativeDir ? relativeDir + '/' + entry.name : entry.name;
        if (entry.isDirectory()) {
          if (depth >= 3) continue;
          if (SKIP_DIR_RE.test(entry.name)) continue;
          await walk(absolute, depth + 1, relative, false);
          continue;
        }
        if (!entry.isFile()) continue;
        const extension = path.extname(entry.name).toLowerCase();
        if (GAME_DATA_EXT.has(extension)) result.hasGameData = true;
        if (extension === '.exe' || extension === '.bat' || extension === '.cmd' || extension === '.lnk') {
          let stat = null;
          try {
            stat = await fsp.stat(absolute);
          } catch {
            // Missing file while scanning should not fail the folder.
          }
          result.candidates.push({
            path: relative,
            name: entry.name,
            ext: extension,
            depth,
            size: stat?.size || 0,
            mtime: stat?.mtimeMs || 0,
          });
        } else if (fromRoot && IMAGE_EXT.has(extension)) {
          result.imageFiles.push(absolute);
        }
      }
    }

    await walk(folderPath, 0, '', true);
    result.imageFiles = [...new Set(result.imageFiles)].slice(0, 80);
    return result;
  }

  async function collectReadmes(folderPath, topFiles) {
    const scored = [];
    for (const name of topFiles) {
      const extension = path.extname(name).toLowerCase();
      if (!README_EXT.has(extension)) continue;
      const absolute = path.join(folderPath, name);
      let stat = null;
      try {
        stat = await fsp.stat(absolute);
      } catch {
        // Skip unreadable candidates.
      }
      if (!stat || !stat.isFile() || stat.size === 0 || stat.size > 900 * 1024) continue;
      let score = 0;
      if (/(readme|请读我|说明|説明|汉化|关于|關於|攻略|はじめに|お読み|read\s*me|start)/i.test(name)) score += 80;
      if (/(patch|update|更新|卸载|uninstall|log|error)/i.test(name)) score -= 60;
      if (/\.html?$/i.test(name)) score -= 6;
      scored.push({ name, absolute, size: stat.size, score });
    }
    scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

    let text = '';
    let used = '';
    for (const item of scored.slice(0, 3)) {
      try {
        const buffer = await fsp.readFile(item.absolute);
        let decoded = decodeSmart(buffer, item.name);
        if (/\.html?$/i.test(item.name)) decoded = stripHtml(decoded);
        decoded = decoded.replace(/\u0000/g, '').replace(/\s+/g, ' ').trim();
        if (!decoded) continue;
        if (used) text += '\n\n';
        text += `【${item.name}】\n` + decoded.slice(0, 1800);
        used = used ? used + ' / ' + item.name : item.name;
        if (text.length > 5000) break;
      } catch {
        // A bad README should not fail scanning.
      }
    }
    return { text: text.slice(0, 5000), name: used };
  }

  async function detectGame(folderPath, { withMeta = false } = {}) {
    const inspected = await inspectFolder(folderPath);
    const readmes = await collectReadmes(folderPath, inspected.topFiles);
    inspected.readmeText = readmes.text;
    inspected.readmeName = readmes.name;
    const hints = readmeHints(readmes.text);

    if (withMeta && inspected.candidates.length > 0 && fetchVersionInfo) {
      const forMeta = inspected.candidates.map((candidate) => ({ ...candidate, folderPath }));
      await fetchVersionInfo(forMeta);
      const byPath = new Map(forMeta.map((candidate) => [candidate.path, candidate]));
      inspected.candidates = inspected.candidates.map((candidate) => ({
        ...candidate,
        ...(byPath.get(candidate.path) || {}),
      }));
    }

    const scored = inspected.candidates.map((candidate) =>
      scoreCandidate(candidate, inspected.folderName, hints),
    );
    const usable = scored.filter(
      (candidate) =>
        !UTILITY_RE.test(candidate.name.toLowerCase()) &&
        !HELPER_RE.test(candidate.name.toLowerCase()) &&
        candidate.score > -100,
    );
    const pool = usable.length ? usable : scored;
    pool.sort((a, b) => b.score - a.score || naturalCompare(b.path, a.path));
    const selected = pool.slice(0, 24);

    return {
      ...inspected,
      candidates: selected,
      lowConfidence: !usable.length || selected.length === 0 || selected[0].score < 10,
    };
  }

  function usableUnitCandidate(info) {
    return (
      (info.candidates || []).find((candidate) => {
        const nameLower = candidate.name.toLowerCase();
        if (UTILITY_RE.test(nameLower) || HELPER_RE.test(nameLower)) return false;
        if (candidate.score <= -100) return false;
        const absolute = resolveRel(info.folderPath, candidate.path);
        return !!(absolute && isInside(info.folderPath, absolute) && isFile(absolute));
      }) || null
    );
  }

  async function hydrateUnit(info) {
    const fresh = await detectGame(info.folderPath, { withMeta: true });
    Object.assign(info, fresh);
    return info;
  }

  async function detectGameUnits(folderPath, { withMeta = false, depth = 0 } = {}) {
    const info = await detectGame(folderPath, { withMeta: false });
    const direct = (info.candidates || []).find(
      (candidate) =>
        candidate.depth === 0 && usableUnitCandidate({ ...info, candidates: [candidate] }),
    );
    if (direct || depth >= 2) {
      if (withMeta) await hydrateUnit(info);
      return [info];
    }

    let childNames = [];
    try {
      const entries = await fsp.readdir(folderPath, { withFileTypes: true });
      childNames = entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .filter(
          (name) =>
            !SKIP_DIR_RE.test(name) &&
            !NON_GAME_CHILD_RE.test(name) &&
            !/^(\$|\.)/.test(name),
        )
        .slice(0, 16);
    } catch {
      return [info];
    }
    if (!childNames.length) {
      if (withMeta) await hydrateUnit(info);
      return [info];
    }

    const units = [];
    for (const name of childNames) {
      const childUnits = await detectGameUnits(path.join(folderPath, name), {
        withMeta: false,
        depth: depth + 1,
      });
      for (const unit of childUnits) {
        if (usableUnitCandidate(unit)) units.push(unit);
      }
    }
    if (units.length < 2) {
      if (withMeta) await hydrateUnit(info);
      return [info];
    }
    if (withMeta) {
      for (const unit of units) await hydrateUnit(unit);
    }
    return units;
  }

  function entrySignature(folderPath, entryRel) {
    if (!entryRel) return '';
    const absolute = resolveRel(folderPath, entryRel);
    if (!absolute || !isFile(absolute)) return '';
    try {
      const stat = fs.statSync(absolute);
      const descriptor = fs.openSync(absolute, 'r');
      const buffer = Buffer.alloc(Math.min(65536, stat.size));
      fs.readSync(descriptor, buffer, 0, buffer.length, 0);
      fs.closeSync(descriptor);
      return crypto
        .createHash('sha1')
        .update(String(stat.size))
        .update(path.basename(absolute))
        .update(buffer)
        .digest('hex');
    } catch {
      return '';
    }
  }

  function infoSignature(info) {
    const candidate = usableUnitCandidate(info) || (info.candidates || [])[0];
    return candidate ? entrySignature(info.folderPath, candidate.path) : '';
  }

  return {
    SKIP_DIR_RE,
    NON_GAME_CHILD_RE,
    GAME_DATA_EXT,
    IMAGE_EXT,
    README_EXT,
    listRootFolders,
    inspectFolder,
    collectReadmes,
    detectGame,
    usableUnitCandidate,
    detectGameUnits,
    entrySignature,
    infoSignature,
  };
}

module.exports = { createScanner };
