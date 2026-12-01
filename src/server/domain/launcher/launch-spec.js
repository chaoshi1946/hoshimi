'use strict';

const path = require('node:path');
const { AppError } = require('../../shared/errors');
const { isDirectory, isFile, isInside, resolveRel } = require('../../shared/path-utils');
const { splitArgs } = require('./args');

function resolveLaunchTarget(game) {
  if (!isDirectory(game.folderPath)) {
    throw new AppError('游戏目录不存在', 404, 'FOLDER_MISSING');
  }
  if (!game.entry) {
    throw new AppError('还没有为这个游戏设置启动入口', 400, 'NO_ENTRY');
  }
  const absolute = resolveRel(game.folderPath, game.entry);
  if (!absolute || !isInside(game.folderPath, absolute) || !isFile(absolute)) {
    throw new AppError('启动入口不存在：' + game.entry, 404, 'ENTRY_MISSING');
  }
  return {
    file: absolute,
    extension: path.extname(absolute).toLowerCase(),
    args: splitArgs(game.args),
    workingDirectory: path.dirname(absolute),
    gameDirectory: game.folderPath,
  };
}

function buildElevatedCommand(target) {
  const psArgs = target.args.map((arg) => "'" + String(arg).replace(/'/g, "''") + "'").join(',');
  const script = `Start-Process -FilePath '${target.file.replace(/'/g, "''")}' -WorkingDirectory '${target.workingDirectory.replace(/'/g, "''")}' -Verb RunAs${psArgs ? ' -ArgumentList ' + psArgs : ''}`;
  return {
    executable: 'powershell.exe',
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
    options: { detached: true, stdio: 'ignore', windowsHide: true },
  };
}

function buildDirectCommand(target) {
  if (target.extension === '.exe') {
    return {
      executable: target.file,
      args: target.args,
      options: {
        cwd: target.workingDirectory,
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      },
    };
  }
  if (target.extension === '.bat' || target.extension === '.cmd') {
    return {
      executable: 'cmd.exe',
      args: ['/d', '/c', target.file, ...target.args],
      options: {
        cwd: target.gameDirectory,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      },
    };
  }
  return {
    executable: 'cmd.exe',
    args: ['/c', 'start', '', target.file, ...target.args],
    options: {
      cwd: target.gameDirectory,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    },
  };
}

module.exports = { resolveLaunchTarget, buildElevatedCommand, buildDirectCommand };
