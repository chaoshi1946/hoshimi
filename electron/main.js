'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const http = require('node:http');
const { spawn, execFileSync } = require('node:child_process');
const { app, BrowserWindow, ipcMain, shell, Menu, Tray, Notification, screen, nativeTheme, globalShortcut } = require('electron');

const rootDir = app.isPackaged ? path.dirname(process.resourcesPath) : path.resolve(__dirname, '..');
const appPath = app.isPackaged ? path.join(process.resourcesPath, 'app') : rootDir;
const dataDir = path.join(rootDir, 'data');
const logDir = path.join(dataDir, 'logs');
const runtimeFile = path.join(dataDir, 'runtime.json');
const uiThemeFile = path.join(dataDir, 'ui-theme.json');
const windowStateFile = path.join(dataDir, 'window-state.json');
const appLog = path.join(logDir, 'desktop.log');
const titleBarHeight = 46;

let mainWindow = null;
let serverProcess = null;
let serverPort = 0;
let ownsServer = false;
let devShortcutRegistered = false;
let lastDevToolsToggle = 0;
let quitting = false;
let tray = null;
let backgrounded = false;
let closeDecisionPending = false;
let runningWatch = null;
let backgroundNoticeShown = false;

app.setName('星见');
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });
  app.whenReady().then(start).catch(failStartup);
}

function log(message) {
  try {
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(appLog, `[${new Date().toISOString()}] ${message}\n`, 'utf8');
  } catch {}
}

function failStartup(error) {
  log(error && error.stack ? error.stack : String(error));
  if (!app.isReady()) return;
  if (!mainWindow) {
    mainWindow = new BrowserWindow({
      width: 760,
      height: 520,
      minWidth: 520,
      minHeight: 360,
      title: '星见 · 启动失败',
      backgroundColor: '#05060b',
      webPreferences: { contextIsolation: true, nodeIntegration: false }
    });
  }
  const html = `<!doctype html><meta charset="utf-8"><style>
    html,body{height:100%;margin:0;background:#05060b;color:#eef0f8;font:14px/1.7 "Microsoft YaHei UI",sans-serif}
    main{box-sizing:border-box;height:100%;padding:48px}h1{font-size:20px;margin:0 0 18px}
    pre{white-space:pre-wrap;color:#aeb6c8;background:#0c0e18;border:1px solid #222738;border-radius:12px;padding:18px}
  </style><main><h1>星见启动失败</h1><pre>${escapeHtml(error && error.stack ? error.stack : String(error))}</pre></main>`;
  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => app.quit());
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
}

function readRuntimeSync() {
  try {
    const data = JSON.parse(fs.readFileSync(runtimeFile, 'utf8'));
    return Number.isInteger(data.port) && data.port > 0 ? data.port : 0;
  } catch {
    return 0;
  }
}

function ping(port) {
  return new Promise(resolve => {
    const request = http.get({
      hostname: '127.0.0.1',
      port,
      path: '/api/ping',
      timeout: 900
    }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => {
        try {
          const data = JSON.parse(body);
          resolve(data && data.app === '星见');
        } catch {
          resolve(false);
        }
      });
    });
    request.on('timeout', () => { request.destroy(); resolve(false); });
    request.on('error', () => resolve(false));
  });
}

function readRunningCount() {
  return new Promise(resolve => {
    if (!serverPort) {
      resolve(null);
      return;
    }
    const request = http.get({
      hostname: '127.0.0.1',
      port: serverPort,
      path: '/api/state',
      timeout: 1500
    }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => {
        try {
          const data = JSON.parse(body);
          const count = Number(data?.stats?.running);
          resolve(Number.isFinite(count) ? count : null);
        } catch {
          resolve(null);
        }
      });
    });
    request.on('timeout', () => { request.destroy(); resolve(null); });
    request.on('error', () => resolve(null));
  });
}

function ensureTray() {
  if (tray) return true;
  const iconPath = path.join(rootDir, 'hoshimi.ico');
  if (!fs.existsSync(iconPath)) {
    log('tray icon missing: ' + iconPath);
    return false;
  }
  try {
    tray = new Tray(iconPath);
    tray.setToolTip('星见 · 游戏运行中');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '打开星见', click: showMainWindow },
      { type: 'separator' },
      { label: '退出星见', click: quitApp }
    ]));
    tray.on('click', showMainWindow);
    tray.on('double-click', showMainWindow);
    return true;
  } catch (error) {
    log('tray create failed: ' + (error && error.stack ? error.stack : error));
    tray = null;
    return false;
  }
}

function destroyTray() {
  if (!tray) return;
  try { tray.destroy(); } catch {}
  tray = null;
}

function startRunningWatch() {
  if (runningWatch) return;
  runningWatch = setInterval(async () => {
    if (!backgrounded || quitting) return;
    const count = await readRunningCount();
    if (count === 0) {
      log('没有运行中的游戏，后台退出');
      quitApp();
    }
  }, 2500);
}

function stopRunningWatch() {
  if (!runningWatch) return;
  clearInterval(runningWatch);
  runningWatch = null;
}

function hideToBackground() {
  if (!ensureTray()) return false;
  backgrounded = true;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
  startRunningWatch();
  if (!backgroundNoticeShown && Notification.isSupported()) {
    backgroundNoticeShown = true;
    try {
      new Notification({
        title: '星见仍在运行',
        body: '游戏还在运行，星见已转到后台；游戏退出后会自动结束。',
        silent: true
      }).show();
    } catch {}
  }
  log('窗口已隐藏到后台，继续跟踪游戏进程');
  return true;
}

function showMainWindow() {
  backgrounded = false;
  backgroundNoticeShown = false;
  stopRunningWatch();
  destroyTray();
  if (!mainWindow || mainWindow.isDestroyed()) {
    if (serverPort) createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function quitApp() {
  if (quitting) return;
  quitting = true;
  stopRunningWatch();
  destroyTray();
  app.quit();
}

async function decideWindowClose() {
  if (closeDecisionPending) return;
  closeDecisionPending = true;
  const running = await readRunningCount();
  closeDecisionPending = false;
  if (running > 0) {
    if (hideToBackground()) return;
  }
  quitApp();
}

function serverNode() {
  const bundled = path.join(rootDir, 'runtime', 'node.exe');
  if (fs.existsSync(bundled)) return bundled;
  return app.isPackaged ? process.execPath : 'node';
}

async function ensureServer() {
  await fsp.mkdir(dataDir, { recursive: true });
  const existingPort = readRuntimeSync();
  if (existingPort && await ping(existingPort)) {
    serverPort = existingPort;
    ownsServer = false;
    log(`reusing server on ${serverPort}`);
    return;
  }

  const serverPath = path.join(appPath, 'server.js');
  if (!fs.existsSync(serverPath)) throw new Error(`找不到本地服务：${serverPath}`);
  const node = serverNode();
  log(`starting server: ${node} ${serverPath}`);
  const serverEnvironment = {
    ...process.env,
    HOSHIMI_DATA_DIR: dataDir
  };
  if (app.isPackaged && path.resolve(node) === path.resolve(process.execPath)) {
    serverEnvironment.ELECTRON_RUN_AS_NODE = '1';
  }
  serverProcess = spawn(node, [serverPath, '--no-open', '--no-reuse'], {
    cwd: appPath,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: serverEnvironment
  });
  ownsServer = true;
  serverProcess.stdout.on('data', chunk => log(`server: ${String(chunk).trim()}`));
  serverProcess.stderr.on('data', chunk => log(`server err: ${String(chunk).trim()}`));
  serverProcess.on('exit', code => log(`server exited with ${code}`));

  for (let attempt = 0; attempt < 100; attempt += 1) {
    await delay(250);
    if (serverProcess.exitCode !== null) {
      throw new Error(`本地服务已退出（代码 ${serverProcess.exitCode}）。请查看 data\\logs\\app.log。`);
    }
    const port = readRuntimeSync();
    if (port && await ping(port)) {
      serverPort = port;
      log(`server ready on ${serverPort}`);
      return;
    }
  }
  throw new Error('本地服务启动超时。请查看 data\\logs\\app.log。');
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function stopServer() {
  if (!ownsServer || !serverProcess || serverProcess.killed) return;
  const pid = serverProcess.pid;
  if (!pid) return;
  try {
    execFileSync('taskkill', ['/pid', String(pid), '/t', '/f'], {
      windowsHide: true,
      stdio: 'ignore'
    });
  } catch {}
  serverProcess = null;
}

function themeColors(light) {
  return { color: '#00000000', symbolColor: light ? '#3e3746' : '#eef0f8' };
}

function storedThemeLight() {
  try {
    const data = JSON.parse(fs.readFileSync(uiThemeFile, 'utf8'));
    if (typeof data.light === 'boolean') return data.light;
  } catch {}
  return !nativeTheme.shouldUseDarkColors;
}

function persistTheme(light) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(uiThemeFile, JSON.stringify({ light: Boolean(light) }), 'utf8');
  } catch {}
}

function applyTitleBarTheme(light) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const colors = themeColors(Boolean(light));
  try {
    mainWindow.setTitleBarOverlay({
      ...colors,
      height: titleBarHeight
    });
    mainWindow.setBackgroundColor(light ? '#f7f4ed' : '#05060b');
  } catch {}
}

function sendWindowState() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return;
  mainWindow.webContents.send('hoshimi:window-state', mainWindow.isMaximized());
}

function toggleDevTools() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const now = Date.now();
  if (now - lastDevToolsToggle < 300) return;
  lastDevToolsToggle = now;
  const contents = mainWindow.webContents;
  if (contents.isDevToolsOpened()) contents.closeDevTools();
  else contents.openDevTools({ mode: 'detach' });
}

function syncDevShortcut() {
  const canRegister = mainWindow
    && !mainWindow.isDestroyed()
    && mainWindow.isFocused();
  if (canRegister && !devShortcutRegistered) {
    devShortcutRegistered = globalShortcut.register('CommandOrControl+Shift+I', toggleDevTools);
  } else if (!canRegister && devShortcutRegistered) {
    globalShortcut.unregister('CommandOrControl+Shift+I');
    devShortcutRegistered = false;
  }
}

function normalizeWindowState(raw) {
  const fallback = { width: 1500, height: 900, x: null, y: null, maximized: false };
  if (!raw || typeof raw !== 'object') return fallback;
  const width = Math.max(1000, Math.round(Number(raw.width) || fallback.width));
  const height = Math.max(640, Math.round(Number(raw.height) || fallback.height));
  const x = Number.isFinite(Number(raw.x)) ? Math.round(Number(raw.x)) : null;
  const y = Number.isFinite(Number(raw.y)) ? Math.round(Number(raw.y)) : null;
  const state = { width, height, x, y, maximized: !!raw.maximized };
  if (x === null || y === null) return { ...state, x: null, y: null };
  const visible = screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    const overlapX = Math.max(0, Math.min(x + width, area.x + area.width) - Math.max(x, area.x));
    const overlapY = Math.max(0, Math.min(y + height, area.y + area.height) - Math.max(y, area.y));
    return overlapX >= 120 && overlapY >= 80;
  });
  if (!visible) {
    const area = screen.getPrimaryDisplay().workArea;
    return {
      ...state,
      x: Math.round(area.x + Math.max(0, (area.width - width) / 2)),
      y: Math.round(area.y + Math.max(0, (area.height - height) / 2)),
    };
  }
  return state;
}

function loadWindowState() {
  try {
    return normalizeWindowState(JSON.parse(fs.readFileSync(windowStateFile, 'utf8')));
  } catch {
    return normalizeWindowState(null);
  }
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const normal = mainWindow.getNormalBounds();
    const data = {
      x: normal.x,
      y: normal.y,
      width: normal.width,
      height: normal.height,
      maximized: mainWindow.isMaximized(),
    };
    fs.mkdirSync(dataDir, { recursive: true });
    const temp = windowStateFile + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(temp, windowStateFile);
  } catch (error) {
    log('save window state failed: ' + (error && error.stack ? error.stack : error));
  }
}

let windowStateTimer = null;
function scheduleWindowStateSave() {
  if (windowStateTimer) clearTimeout(windowStateTimer);
  windowStateTimer = setTimeout(() => {
    windowStateTimer = null;
    saveWindowState();
  }, 350);
}

function createWindow() {
  const icon = path.join(rootDir, 'hoshimi.ico');
  const initialLight = storedThemeLight();
  const savedState = loadWindowState();
  const windowOptions = {
    width: savedState.width,
    height: savedState.height,
    minWidth: 1000,
    minHeight: 640,
    show: false,
    title: '星见 · Galgame Library',
    backgroundColor: initialLight ? '#f7f4ed' : '#05060b',
    icon: fs.existsSync(icon) ? icon : undefined,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      ...themeColors(initialLight),
      height: titleBarHeight
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  };
  if (savedState.x !== null && savedState.y !== null) {
    windowOptions.x = savedState.x;
    windowOptions.y = savedState.y;
  }
  mainWindow = new BrowserWindow(windowOptions);

  Menu.setApplicationMenu(null);
  mainWindow.setMenuBarVisibility(false);
  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (savedState.maximized) mainWindow.maximize();
    mainWindow.show();
    mainWindow.focus();
    setTimeout(sendWindowState, 350);
  });
  mainWindow.on('focus', syncDevShortcut);
  mainWindow.on('blur', syncDevShortcut);
  mainWindow.on('resize', scheduleWindowStateSave);
  mainWindow.on('move', scheduleWindowStateSave);
  mainWindow.on('maximize', () => {
    sendWindowState();
    saveWindowState();
  });
  mainWindow.on('unmaximize', () => {
    sendWindowState();
    saveWindowState();
  });
  mainWindow.webContents.on('did-finish-load', sendWindowState);
  mainWindow.on('close', (event) => {
    saveWindowState();
    if (quitting) return;
    event.preventDefault();
    decideWindowClose();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
    if (!quitting && !backgrounded) app.quit();
  });
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12') {
      event.preventDefault();
      return;
    }
    const devShortcut = input.control && input.shift && input.key.toLowerCase() === 'i';
    if (devShortcut) {
      event.preventDefault();
      toggleDevTools();
      return;
    }
    if (input.key === 'F11' || (input.key === 'Escape' && mainWindow.isFullScreen())) {
      event.preventDefault();
    }
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.loadURL(`http://127.0.0.1:${serverPort}/`).catch(error => {
    log(`load failed: ${error && error.stack ? error.stack : error}`);
  });
}

async function start() {
  await ensureServer();
  createWindow();
  if (app.isPackaged) {
    app.on('activate', () => {
      if (mainWindow && !mainWindow.isDestroyed()) showMainWindow();
      else if (serverPort) createWindow();
    });
  }
}

ipcMain.on('hoshimi:set-theme', (_event, light) => {
  const value = Boolean(light);
  persistTheme(value);
  applyTitleBarTheme(value);
});

ipcMain.on('hoshimi:open-dev-tools', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.openDevTools({ mode: 'detach' });
});

ipcMain.on('hoshimi:window-action', (_event, action) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (action === 'close') mainWindow.close();
  else if (action === 'minimize') mainWindow.minimize();
  else if (action === 'toggle-maximize') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
});

ipcMain.on('hoshimi:edit', (_event, action) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const contents = mainWindow.webContents;
  if (action === 'undo') contents.undo();
  else if (action === 'redo') contents.redo();
  else if (action === 'cut') contents.cut();
  else if (action === 'copy') contents.copy();
  else if (action === 'paste') contents.paste();
  else if (action === 'selectAll') contents.selectAll();
  else if (action === 'delete') contents.delete();
});

app.on('before-quit', () => {
  quitting = true;
  saveWindowState();
  stopRunningWatch();
  destroyTray();
  stopServer();
});
app.on('window-all-closed', () => {
  if (!quitting && !backgrounded) app.quit();
});
app.on('will-quit', () => {
  stopRunningWatch();
  destroyTray();
  stopServer();
  globalShortcut.unregisterAll();
});
