'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createScanner } = require('../../src/server/domain/scanning/folder-scanner');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-scan-'));
  const game = path.join(root, 'Sakura_no_Uta_ver1.2');
  fs.mkdirSync(game, { recursive: true });
  fs.writeFileSync(path.join(game, 'game_zh.exe'), Buffer.alloc(2 * 1024 * 1024));
  fs.writeFileSync(path.join(game, 'setup.exe'), Buffer.alloc(300 * 1024));
  fs.writeFileSync(path.join(game, 'readme.txt'), '双击 game_zh.exe 启动游戏');
  fs.writeFileSync(path.join(game, 'cover.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  return { root, game };
}

test('inspectFolder matches the legacy scan shape', async () => {
  const { root, game } = fixture();
  const scanner = createScanner();
  const info = await scanner.inspectFolder(game);
  assert.equal(info.folderName, 'Sakura_no_Uta_ver1.2');
  assert.equal(info.candidates.length, 2);
  assert.equal(info.topFiles.includes('readme.txt'), true);
  assert.equal(info.imageFiles.length, 1);
  assert.equal(info.hasGameData, false);
  fs.rmSync(root, { recursive: true, force: true });
});

test('detectGame picks the Chinese executable and keeps README hints', async () => {
  const { root, game } = fixture();
  const scanner = createScanner();
  const info = await scanner.detectGame(game);
  assert.equal(info.candidates[0].name, 'game_zh.exe');
  assert.ok(info.candidates[0].reasons.includes('汉化 / 中文命名'));
  assert.equal(info.lowConfidence, false);
  assert.match(info.readmeText, /启动游戏/);
  fs.rmSync(root, { recursive: true, force: true });
});

test('listRootFolders hides system folders and sorts naturally', async () => {
  const { root } = fixture();
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, 'Game 10'));
  fs.mkdirSync(path.join(root, 'Game 2'));
  const scanner = createScanner();
  const names = await scanner.listRootFolders(root);
  assert.equal(names.includes('.git'), false);
  assert.deepEqual(names, ['Game 2', 'Game 10', 'Sakura_no_Uta_ver1.2']);
  fs.rmSync(root, { recursive: true, force: true });
});
