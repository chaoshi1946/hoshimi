'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildAiContext, extractReadmeTitle } = require('../../src/server/application/ai/context');

test('buildAiContext lists files and reads a README title', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-context-'));
  fs.writeFileSync(path.join(folder, 'game.exe'), 'x');
  fs.writeFileSync(path.join(folder, 'README.txt'), '月姬\n这是一部作品。\n');
  fs.mkdirSync(path.join(folder, 'data'));
  const context = buildAiContext({
    folderName: 'Game',
    folderPath: folder,
    candidates: [{ path: 'game.exe', size: 1024 * 1024, fileDescription: 'Desc', productName: 'Prod' }],
  });
  assert.equal(context.folder, 'Game');
  assert.equal(context.candidates[0].sizeMB, 1);
  assert.equal(context.files.includes('game.exe'), true);
  assert.equal(context.files.includes('data/'), true);
  assert.equal(context.readme.title.startsWith('月姬'), true);
  assert.match(context.readme.text, /这是一部作品/);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('buildAiContext tolerates a missing folder', () => {
  const context = buildAiContext({ folderName: 'Missing', folderPath: 'C:\\missing', candidates: [] });
  assert.equal(context.folder, 'Missing');
  assert.deepEqual(context.files, []);
  assert.equal(context.readme, null);
});

test('extractReadmeTitle skips headings and finds a title', () => {
  assert.equal(extractReadmeTitle('说明\n【汉化说明】\n魔法少女ノ魔女裁判\n正文'), '魔法少女ノ魔女裁判');
  assert.equal(extractReadmeTitle(''), '');
});
