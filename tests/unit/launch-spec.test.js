'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  resolveLaunchTarget,
  buildDirectCommand,
  buildElevatedCommand,
} = require('../../src/server/domain/launcher/launch-spec');

function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoshimi-launch-'));
  fs.writeFileSync(path.join(folder, 'game.exe'), 'fixture');
  fs.writeFileSync(path.join(folder, 'run.bat'), 'fixture');
  return folder;
}

test('resolveLaunchTarget validates and resolves an entry', () => {
  const folder = fixture();
  const target = resolveLaunchTarget({
    folderPath: folder,
    entry: 'game.exe',
    args: '"--window" -lang=jp',
  });
  assert.equal(target.file, path.join(folder, 'game.exe'));
  assert.equal(target.extension, '.exe');
  assert.deepEqual(target.args, ['--window', '-lang=jp']);
  assert.equal(target.workingDirectory, folder);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('resolveLaunchTarget rejects missing folders and entries', () => {
  assert.throws(
    () => resolveLaunchTarget({ folderPath: 'D:\\missing', entry: 'a.exe', args: '' }),
    (error) => error.code === 'FOLDER_MISSING',
  );
  const folder = fixture();
  assert.throws(
    () => resolveLaunchTarget({ folderPath: folder, entry: 'missing.exe', args: '' }),
    (error) => error.code === 'ENTRY_MISSING',
  );
  assert.throws(
    () => resolveLaunchTarget({ folderPath: folder, entry: '', args: '' }),
    (error) => error.code === 'NO_ENTRY',
  );
  fs.rmSync(folder, { recursive: true, force: true });
});

test('direct commands preserve exe and bat behavior', () => {
  const folder = fixture();
  const exe = resolveLaunchTarget({ folderPath: folder, entry: 'game.exe', args: '--a 1' });
  const exeCommand = buildDirectCommand(exe);
  assert.equal(exeCommand.executable, exe.file);
  assert.deepEqual(exeCommand.args, ['--a', '1']);
  assert.equal(exeCommand.options.cwd, folder);
  assert.equal(exeCommand.options.windowsHide, false);

  const bat = resolveLaunchTarget({ folderPath: folder, entry: 'run.bat', args: '' });
  const batCommand = buildDirectCommand(bat);
  assert.equal(batCommand.executable, 'cmd.exe');
  assert.deepEqual(batCommand.args, ['/d', '/c', bat.file]);
  assert.equal(batCommand.options.windowsHide, true);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('elevated command quotes paths and args for PowerShell', () => {
  const folder = fixture();
  const target = resolveLaunchTarget({
    folderPath: folder,
    entry: 'game.exe',
    args: '"D:\\A B\\file.txt"',
  });
  const command = buildElevatedCommand(target);
  assert.equal(command.executable, 'powershell.exe');
  const script = command.args.at(-1);
  assert.match(script, /Start-Process/);
  assert.match(script, /-Verb RunAs/);
  assert.match(script, /A B/);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('game launch strips the Electron node-mode environment variable', () => {
  const previous = process.env.ELECTRON_RUN_AS_NODE;
  process.env.ELECTRON_RUN_AS_NODE = '1';
  try {
    const folder = fixture();
    const target = resolveLaunchTarget({ folderPath: folder, entry: 'game.exe', args: '' });
    assert.equal(buildDirectCommand(target).options.env.ELECTRON_RUN_AS_NODE, undefined);
    assert.equal(buildElevatedCommand(target).options.env.ELECTRON_RUN_AS_NODE, undefined);
    fs.rmSync(folder, { recursive: true, force: true });
  } finally {
    if (previous === undefined) delete process.env.ELECTRON_RUN_AS_NODE;
    else process.env.ELECTRON_RUN_AS_NODE = previous;
  }
});

test('elevated command without args uses raw path through cmd start', () => {
  const folder = fixture();
  const target = resolveLaunchTarget({ folderPath: folder, entry: 'game.exe', args: '' });
  const command = buildElevatedCommand(target);
  assert.equal(command.executable, 'cmd.exe');
  assert.deepEqual(command.args, ['/d', '/c', 'start', '', target.file]);
  fs.rmSync(folder, { recursive: true, force: true });
});