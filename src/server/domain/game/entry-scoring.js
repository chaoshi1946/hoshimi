'use strict';

const path = require('node:path');
const { cleanFolderName } = require('./identity');

const CN_RE = /(汉化|中文|简体|繁體|繁体|chs|chinese|(?<![a-z])zh(?![a-z])|(?<![a-z])cn(?![a-z])|(?<![a-z])sc(?![a-z])|(?<![a-z])sch(?![a-z])|(?<![a-z])tw(?![a-z]))/i;
const SIMPLIFIED_RE = /[汉简体仪领园图书馆战龙门术无圣爱长开关发现实际这请谢们么样应该还进运]/;
const UTILITY_RE = /^(unins|uninstall|setup|install|dxsetup|dxwebsetup|vcredist|vc_redist|unitycrashhandler|python|pythonw|zsync|zsyncmake)|(config|setting|環境設定|エンジン設定|supporttools|pcinformation|bhvc|esufor|isesufor|ファイル破損|checktool|updater|update\b|patch|repair|uninstall|アンインストール|卸载汉化)/i;
const HELPER_RE = /(useless|crash|zfgamebrowser|deployment|restartagent|createdump|unins|uninstall|dxsetup|dxwebsetup|vcredist|vc_redist|unitycrashhandler|pythonw?|zsync)/i;

function readmeHints(text) {
  const hints = new Map();
  if (!text) return hints;
  const lines = String(text).split(/[\r\n]+/);
  for (const line of lines) {
    const expression = /([A-Za-z0-9_\-\.\u3040-\u30ff\u4e00-\u9fff]+\.exe)/gi;
    let match;
    while ((match = expression.exec(line))) {
      const name = path.basename(match[1]).toLowerCase();
      let delta = 6;
      const run = /(起動|启动|啟動|実行|运行|開始|开始|play|start)/i.test(line);
      const install = /(インストール|安装|install|セットアップ|setup|卸载|uninstall)/i.test(line);
      if (run) delta += 22;
      if (run && /(ゲーム|游戏|遊戲|game)/i.test(line)) delta += 10;
      if (install) delta -= 32;
      hints.set(name, Math.max(hints.get(name) || 0, delta));
    }
  }
  return hints;
}

function normalizeForMatch(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]/g, '');
}

function scoreCandidate(candidate, folderName, hints) {
  const reasons = [];
  const rawName = candidate.name;
  const nameLower = rawName.toLowerCase();
  const description = `${candidate.fileDescription || ''} ${candidate.productName || ''}`.trim();
  const descriptionLower = description.toLowerCase();
  let score = 0;

  const chineseName = CN_RE.test(nameLower) || SIMPLIFIED_RE.test(rawName);
  const chineseDescription = CN_RE.test(descriptionLower) || /中文|汉化|简体|繁体/.test(description);
  if (chineseName) {
    score += 60;
    reasons.push('汉化 / 中文命名');
  } else if (chineseDescription) {
    score += 45;
    reasons.push('中文版本信息');
  }

  if (candidate.depth === 0) {
    score += 15;
    reasons.push('根目录入口');
  } else {
    score -= candidate.depth * 7;
  }

  if (candidate.size >= 20 * 1024 * 1024) score += 21;
  else if (candidate.size >= 2 * 1024 * 1024) score += 16;
  else if (candidate.size >= 300 * 1024) score += 8;
  else if (candidate.size > 0 && candidate.size < 50 * 1024) score -= 10;

  const folderNorm = normalizeForMatch(folderName);
  const candidateNorm = normalizeForMatch(rawName.replace(/\.[^.]+$/, ''));
  let prefix = 0;
  while (
    prefix < folderNorm.length &&
    prefix < candidateNorm.length &&
    folderNorm[prefix] === candidateNorm[prefix]
  ) {
    prefix++;
  }
  if (prefix >= 6) {
    score += Math.min(25, 8 + prefix);
    reasons.push('与文件夹同名');
  }

  if (/(64|x64)/i.test(nameLower)) {
    score += 5;
    reasons.push('64 位');
  }
  if (/crack/i.test(nameLower)) {
    score -= 12;
    reasons.push('破解入口');
  }
  if (/bootstrap/i.test(nameLower)) {
    score -= 25;
    reasons.push('引导程序');
  }
  if (/startup/i.test(nameLower)) {
    score -= 8;
  }
  if (candidate.ext === '.lnk') {
    score += 6;
    reasons.push('快捷方式');
  } else if (candidate.ext === '.bat' || candidate.ext === '.cmd') {
    score -= 12;
  }
  if (/(修正|patch|セットアップ|インストール|アンインストール|サポート|設定ツール|install|uninstall)/i.test(description)) {
    score -= 45;
    reasons.push('补丁 / 工具');
  }
  if (UTILITY_RE.test(nameLower)) {
    score -= 160;
    reasons.push('系统工具');
  }
  if (HELPER_RE.test(nameLower)) {
    score -= 140;
    reasons.push('辅助程序');
  }

  const hint = hints.get(nameLower);
  if (hint) {
    score += hint;
    if (hint > 0) reasons.push('README 指向');
  }
  return { ...candidate, score, reasons };
}

function nameKey(value) {
  return normalizeForMatch(cleanFolderName(value || ''));
}

module.exports = {
  CN_RE,
  SIMPLIFIED_RE,
  UTILITY_RE,
  HELPER_RE,
  readmeHints,
  normalizeForMatch,
  scoreCandidate,
  nameKey,
};
