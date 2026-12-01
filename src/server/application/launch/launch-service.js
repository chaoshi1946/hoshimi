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
    minDurationSeconds = 3,
  }) {
    this.running = running;
    this.save = save;
    this.log = log;
    this.now = now;
    this.spawn = spawn;
    this.minDurationSeconds = minDurationSeconds;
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
    this.running.set(game.id, { child, pid: child.pid, startedAt });
    game.lastPlayedAt = startedAt;
    game.playCount = (game.playCount || 0) + 1;
    game.updatedAt = startedAt;
    this.save();

    child.on('error', (error) => {
      this.running.delete(game.id);
      this.log(`启动「${game.name}」失败：${error.message}`);
      game.aiError = null;
    });
    child.on('exit', () => {
      const info = this.running.get(game.id);
      this.running.delete(game.id);
      if (!info) return;
      const duration = Math.max(0, Math.round((this.now() - info.startedAt) / 1000));
      if (duration >= this.minDurationSeconds) {
        game.playSeconds = (game.playSeconds || 0) + duration;
      }
      game.updatedAt = this.now();
      this.save();
      this.log(`「${game.name}」已退出，本次 ${duration}s`);
    });

    this.log(`启动「${game.name}」：${target.file}`);
    return { elevated: false, pid: child.pid || null };
  }
}

module.exports = { LaunchService };
