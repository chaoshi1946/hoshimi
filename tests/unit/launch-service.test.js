'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { LaunchService } = require('../../src/server/application/launch/launch-service');

class FakeChild extends EventEmitter {
  constructor(pid = 123) {
    super();
    this.pid = pid;
    this.unrefCalled = false;
  }

  unref() {
    this.unrefCalled = true;
  }
}

function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-launch-service-'));
  fs.writeFileSync(path.join(folder, 'game.exe'), 'fixture');
  return folder;
}

function setup({ runAsAdmin = false, pid = 123 } = {}) {
  let clock = 1000;
  let saves = 0;
  const logs = [];
  const children = [];
  const spawn = (executable, args, options) => {
    const child = new FakeChild(pid);
    children.push({ child, executable, args, options });
    return child;
  };
  const running = new Map();
  const service = new LaunchService({
    running,
    save: () => { saves += 1; },
    log: (line) => logs.push(line),
    now: () => clock,
    spawn,
  });
  const folder = fixture();
  const game = {
    id: 'g_test',
    name: 'Test',
    folderPath: folder,
    entry: 'game.exe',
    args: '--window',
    playCount: 0,
    playSeconds: 0,
    runAsAdmin,
  };
  return {
    service,
    game,
    running,
    children,
    logs,
    saves: () => saves,
    advance: (ms) => { clock += ms; },
    cleanup: () => fs.rmSync(folder, { recursive: true, force: true }),
  };
}

test('launch records the running child and play count', () => {
  const ctx = setup();
  const result = ctx.service.launch(ctx.game);
  assert.equal(result.elevated, false);
  assert.equal(result.pid, 123);
  assert.equal(ctx.running.has('g_test'), true);
  assert.equal(ctx.game.playCount, 1);
  assert.equal(ctx.game.lastPlayedAt, 1000);
  assert.equal(ctx.saves(), 1);
  ctx.cleanup();
});

test('exit adds play time only after three seconds', () => {
  const ctx = setup();
  ctx.service.launch(ctx.game);
  ctx.advance(5000);
  ctx.children[0].child.emit('exit', 0);
  assert.equal(ctx.game.playSeconds, 5);
  assert.equal(ctx.running.has('g_test'), false);
  assert.equal(ctx.logs.some((line) => line.includes('本次 5s')), true);
  ctx.cleanup();
});

test('short launches are not counted as play time', () => {
  const ctx = setup();
  ctx.service.launch(ctx.game);
  ctx.advance(2000);
  ctx.children[0].child.emit('exit', 0);
  assert.equal(ctx.game.playSeconds, 0);
  ctx.cleanup();
});

test('elevated launch spawns PowerShell without tracking a pid', () => {
  const ctx = setup({ runAsAdmin: true });
  const result = ctx.service.launch(ctx.game);
  assert.equal(result.elevated, true);
  assert.equal(result.pid, null);
  assert.equal(ctx.running.size, 0);
  assert.equal(ctx.children[0].executable, 'powershell.exe');
  assert.equal(ctx.children[0].child.unrefCalled, true);
  assert.equal(ctx.game.playCount, 1);
  ctx.cleanup();
});

test('spawn errors remove the running entry', () => {
  const ctx = setup();
  ctx.service.launch(ctx.game);
  ctx.children[0].child.emit('error', new Error('boom'));
  assert.equal(ctx.running.has('g_test'), false);
  assert.equal(ctx.logs.some((line) => line.includes('boom')), true);
  ctx.cleanup();
});
