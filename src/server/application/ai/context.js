'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { decodeSmart, stripHtml } = require('../../domain/text/decoder');
const README_EXT = new Set(['.txt', '.md', '.html', '.htm']);

function buildAiContext(game) {
  const topFiles = [];
  try {
    for (const entry of fs.readdirSync(game.folderPath, { withFileTypes: true })) {
      if (entry.isFile()) topFiles.push(entry.name);
      else if (entry.isDirectory() && topFiles.length < 40) topFiles.push(entry.name + '/');
      if (topFiles.length >= 50) break;
    }
  } catch {
    // A missing folder still yields a usable partial context.
  }
  let readmeText = '';
  let readmeName = '';
  try {
    const readmes = collectReadmesSync(game.folderPath, topFiles.filter((name) => !name.endsWith('/')));
    readmeText = readmes.text;
    readmeName = readmes.name;
  } catch {
    // Ignore unreadable README files.
  }
  return {
    folder: game.folderName,
    candidates: (game.candidates || []).slice(0, 8).map((candidate) => ({
      path: candidate.path,
      sizeMB: +(candidate.size / 1024 / 1024).toFixed(1),
      description: candidate.fileDescription || '',
      product: candidate.productName || '',
    })),
    files: topFiles.slice(0, 40),
    readme: readmeText
      ? {
          name: readmeName,
          title: extractReadmeTitle(readmeText),
          text: readmeText.slice(0, 1500),
        }
      : null,
  };
}

function extractReadmeTitle(text) {
  if (!text) return '';
  const lines = String(text).replace(/\r/g, '').split('\n');
  for (const raw of lines) {
    const line = raw
      .trim()
      .replace(/^[【\[「『《]/, '')
      .replace(/[】\]」』》]$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (line.length < 2 || line.length > 80) continue;
    if (/^[=\-_*#·.─━\s]+$/.test(line)) continue;
    if (
      /^(readme|read me|请读我|说明|説明|汉化说明|汉化說明|关于|關於|安装|安裝|启动|啟動|運行|运行|操作|目录|目錄|游戏|遊戲|解压|解壓|注意|版权|版權|更新|patch|update|http|www\.)/i.test(
        line,
      )
    ) {
      continue;
    }
    if (/^【[^】]+】$/.test(line)) continue;
    if (!/[\u3040-\u30ff\u4e00-\u9fffA-Za-z]/.test(line)) continue;
    if (/[。！？!?]$/.test(line) && line.length > 40) continue;
    return line;
  }
  return '';
}

function collectReadmesSync(folderPath, topFiles) {
  const scored = [];
  for (const name of topFiles) {
    const extension = path.extname(name).toLowerCase();
    if (!README_EXT.has(extension)) continue;
    const absolute = path.join(folderPath, name);
    let stat = null;
    try {
      stat = fs.statSync(absolute);
    } catch {
      // Ignore unreadable files.
    }
    if (!stat || !stat.isFile() || stat.size === 0 || stat.size > 900 * 1024) continue;
    let score = 0;
    if (/(readme|请读我|说明|説明|汉化|关于|關於|攻略|はじめに|お読み|read\s*me|start)/i.test(name)) score += 80;
    if (/(patch|update|更新|卸载|uninstall|log|error)/i.test(name)) score -= 60;
    scored.push({ name, absolute, score });
  }
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  let text = '';
  let used = '';
  for (const item of scored.slice(0, 3)) {
    try {
      let decoded = decodeSmart(fs.readFileSync(item.absolute), item.name);
      if (/\.html?$/i.test(item.name)) decoded = stripHtml(decoded);
      decoded = decoded.replace(/\u0000/g, '').replace(/\s+/g, ' ').trim();
      if (!decoded) continue;
      if (used) text += '\n\n';
      text += `【${item.name}】\n` + decoded.slice(0, 1800);
      used = used ? used + ' / ' + item.name : item.name;
      if (text.length > 5000) break;
    } catch {
      // Keep trying the remaining README files.
    }
  }
  return { text: text.slice(0, 5000), name: used };
}

module.exports = { buildAiContext, extractReadmeTitle, collectReadmesSync };
