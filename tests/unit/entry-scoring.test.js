'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  readmeHints,
  scoreCandidate,
  nameKey,
} = require('../../src/server/domain/game/entry-scoring');

const base = {
  name: 'game.exe',
  path: 'game.exe',
  ext: '.exe',
  depth: 0,
  size: 8 * 1024 * 1024,
};

test('readmeHints prefers run lines and penalizes installers', () => {
  const hints = readmeHints('双击 game_zh.exe 启动游戏\n运行 setup.exe 安装');
  assert.ok(hints.get('game_zh.exe') > 20);
  assert.ok((hints.get('setup.exe') ?? 0) <= 0);
});

test('scoreCandidate keeps Chinese entry weighting', () => {
  const chinese = scoreCandidate({ ...base, name: 'game_zh.exe' }, 'Game', new Map());
  const english = scoreCandidate({ ...base, name: 'game.exe' }, 'Game', new Map());
  assert.ok(chinese.score > english.score);
  assert.ok(chinese.reasons.includes('汉化 / 中文命名'));
});

test('scoreCandidate rejects utilities and rewards root entries', () => {
  const utility = scoreCandidate({ ...base, name: 'unins000.exe' }, 'Game', new Map());
  const nested = scoreCandidate({ ...base, name: 'game.exe', depth: 2 }, 'Game', new Map());
  const root = scoreCandidate({ ...base, name: 'game.exe' }, 'Game', new Map());
  assert.ok(utility.score < -100);
  assert.ok(root.score > nested.score);
});

test('nameKey normalizes versioned folder names', () => {
  assert.equal(nameKey('Sakura_no_Uta_ver1.2'), 'sakuranouta');
});
