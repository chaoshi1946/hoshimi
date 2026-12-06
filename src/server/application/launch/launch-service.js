'use strict';

const { spawn: defaultSpawn } = require('node:child_process');
const {
  resolveLaunchTarget,
  buildElevatedCommand,
  buildDirectCommand,
} = require('../../domain/launcher/launch-spec');

class LaunchService {
  constructor({
    running,
    save,
    log,
    now = Date.now,
    spawn = defaultSpawn,
    processMonitor = null,
    pollIntervalMs = 2000,
    windowGraceMs = 15000,
    minDurationSeconds = 3,
    setIntervalFn = setInterval,
    clearIntervalFn = clearInterval,
  }) {
    this.running = running;
    this.save = save;
    this.log = log;
    this.now = now;
    this.spawn = spawn;
    this.processMonitor = processMonitor;
    this.pollIntervalMs = pollIntervalMs;
    this.windowGraceMs = windowGraceMs;
    this.minDurationSeconds = minDurationSeconds;
    this.setIntervalFn = setIntervalFn;
    this.clearIntervalFn = clearIntervalFn;
    this.pollTimer = null;
    this.polling = false;
  }

  launch(game) {
    const target = resolveLaunchTarget(game);
    if (game.runAsAdmin) {
      const command = buildElevatedCommand(target);
      const child = this.spawn(command.executable, command.args, command.options);
      child.on('error', (error) => this.log('管理员启动失败：' + error.message));
      child.unref();
      game.lastPlayedAt = this.now();
      game.playCount = (game.playCount || 0) + 1;
      game.updatedAt = this.now();
      this.save();
      return { elevated: true, pid: null };
    }

    const command = buildDirectCommand(target);
    const child = this.spawn(command.executable, command.args, command.options);

    const startedAt = this.now();
    const session = {
      child,
      pid: child.pid,
      startedAt,
      lastSeenAt: startedAt,
      childGone: false,
      childExitedAt: null,
      game,
    };
    this.running.set(game.id, session);
    game.lastPlayedAt = startedAt;
    game.playCount = (game.playCount || 0) + 1;
    game.updatedAt = startedAt;
    this.save();
    this.ensurePolling();

    child.on('error', (error) => {
      session.childGone = true;
      session.childExitedAt = this.now();
      this.log(`启动「${game.name}」失败：${error.message}`);
      game.aiError = null;
      if (!this.processMonitor) this.finalize(game.id, session);
    });
    child.on('exit', () => {
      session.childGone = true;
      session.childExitedAt = this.now();
      session.lastSeenAt = Math.max(session.lastSeenAt, session.childExitedAt);
      if (!this.processMonitor) this.finalize(game.id, session);
    });

    this.log(`启动「${game.name}」：${target.file}`);
    return { elevated: false, pid: child.pid || null };
  }

  ensurePolling() {
    if (!this.processMonitor || this.pollTimer) return;
    this.pollTimer = this.setIntervalFn(() => this.pollSessions(), this.pollIntervalMs);
    if (this.pollTimer && typeof this.pollTimer.unref === 'function') this.pollTimer.unref();
  }

  stopPollingIfIdle() {
    if (this.running.size || !this.pollTimer) return;
    this.clearIntervalFn(this.pollTimer);
    this.pollTimer = null;
  }

  async pollSessions() {
    if (!this.processMonitor || this.polling) return;
    this.polling = true;
    try {
      for (const [id, session] of Array.from(this.running.entries())) {
        if (!this.running.has(id)) continue;
        const now = this.now();
        let alive = !session.childGone;
        if (!alive && this.processMonitor) {
          let windows = null;
          try {
            windows = await this.processMonitor(session.game.folderPath);
          } catch (error) {
            this.log(`检查游戏窗口失败：${error.message}`);
          }
          const windowAlive = Array.isArray(windows)
            && windows.some((item) => Number(item.window) > 0);
          if (windowAlive) {
            alive = true;
          } else if (session.childExitedAt !== null
            && now - session.childExitedAt >= this.windowGraceMs) {
            this.finalize(id, session);
            continue;
          }
        }
        if (alive) session.lastSeenAt = now;
      }
    } finally {
      this.polling = false;
      this.stopPollingIfIdle();
    }
  }

  finalize(id, session) {
    const game = session.game;
    const info = this.running.get(id);
    this.running.delete(id);
    if (!info) return;
    const duration = Math.max(0, Math.round((session.lastSeenAt - session.startedAt) / 1000));
    if (duration >= this.minDurationSeconds) {
      game.playSeconds = (game.playSeconds || 0) + duration;
    }
    game.updatedAt = this.now();
    this.save();
    this.log(`「${game.name}」已退出，本次 ${duration}s`);
    this.stopPollingIfIdle();
  }
}

module.exports = { LaunchService };
