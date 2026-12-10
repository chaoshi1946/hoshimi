/* =========================================================================
   星见 / HOSHIMI — Galgame Library
   Vanilla UI, zero build step.
   ========================================================================= */
'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const SORTS = {
  recent: '最近游玩',
  name: '名称顺序',
  added: '最近添加',
  duration: '游玩时长',
  year: '发行年份',
  textLength: '文本量',
  playTime: '常规游玩时间'
};
const SORT_ALIASES = {
  yearAsc: 'year',
  yearDesc: 'year',
  textLengthAsc: 'textLength',
  textLengthDesc: 'textLength',
  playTimeAsc: 'playTime',
  playTimeDesc: 'playTime',
};
const SORT_DEFAULT_DIRECTIONS = {
  recent: 'desc',
  name: 'asc',
  added: 'desc',
  duration: 'desc',
  year: 'desc',
  textLength: 'desc',
  playTime: 'desc',
};

const RECENT_RANGES = {
  '3d': { label: '3 天', title: '最近三天', days: 3 },
  '7d': { label: '一周', title: '最近一周', days: 7 },
  '30d': { label: '一个月', title: '最近一个月（30 天）', days: 30 },
  '365d': { label: '一年', title: '最近一年', days: 365 }
};
const DEFAULT_RECENT_RANGE = '30d';

function currentRecentRange() {
  return RECENT_RANGES[state.settings?.recentPlayFilter]
    ? state.settings.recentPlayFilter
    : DEFAULT_RECENT_RANGE;
}

function isRecentlyPlayed(game) {
  if (!game.lastPlayedAt) return false;
  const days = RECENT_RANGES[currentRecentRange()].days;
  return game.lastPlayedAt >= Date.now() - days * 86400000;
}

const TABS = {
  all: { title: '全部游戏', eyebrow: 'LIBRARY' },
  acquisition: { title: '获取游戏', eyebrow: 'ACQUIRE' },
  recent: { title: '最近游玩', eyebrow: 'RECENTLY PLAYED' },
  favorites: { title: '收藏夹', eyebrow: 'COLLECTIONS' },
  missing: { title: '待修复', eyebrow: 'NEEDS ATTENTION' }
};

const AGE_RATINGS = ['R18', 'R16', 'R12', 'R8', '全年龄', '其他'];
const THEME_KEY = 'hoshimi-theme';
const API_ONBOARDING_KEY = 'hoshimi:api-onboarding';

const COVER_DEFAULT_PROMPT = '优先选择能直接提供游戏标题图 / 包装图 / key visual 的可靠页面：官方站点与官方商店（Steam、GOG、itch.io、PlayStation、Xbox、Nintendo、DLsite、Getchu）、Wikipedia / Wikimedia、SteamGridDB、TheGamesDB、LaunchBox、Backloggd、Bangumi、萌娘百科、VNDB、Moyu、小黑盒、2dfan、Cngal、Ymgal、4Gamer、Famitsu。适用于 galgame / 视觉小说，也适用于 PC、主机、独立、同人、手游等普通游戏。必须核对标题 / 原名 / 英文名 / 日文名 / 会社 / 发行年 / 平台；有明确版本标识时选当前版本；不要选截图、CG、插画、壁纸、攻略、下载、二手、拍卖、mod 和视频封面；优先能直接抓到 og:image 的页面。';
const COVER_DEFAULT_SOURCES = [
  'vndb.org',
  'steamstatic.com',
  'steampowered.com',
  'steamgriddb.com',
  'gog.com',
  'itch.io',
  'nintendo.com',
  'playstation.com',
  'xbox.com',
  'getchu.com',
  'dlsite.com',
  'dmm.com',
  'moegirl.org.cn',
  'bangumi.tv',
  'bgm.tv',
  'moyu.moe',
  'xiaoheihe.cn',
  'cngal.org',
  'ymgal.games',
  '2dfan.com',
  'kungal.com',
  '4gamer.net',
  'famitsu.com',
  'wikipedia.org',
  'wikimedia.org',
  'myanimelist.net',
  'anilist.co',
  'thegamesdb.net',
  'launchbox-app.com',
  'gamesdb.launchbox-app.com',
  'backloggd.com',
  'taptap.cn',
  'indienova.com',
];

const TASK_COLLAPSE_KEY = 'hoshimi:task-collapse:v1';
const TASK_ROUTES_KEY = 'hoshimi:task-routes:v1';
const TASK_LOGS_KEY = 'hoshimi:task-logs:v1';

function readStringSet(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '[]');
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeStringSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...(set instanceof Set ? set : [])].map(String)));
  } catch {
    // Ignore storage failures.
  }
}

function readTaskCollapseState() {
  try {
    const raw = JSON.parse(localStorage.getItem(TASK_COLLAPSE_KEY) || '{}');
    return new Map(Object.entries(raw || {}).map(([id, value]) => [String(id), !!value]));
  } catch {
    return new Map();
  }
}

function writeTaskCollapseState() {
  try {
    const map = state.taskCollapsed instanceof Map ? state.taskCollapsed : new Map();
    const data = {};
    for (const [id, value] of map) data[String(id)] = !!value;
    localStorage.setItem(TASK_COLLAPSE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage failures; the in-memory state still works for this session.
  }
}

const state = {
  games: [],
  settings: {},
  stats: {},
  collections: [],
  collectionId: null,
  downloads: [],
  openDownloadRoutes: readStringSet(TASK_ROUTES_KEY),
  openTaskLogs: readStringSet(TASK_LOGS_KEY),
  downloadRouteScrolls: new Map(),
  downloadAvailable: null,
  acqPollTimer: null,
  acqMode: 'library',
  acqTaskPage: 1,
  taskCollapsed: readTaskCollapseState(),
  acqPassword: '',
  acqScanPath: '',
  fastScan: null,
  fastScanTimer: null,
  fastScanSelection: new Set(),
  fastScanJobId: '',
  fastScanShowLow: false,
  importJob: null,
  importTimer: null,
  importSelection: new Set(),
  importJobId: '',
  importTitle: '',
  importShowLow: false,
  importBusy: false,
  importSummary: null,
  refreshFillPending: false,
  aiJobWindow: null,
  aiJobTimer: null,
  aiJobHideTimer: null,
  seenAiJobs: new Set(),
  downloadStatuses: new Map(),
  acqLinkRows: [{ url: '', mirrors: [] }],
  activeScan: null,
  tab: 'all',
  query: '',
  sort: 'recent',
  sorts: { all: 'recent', recent: 'recent', favorites: 'recent', missing: 'recent' },
  sortDirections: { all: 'desc', recent: 'desc', favorites: 'desc', missing: 'desc' },
  view: 'grid',
  listPage: 1,
  listPageKey: '',
  sidebarCollapsed: false,
  featuredId: null,
  drawerId: null,
  drawerVisible: false,
  coverDrawerId: null,
  pageGameId: null,
  draft: null,
  dirty: false,
  modal: null,
  modalOpen: false,
  scanJob: null,
  scanTimer: null,
  scanPollBusy: false,
  scanHideTimer: null,
  scanHideJobId: null,
  dismissedScanId: null,
  heroTimer: null,
  detailTimer: null,
  busy: { save: false, enrich: false, batchEnrich: false, cover: false, coverSearch: false, coverUpload: false, launch: null, acqDownload: false, acqLocal: false },
  batchEnrich: null,
  booted: false
};

const SORT_PAGES = ['all', 'recent', 'favorites', 'missing'];

function sortPageKey(tab = state.tab) {
  return SORT_PAGES.includes(tab) ? tab : 'all';
}

function sortForPage(tab = state.tab) {
  const key = sortPageKey(tab);
  const value = state.sorts && state.sorts[key];
  return normalizeSortKey(value);
}

function defaultSortDirection(sort) {
  return SORT_DEFAULT_DIRECTIONS[sort] || 'desc';
}

function directionFromSortValue(value, sort = 'recent') {
  const raw = String(value || '');
  if (/Asc$/.test(raw)) return 'asc';
  if (/Desc$/.test(raw)) return 'desc';
  return defaultSortDirection(sort);
}

function sortDirectionForPage(tab = state.tab) {
  const key = sortPageKey(tab);
  const value = state.sortDirections && state.sortDirections[key];
  return value === 'asc' || value === 'desc'
    ? value
    : defaultSortDirection(sortForPage(tab));
}

function syncSortForPage(tab = state.tab) {
  state.sort = sortForPage(tab);
  state.sortDirection = sortDirectionForPage(tab);
}

function savePageSorts() {
  try {
    localStorage.setItem('hoshimi:sorts:v1', JSON.stringify(state.sorts));
    localStorage.setItem('hoshimi:sort-directions:v1', JSON.stringify(state.sortDirections));
    localStorage.setItem('hoshimi:sort', state.sort || 'recent');
  } catch {}
}

function setSortForCurrentPage(sort) {
  sort = normalizeSortKey(sort);
  if (!SORTS[sort]) return;
  const key = sortPageKey();
  state.sorts = state.sorts || {};
  state.sorts[key] = sort;
  state.sort = sort;
  state.sortDirections = state.sortDirections || {};
  state.sortDirection = sortDirectionForPage();
  savePageSorts();
}

function setSortDirectionForCurrentPage(direction) {
  if (direction !== 'asc' && direction !== 'desc') return;
  const key = sortPageKey();
  state.sortDirections = state.sortDirections || {};
  state.sortDirections[key] = direction;
  state.sortDirection = direction;
  savePageSorts();
}

function normalizeSortKey(value) {
  const key = SORT_ALIASES[value] || value;
  return SORTS[key] ? key : 'recent';
}

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ESC_MAP[ch]);
}
function icon(name, extra = '') {
  return '<svg class="ic ' + extra + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
}
function pad(n, len = 2) {
  return String(n).padStart(len, '0');
}
function firstChar(game) {
  const source = String(game.originalTitle || game.name || '?').replace(/^[\s\-_*·.]+/, '');
  const chars = Array.from(source);
  const ch = chars.find(c => /[\u3040-\u30ff\u4e00-\u9fffA-Za-z0-9]/.test(c)) || chars[0] || '?';
  return ch.toUpperCase();
}
function serialOf(game) {
  const index = state.games.findIndex(g => g.id === game.id);
  return pad(index < 0 ? 1 : index + 1, 3);
}
function parseTags(text) {
  return String(text || '')
    .split(/[\/,，、;；|]+/)
    .map(t => t.trim())
    .filter(Boolean)
    .slice(0, 12);
}
function basename(p) {
  const parts = String(p || '').split(/[\\/]/);
  return parts[parts.length - 1] || p;
}
function joinLocal(base, rel) {
  return String(base).replace(/[\\/]+$/, '') + '\\' + String(rel).replace(/\//g, '\\');
}
function isInsidePath(parent, child) {
  const p = String(parent).replace(/[\\/]+$/, '').toLowerCase();
  const c = String(child).replace(/[\\/]+$/, '').toLowerCase();
  return c === p || c.startsWith(p + '\\') || c.startsWith(p + '/');
}
function formatDate(ts) {
  if (!ts) return '尚未游玩';
  const now = new Date();
  const date = new Date(ts);
  const diff = Date.now() - ts;
  if (diff < 60 * 1000) return '刚刚';
  if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const hhmm = pad(date.getHours()) + ':' + pad(date.getMinutes());
  if (sameDay(date, now)) return '今天 ' + hhmm;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return '昨天 ' + hhmm;
  if (diff < 7 * 86400000) return Math.floor(diff / 86400000) + ' 天前';
  return date.getFullYear() + '.' + pad(date.getMonth() + 1) + '.' + pad(date.getDate());
}
function durationText(seconds) {
  const sec = Number(seconds) || 0;
  if (!sec) return '—';
  if (sec < 60) return '不足 1 分钟';
  const minutes = Math.floor(sec / 60);
  if (minutes < 60) return minutes + ' 分钟';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? hours + ' 小时 ' + rest + ' 分钟' : hours + ' 小时';
}
function durationShort(seconds) {
  const sec = Number(seconds) || 0;
  if (!sec) return '—';
  if (sec < 60) return Math.round(sec) + ' 秒';
  if (sec < 3600) return Math.max(1, Math.round(sec / 60)) + ' 分钟';
  return (sec / 3600).toFixed(1) + ' 小时';
}
function debounce(fn, wait) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

async function api(path, options = {}) {
  const init = { method: options.method || 'GET', headers: {} };
  if (options.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  let res;
  try {
    res = await fetch(path, init);
  } catch (err) {
    throw new Error('无法连接本地服务，请确认星见窗口仍在运行');
  }
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text || '响应格式错误' }; }
  if (!res.ok) {
    const error = new Error(data.error || ('请求失败（' + res.status + '）'));
    error.status = res.status;
    error.code = data.code;
    error.details = data.details || null;
    throw error;
  }
  return data;
}

function postNative(action) {
  if (window.hoshimiHost?.windowAction) {
    try {
      window.hoshimiHost.windowAction(action);
      return true;
    } catch {
      toast('窗口控制发送失败', 'error');
      return false;
    }
  }
  const bridge = window.chrome && window.chrome.webview;
  if (!bridge) {
    toast('窗口控制只在 Hoshimi.exe 中可用', 'warn');
    return false;
  }
  try {
    bridge.postMessage({ type: 'hoshimi-window', action });
    return true;
  } catch {
    toast('窗口控制发送失败', 'error');
    return false;
  }
}

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------

function initDesktopTitlebar() {
  if (!document.documentElement.classList.contains('desktop-shell')) return;
  const bar = $('#desktopTitlebar');
  const scrim = $('#tbMenuScrim');
  if (!bar) return;

  const closeMenus = () => {
    document.querySelectorAll('.tb-menu.is-open').forEach(menu => menu.classList.remove('is-open'));
    scrim?.classList.remove('is-open');
  };
  const openMenu = menu => {
    const wasOpen = menu.classList.contains('is-open');
    closeMenus();
    if (!wasOpen) {
      menu.classList.add('is-open');
      scrim?.classList.add('is-open');
    }
  };

  bar.querySelectorAll('.tb-menu').forEach(menu => {
    const trigger = menu.querySelector('.tb-menu-trigger');
    trigger?.addEventListener('click', event => {
      event.stopPropagation();
      openMenu(menu);
    });
  });

  scrim?.addEventListener('click', closeMenus);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenus();
  });

  bar.querySelectorAll('[data-tb-action]').forEach(button => {
    button.addEventListener('click', () => {
      const action = button.dataset.tbAction;
      closeMenus();
      if (action === 'settings') openSettings();
      else if (action === 'about') toast('星见 HOSHIMI v4.3.4 · 本地 Galgame 管理器', 'info');
      else if (action === 'devtools') {
        if (window.hoshimiHost?.openDevTools) window.hoshimiHost.openDevTools();
        else toast('开发者工具只在桌面端可用', 'info');
      }
      else if (action === 'quit') postNative('close');
    });
  });

  bar.querySelectorAll('[data-tb-edit]').forEach(button => {
    button.addEventListener('click', () => {
      const action = button.dataset.tbEdit;
      closeMenus();
      if (window.hoshimiHost?.edit) {
        window.hoshimiHost.edit(action);
        return;
      }
      const commands = { undo: 'undo', redo: 'redo', cut: 'cut', copy: 'copy', paste: 'paste', delete: 'delete', selectAll: 'selectAll' };
      if (document.execCommand && commands[action]) document.execCommand(commands[action]);
    });
  });

  $('#sidebarToggle')?.addEventListener('click', () => toggleUserSidebar());
  window.hoshimiHost?.onWindowState?.(maximized => {
    document.body.classList.toggle('window-maximized', Boolean(maximized));
  });
}

function initOverlayScrollbar() {
  if ($('#overlayScrollbar')) return;
  const bar = document.createElement('div');
  bar.id = 'overlayScrollbar';
  bar.innerHTML = '<div id="overlayScrollbarThumb"></div>';
  document.body.appendChild(bar);

  bar.addEventListener('pointerdown', event => {
    const host = overlayScrollHost;
    if (!host) return;
    const barRect = bar.getBoundingClientRect();
    const thumb = $('#overlayScrollbarThumb');
    const thumbHeight = thumb ? thumb.getBoundingClientRect().height : 26;
    const trackTop = barRect.top + 2;
    const trackHeight = Math.max(0, barRect.height - 4);
    const maxOffset = Math.max(1, trackHeight - thumbHeight);
    const maxScroll = Math.max(1, host.scrollHeight - host.clientHeight);
    const scrollFromY = y => Math.max(0, Math.min(maxScroll, ((y - trackTop - thumbHeight / 2) / maxOffset) * maxScroll));
    event.preventDefault();
    bar.setPointerCapture?.(event.pointerId);
    host.scrollTop = scrollFromY(event.clientY);
    const onMove = moveEvent => { host.scrollTop = scrollFromY(moveEvent.clientY); };
    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp, { once: true });
  });

  const schedule = () => {
    if (overlayScrollbarRaf) return;
    overlayScrollbarRaf = requestAnimationFrame(updateOverlayScrollbar);
  };
  document.addEventListener('scroll', schedule, true);
  window.addEventListener('resize', schedule);
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  schedule();
}

let overlayScrollbarRaf = null;
let overlayScrollHost = null;

function updateOverlayScrollbar() {
  overlayScrollbarRaf = null;
  document.querySelectorAll('.main, .gps-vault-page, .drawer-body, .settings-main-body, .modal-body')
    .forEach(el => el.classList.add('scrollbar-host'));

  const overflowing = el => el && el.scrollHeight > el.clientHeight + 2;
  let host = null;
  const modal = document.querySelector('.modal-layer.open');
  if (modal) {
    const body = modal.querySelector('.settings-main-body, .modal-body');
    host = overflowing(body) ? body : null;
  } else {
    const drawer = document.querySelector('.drawer-layer.open .drawer-body');
    if (drawer) {
      host = overflowing(drawer) ? drawer : null;
    } else {
      const detail = document.querySelector('.main.page-detail .gps-vault-page');
      if (overflowing(detail)) host = detail;
      else {
        const main = document.querySelector('.main');
        if (overflowing(main)) host = main;
      }
    }
  }

  const bar = $('#overlayScrollbar');
  const thumb = $('#overlayScrollbarThumb');
  if (!bar || !thumb || !host) {
    overlayScrollHost = null;
    if (bar) bar.classList.remove('visible');
    return;
  }
  overlayScrollHost = host;

  const rect = host.getBoundingClientRect();
  const trackTop = rect.top + 4;
  const trackHeight = Math.max(0, rect.height - 8);
  const trackLeft = Math.min(window.innerWidth - 8, rect.right - 8);
  if (trackHeight < 20) {
    bar.classList.remove('visible');
    return;
  }

  const ratio = host.clientHeight / Math.max(1, host.scrollHeight);
  const thumbHeight = Math.max(26, Math.min(trackHeight, trackHeight * ratio));
  const maxScroll = host.scrollHeight - host.clientHeight;
  const maxOffset = Math.max(0, trackHeight - thumbHeight);
  const offset = maxScroll > 0 ? (host.scrollTop / maxScroll) * maxOffset : 0;

  bar.style.left = trackLeft + 'px';
  bar.style.top = trackTop + 'px';
  bar.style.height = trackHeight + 'px';
  thumb.style.height = thumbHeight + 'px';
  thumb.style.transform = `translateY(${offset}px)`;
  bar.classList.add('visible');
}

function init() {
  try {
    const params = new URLSearchParams(location.search);
    if (params.get('motion') === 'off' || params.get('static') === '1') {
      document.documentElement.classList.add('no-motion');
    }
  } catch {}
  loadPreferences();
  try {
    const params = new URLSearchParams(location.search);
    if (params.get('view') === 'list' || params.get('view') === 'grid') state.view = params.get('view');
    if (TABS[params.get('tab')]) state.tab = params.get('tab');
    if (params.get('q')) state.query = params.get('q');
    syncSortForPage();
  } catch {}
  bindEvents();
  initDesktopTitlebar();
  initOverlayScrollbar();
  boot();
}

function applyThemeUI() {
  const light = document.documentElement.dataset.theme === 'light';
  document.documentElement.style.colorScheme = light ? 'light' : 'dark';
  const btn = $('.theme-toggle');
  if (btn) {
    const label = light ? '切换到黑夜模式' : '切换到白天模式';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-pressed', String(light));
  }
  if (window.hoshimiHost?.setTheme) {
    try { window.hoshimiHost.setTheme(light); } catch {}
  } else {
    const bridge = window.chrome && window.chrome.webview;
    if (bridge) {
      try { bridge.postMessage({ type: 'hoshimi-window', action: 'theme', theme: light ? 'light' : 'dark' }); } catch {}
    }
  }
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch {}
  applyThemeUI();
}

async function boot() {
  applyThemeUI();
  try {
    const data = await api('/api/state');
    applyState(data, { attachDone: false });
    state.lastDataSignature = stateSignature(data);
    await new Promise(resolve => setTimeout(resolve, 220));
    state.booted = true;
    renderChrome();
    renderView();
    renderScanDock();
    const bootEl = $('#boot');
    if (bootEl) {
      if (new URLSearchParams(location.search).has('noboot')) bootEl.remove();
      else bootEl.classList.add('hide');
    }
    applyHash();
    maybeShowRootsOnboarding();
    if (!state.modal) maybeShowApiOnboarding();
    window.addEventListener('hashchange', applyHash);
    window.addEventListener('popstate', applyHash);
    setInterval(() => {
      if (state.games.some(game => game.running)) {
        refreshState({ silent: true, onlyIfChanged: true }).catch(() => {});
      }
    }, 8000);
  } catch (err) {
    showBootError(err.message);
  }
}

function applyHash() {
  const hash = location.hash.replace(/^#\/?/, '');
  if (hash.startsWith('game/')) {
    const id = hash.slice(5);
    if (state.games.some(g => g.id === id)) openGame(id);
    return;
  }
  if (hash.startsWith('edit/')) {
    const id = hash.slice(5);
    if (state.games.some(g => g.id === id)) {
      openGamePage(id);
      openDrawer(id);
    }
    return;
  }
  if (hash.startsWith('cover/')) {
    const id = hash.slice(6);
    if (state.games.some(g => g.id === id)) {
      openGamePage(id);
      openCoverEditor(id);
    }
    return;
  }
  if (state.pageGameId) {
    const snapshot = libraryReturnState;
    libraryReturnState = null;
    state.pageGameId = null;
    if (snapshot) restoreLibraryViewState(snapshot);
    renderChrome();
    renderView();
    restoreLibraryScroll(snapshot?.scrollTop);
  }
  if (hash === 'favorites') {
    setTab('favorites');
  } else if (hash === 'recent') {
    setTab('recent');
  } else if (hash === 'acquisition' || hash === 'add') {
    openAcquisitionPage();
  } else if (hash.startsWith('collection/')) {
    state.tab = 'favorites';
    syncSortForPage('favorites');
    state.collectionId = hash.slice(11) || null;
    state.pageGameId = null;
    renderChrome();
    renderView();
  } else if (hash === 'settings' || hash.startsWith('settings/')) {
    openSettings(hash.split('/')[1] || 'library');
  }
}

function showBootError(message) {
  const bootEl = $('#boot');
  if (!bootEl) return;
  bootEl.innerHTML = `
    <div class="boot-inner">
      <div class="boot-mark">
        <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4c1.8 11.2 8.8 18.2 20 20-11.2 1.8-18.2 8.8-20 20-1.8-11.2-8.8-18.2-20-20C15.2 22.2 22.2 15.2 24 4Z" fill="url(#brandGrad)"/></svg>
      </div>
      <div class="boot-name">星见</div>
      <div class="boot-sub">无法连接本地服务</div>
      <div class="settings-note" style="max-width:440px;text-align:center">${esc(message)}</div>
      <button class="btn btn-ghost" style="margin-top:16px" data-action="boot-retry">重新连接</button>
    </div>`;
}

function loadPreferences() {
  try {
    const legacySort = localStorage.getItem('hoshimi:sort');
    let saved = {};
    let savedDirections = {};
    try { saved = JSON.parse(localStorage.getItem('hoshimi:sorts:v1') || '{}') || {}; } catch {}
    try { savedDirections = JSON.parse(localStorage.getItem('hoshimi:sort-directions:v1') || '{}') || {}; } catch {}
    const fallback = normalizeSortKey(legacySort);
    const fallbackDirection = directionFromSortValue(legacySort, fallback);
    const sorts = {};
    const sortDirections = {};
    for (const page of SORT_PAGES) {
      const rawSort = saved[page] || fallback;
      const sort = normalizeSortKey(rawSort);
      const savedDirection = savedDirections[page];
      sorts[page] = sort;
      sortDirections[page] = savedDirection === 'asc' || savedDirection === 'desc'
        ? savedDirection
        : (saved[page] ? directionFromSortValue(rawSort, sort) : fallbackDirection);
    }
    state.sorts = sorts;
    state.sortDirections = sortDirections;
    syncSortForPage();
    const view = localStorage.getItem('hoshimi:view');
    if (view === 'grid' || view === 'list') state.view = view;
    state.sidebarCollapsed = localStorage.getItem('hoshimi:sidebar-collapsed-v2') === '1';
  } catch {}
}

let sidebarAnimationTimer = null;
const SIDEBAR_AUTO_COLLAPSE_WIDTH = 1100;

function effectiveSidebarCollapsed() {
  return !!state.sidebarCollapsed || window.innerWidth < SIDEBAR_AUTO_COLLAPSE_WIDTH;
}

function syncSidebarToggle() {
  const toggle = $('#sidebarToggle');
  if (!toggle) return;
  const collapsed = effectiveSidebarCollapsed();
  toggle.title = collapsed ? '展开侧边栏' : '收起侧边栏';
  toggle.setAttribute('aria-label', toggle.title);
}

function applySidebarState() {
  if (sidebarAnimationTimer) return;
  const body = document.body;
  const shell = $('.app-shell');
  if (shell) shell.style.gridTemplateColumns = '';
  body.classList.remove('sidebar-collapsing', 'sidebar-expanding', 'sidebar-expand-in');
  body.classList.toggle('sidebar-collapsed', effectiveSidebarCollapsed());
  syncSidebarToggle();
}

function animateSidebarCollapsed(collapsed) {
  if (sidebarAnimationTimer) {
    clearTimeout(sidebarAnimationTimer);
    sidebarAnimationTimer = null;
  }
  const body = document.body;
  const shell = $('.app-shell');
  body.classList.remove('sidebar-collapsing', 'sidebar-expanding', 'sidebar-expand-in');

  if (collapsed) {
    body.classList.remove('sidebar-collapsed');
    body.classList.add('sidebar-collapsing');
    if (shell) shell.style.gridTemplateColumns = '56px minmax(0, 1fr)';
    sidebarAnimationTimer = setTimeout(() => {
      body.classList.remove('sidebar-collapsing');
      body.classList.add('sidebar-collapsed');
      if (shell) shell.style.gridTemplateColumns = '';
      sidebarAnimationTimer = null;
      syncSidebarToggle();
    }, 190);
  } else {
    body.classList.remove('sidebar-collapsed');
    if (shell) shell.style.gridTemplateColumns = 'var(--sidebar) minmax(0, 1fr)';
    body.classList.add('sidebar-expanding');
    void body.offsetWidth;
    body.classList.add('sidebar-expand-in');
    sidebarAnimationTimer = setTimeout(() => {
      body.classList.remove('sidebar-expanding', 'sidebar-expand-in');
      if (shell) shell.style.gridTemplateColumns = '';
      sidebarAnimationTimer = null;
      syncSidebarToggle();
    }, 240);
  }
  syncSidebarToggle();
}

function setSidebarCollapsed(next) {
  state.sidebarCollapsed = !!next;
  try {
    localStorage.setItem('hoshimi:sidebar-collapsed-v2', state.sidebarCollapsed ? '1' : '0');
  } catch {}
  animateSidebarCollapsed(effectiveSidebarCollapsed());
}

function toggleUserSidebar() {
  if (window.innerWidth < SIDEBAR_AUTO_COLLAPSE_WIDTH) {
    toast('窗口较窄，侧边栏保持收起', 'info');
    return;
  }
  setSidebarCollapsed(!state.sidebarCollapsed);
}

let lastAutoCollapsed = window.innerWidth < SIDEBAR_AUTO_COLLAPSE_WIDTH;
window.addEventListener('resize', () => {
  const auto = window.innerWidth < SIDEBAR_AUTO_COLLAPSE_WIDTH;
  if (auto === lastAutoCollapsed) return;
  lastAutoCollapsed = auto;
  animateSidebarCollapsed(effectiveSidebarCollapsed());
});
function applyState(data, { attachDone = true } = {}) {
  state.games = Array.isArray(data.games) ? data.games : [];
  state.settings = data.settings || {};
  state.stats = data.stats || {};
  state.collections = Array.isArray(data.collections?.folders) ? data.collections.folders : [];
  if (state.collectionId && !state.collections.some(f => f.id === state.collectionId)) {
    state.collectionId = null;
  }
  if (!state.featuredId || !state.games.some(g => g.id === state.featuredId)) {
    state.featuredId = null;
  }
  const active = data.activeScan || null;
  state.activeScan = active;
  if (active && active.status === 'running') state.dismissedScanId = null;
  const alreadyDismissed = !!active && active.status !== 'running' && active.id === state.dismissedScanId;
  if (active && !alreadyDismissed) {
    if (!state.scanJob || state.scanJob.id === active.id) {
      state.scanJob = active;
      if (active.status === 'running') startScanPolling();
    } else if (active.status === 'running') {
      attachScan(active);
    }
  } else if (!active && state.scanJob && state.scanJob.status === 'running') {
    stopScanPolling();
    state.scanJob = null;
  }
  if (!attachDone && state.scanJob && state.scanJob.status !== 'running') {
    state.scanJob = null;
  }
  if (state.scanJob && state.scanJob.status !== 'running') scheduleScanHide();
}

function stateSignature(data) {
  return JSON.stringify({
    games: data.games,
    settings: data.settings,
    stats: data.stats,
    collections: data.collections,
    activeScan: data.activeScan,
  });
}

async function refreshState({ silent = false, onlyIfChanged = false } = {}) {
  try {
    const data = await api('/api/state');
    const signature = stateSignature(data);
    const changed = signature !== state.lastDataSignature;
    applyState(data);
    state.lastDataSignature = signature;
    if (state.booted && (!onlyIfChanged || changed)) {
      renderChrome();
      renderView();
      renderScanDock();
    }
    return data;
  } catch (err) {
    if (!silent) toast(err.message, 'error');
    throw err;
  }
}

// ---------------------------------------------------------------------------
// 渲染：侧栏 / 顶栏
// ---------------------------------------------------------------------------

function renderChrome() {
  applySidebarState();
  if (!state.settings) return;
  const mainEl = $('.main');
  if (mainEl) {
    mainEl.classList.toggle('page-detail', !!state.pageGameId);
    mainEl.classList.toggle('page-acquisition', state.tab === 'acquisition');
    mainEl.classList.toggle('page-favorites', state.tab === 'favorites');
  }
  const counts = {
    all: state.games.filter(game => game.folderExists && game.entryExists).length,
    recent: state.games.filter(g => isRecentlyPlayed(g)).length,
    favorites: state.collections.length,
    missing: state.games.filter(needsRepair).length,
    acquisition: state.downloads.length
  };
  $('#countAll').textContent = counts.all;
  $('#countRecent').textContent = counts.recent;
  $('#countFav').textContent = counts.favorites;
  $('#countMissing').textContent = counts.missing;
  const acquireCount = $('#countAcquire');
  if (acquireCount) acquireCount.textContent = counts.acquisition;
  $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.tab === state.tab));
  syncBatchEnrichButton();

  const tab = TABS[state.tab] || TABS.all;
  $('#pageTitle').textContent = tab.title;
  $('#pageEyebrow').textContent = tab.eyebrow;
  document.querySelector('.page-head')?.classList.remove('compact');

  const aiChip = $('#aiChip');
  if (aiChip) {
    aiChip.title = '设置';
    aiChip.classList.remove('on');
  }
  const aiLabel = $('#aiLabel');
  if (aiLabel) aiLabel.textContent = '设置';

  $('#sortLabel').textContent = `${SORTS[sortForPage()] || SORTS.recent} · ${sortDirectionForPage() === 'asc' ? '正序' : '倒序'}`;
  $$('.view-switch button').forEach(btn => btn.classList.toggle('active', btn.dataset.view === state.view));

  const runningScan = state.scanJob && state.scanJob.status === 'running';
  const batchRunning = !!(state.busy.batchEnrich && state.batchEnrich);
  const scanBtn = $('#scanBtn');
  scanBtn.classList.toggle('is-running', !!runningScan || batchRunning);
  scanBtn.disabled = !!runningScan || batchRunning;
  scanBtn.title = batchRunning
    ? `正在补全缺失资料 ${state.batchEnrich.done}/${state.batchEnrich.total}`
    : '刷新库并补全缺失资料';
  $('#scanBtnLabel').textContent = runningScan
    ? '扫描中…'
    : (batchRunning ? `补全 ${state.batchEnrich.done}/${state.batchEnrich.total}` : '刷新库');

  const searchInput = $('#searchInput');
  if (searchInput) {
    searchInput.placeholder = state.tab === 'favorites' && !state.collectionId
      ? '搜索收藏夹…'
      : '搜索游戏、原名、标签...';
    if (document.activeElement !== searchInput && searchInput.value !== state.query) {
      searchInput.value = state.query;
    }
  }
}

function updatePageCount(count) {
  const el = $('#pageCount');
  if (el) el.textContent = String(count);
}

// ---------------------------------------------------------------------------
// 渲染：主视图
// ---------------------------------------------------------------------------

function getFiltered() {
  let list = state.games.slice();
  if (state.tab === 'all') list = list.filter(game => game.folderExists && game.entryExists);
  else if (state.tab === 'recent') list = list.filter(g => isRecentlyPlayed(g));
  else if (state.tab === 'favorites') {
    if (state.collectionId) {
      const folder = state.collections.find(f => f.id === state.collectionId);
      const ids = new Set(folder ? folder.gameIds : []);
      list = list.filter(g => ids.has(g.id));
    } else {
      list = [];
    }
  } else if (state.tab === 'missing') list = list.filter(needsRepair);

  const query = state.query.trim().toLowerCase();
  if (query) {
    list = list.filter(g => {
      const hay = [
        g.name,
        g.originalTitle,
        gameCompanies(g).join(' '),
        g.description,
        g.folderName,
        (g.tags || []).join(' '),
        g.entry || ''
      ].join(' ').toLowerCase();
      return hay.includes(query);
    });
  }

  const activeSort = sortForPage();
  const activeDirection = sortDirectionForPage();
  const dir = activeDirection === 'asc' ? 1 : -1;
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'zh-Hans-CN');
  switch (activeSort) {
    case 'name':
      list.sort((a, b) => dir * byName(a, b));
      break;
    case 'added':
      list.sort((a, b) => dir * ((a.createdAt || 0) - (b.createdAt || 0)) || byName(a, b));
      break;
    case 'duration':
      list.sort((a, b) => dir * ((a.playSeconds || 0) - (b.playSeconds || 0)) || byName(a, b));
      break;
    case 'textLength':
    case 'playTime': {
      const key = activeSort === 'textLength' ? 'textLength' : 'playTimeNormal';
      list.sort((a, b) => {
        const av = Number(a[key]) || 0;
        const bv = Number(b[key]) || 0;
        if (!av && !bv) return byName(a, b);
        if (!av) return 1;
        if (!bv) return -1;
        return dir * (av - bv) || byName(a, b);
      });
      break;
    }
    case 'year': {
      list.sort((a, b) => {
        const aYear = Number(a.releaseYear) || 0;
        const bYear = Number(b.releaseYear) || 0;
        if (!aYear && !bYear) return byName(a, b);
        if (!aYear) return 1;
        if (!bYear) return -1;
        return dir * (aYear - bYear) || byName(a, b);
      });
      break;
    }
    default: {
      list.sort((a, b) => {
        const aLast = Number(a.lastPlayedAt) || 0;
        const bLast = Number(b.lastPlayedAt) || 0;
        if (!aLast && !bLast) return byName(a, b);
        if (!aLast) return 1;
        if (!bLast) return -1;
        return dir * (aLast - bLast) || dir * ((a.createdAt || 0) - (b.createdAt || 0)) || byName(a, b);
      });
    }
  }
  if (state.tab === 'missing') {
    list.sort((a, b) => dir * (repairRank(a) - repairRank(b)) || byName(a, b));
  }
  return list;
}

function collectionCard(folder) {
  const games = folder.gameIds.map(id => state.games.find(g => g.id === id)).filter(Boolean).slice(0, 3);
  const stack = games.length
    ? `<div class="collection-stack">${games.map((game, index) => `<div class="collection-stack-item">${coverMarkup(game, index)}</div>`).join('')}</div>`
    : `<div class="collection-stack empty">${icon('folder')}<span>空收藏夹</span></div>`;
  return `
    <div class="collection-card" role="button" tabindex="0" data-action="open-collection" data-id="${esc(folder.id)}">
      <span class="collection-card-head">
        <span class="collection-folder-icon">${icon('folder')}</span>
        <span class="collection-card-info">
          <strong>${esc(folder.name)}</strong>
          <small>${folder.count} 部作品</small>
        </span>
        ${folder.system ? '<span class="collection-system">默认</span>' : `<button class="collection-delete" type="button" data-action="delete-collection" data-id="${esc(folder.id)}" title="删除收藏夹">${icon('trash')}</button>`}
      </span>
      ${stack}
    </div>`;
}

function renderCollectionsOverview() {
  const query = state.query.trim().toLowerCase();
  const folders = query
    ? state.collections.filter(folder => folder.name.toLowerCase().includes(query))
    : state.collections;
  updatePageCount(folders.length);
  const cards = folders.map(collectionCard).join('');
  return `
    <section class="collections-page">
      <div class="collections-head">
        <div>
          <p>默认收藏夹收纳所有星标作品；也可以新建收藏夹，把不同类别的游戏分开放。</p>
        </div>
        <button class="btn btn-primary" type="button" data-action="create-collection">${icon('plus')}新建收藏夹</button>
      </div>
      ${cards ? `<div class="collection-grid">${cards}</div>` : renderCollectionSearchEmpty()}
    </section>`;
}

function renderCollectionSearchEmpty() {
  return `
    <section class="empty-panel small">
      <div class="empty-art" style="width:74px;height:74px">${icon('search')}</div>
      <h2 class="empty-title" style="font-size:20px">没有匹配的收藏夹</h2>
      <p class="empty-sub">换个关键词，或者新建一个收藏夹。</p>
      <div class="empty-actions"><button class="btn btn-ghost" type="button" data-action="clear-search">清除搜索</button></div>
    </section>`;
}

function renderCollectionView(folder, list) {
  const empty = state.query.trim()
    ? `<section class="empty-panel small"><div class="empty-art" style="width:74px;height:74px">${icon('search')}</div><h2 class="empty-title" style="font-size:20px">这个收藏夹里没有匹配的游戏</h2><p class="empty-sub">换个关键词，或者清除搜索。</p><div class="empty-actions"><button class="btn btn-ghost" type="button" data-action="clear-search">清除搜索</button></div></section>`
    : `<section class="empty-panel small"><div class="empty-art" style="width:74px;height:74px">${icon('folder')}</div><h2 class="empty-title" style="font-size:20px">这个收藏夹还空着</h2><p class="empty-sub">把库里的游戏添加进来，方便以后集中管理。</p><div class="empty-actions"><button class="btn btn-primary" type="button" data-action="collection-add" data-id="${esc(folder.id)}">${icon('plus')}添加游戏</button></div></section>`;
  const games = list.length
    ? (state.view === 'list'
        ? `<div class="game-list">${list.map((game, index) => renderRow(game, index)).join('')}</div>`
        : `<div class="game-grid">${list.map((game, index) => renderCard(game, index)).join('')}</div>`)
    : empty;
  return `
    <section class="collection-view">
      <div class="collection-toolbar">
        <button class="btn btn-ghost btn-sm collection-back" type="button" data-action="back-collections">${icon('arrow-left')}所有收藏夹</button>
        <div class="collection-view-title">
          <div class="eyebrow">COLLECTION</div>
          <h2>${esc(folder.name)}</h2>
          <span>${list.length} 部作品</span>
        </div>
        <div class="collection-view-actions">
          <button class="btn btn-primary btn-sm" type="button" data-action="collection-add" data-id="${esc(folder.id)}">${icon('plus')}添加游戏</button>
          ${folder.system ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-action="rename-collection" data-id="${esc(folder.id)}">${icon('edit')}重命名</button><button class="btn btn-ghost btn-sm collection-danger" type="button" data-action="delete-collection" data-id="${esc(folder.id)}">${icon('trash')}删除</button>`}
        </div>
      </div>
      ${games}
    </section>`;
}

function acqRoots() {
  const roots = state.settings && Array.isArray(state.settings.monitorRoots)
    ? state.settings.monitorRoots
    : [];
  return roots.filter(Boolean);
}

function pathIsInside(child, root) {
  const c = String(child || '').toLowerCase().replace(/\\/g, '/').replace(/\/+$/, '');
  const r = String(root || '').toLowerCase().replace(/\\/g, '/').replace(/\/+$/, '');
  return !!r && (c === r || c.startsWith(r + '/'));
}

function acqRootCount(root) {
  return state.games.filter(game => pathIsInside(game.folderPath, root)).length;
}

function fmtBytes(n) {
  n = Number(n) || 0;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return (i === 0 ? Math.round(n) : n.toFixed(n >= 100 ? 0 : 1)) + ' ' + units[i];
}

function fmtEta(sec) {
  sec = Number(sec) || 0;
  if (sec <= 0) return '--:--';
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(r).padStart(2, '0');
}

function downloadStatusLabel(status) {
  return {
    queued: '排队中',
    probing: '测速选线',
    downloading: '下载中',
    extracting: '解压中',
    processing: '处理中',
    conflict: '待确认',
    done: '已完成',
    paused: '已暂停',
    error: '失败',
    cancelled: '已取消',
    interrupted: '已中断'
  }[status] || status;
}

function isTaskCollapsed(task) {
  const map = state.taskCollapsed instanceof Map ? state.taskCollapsed : new Map();
  if (map.has(String(task.id))) return !!map.get(String(task.id));
  return task.status === 'done';
}

function renderDownloadTask(task) {
  const running = ['probing', 'downloading', 'extracting', 'processing'].includes(task.status);
  const links = Array.isArray(task.links) ? task.links : [];
  const currentLink = links[task.currentIndex] || links[0] || null;
  const host = (() => { try { return new URL(currentLink?.url || task.url).host; } catch { return task.url || ''; } })();
  const name = task.title || currentLink?.filename || (() => { try { return new URL(task.url).pathname.split('/').pop() || host; } catch { return host; } })();
  const percent = Math.max(0, Math.min(100, Number(task.progress) || 0));
  const routes = Array.isArray(currentLink?.routes) ? currentLink.routes : [];
  const selectedRoute = routes.find(route => route.selected) || routes.find(route => route.url === currentLink?.selectedUrl) || null;
  const linkRows = links.map((link, index) => {
    let linkHost = '';
    try { linkHost = new URL(link.url).host; } catch {}
    const sourceCount = 1 + (Array.isArray(link.mirrors) ? link.mirrors.length : 0);
    const routeCount = Array.isArray(link.routes) && link.routes.length ? link.routes.length : sourceCount;
    return `<div class="download-link-row ${link.status} ${index === task.currentIndex ? 'current' : ''}">
      <span class="download-link-index">${String(index + 1).padStart(2, '0')}</span>
      <span class="download-link-name" title="${esc(link.urls?.join('\n') || link.url)}">${esc(link.filename || linkHost)}</span>
      ${routeCount > 1 ? `<span class="download-link-sources">${routeCount} 线路</span>` : ''}
      <span class="download-link-state">${downloadStatusLabel(link.status)}</span>
      <span class="download-link-pct">${(Number(link.progress) || 0).toFixed(1)}%</span>
    </div>`;
  }).join('');
  const conflicts = (task.conflicts || []).map(conflict =>
    `<div class="task-conflict-row"><b>${esc(conflict.name)}</b><span>${esc(conflict.folderPath)}</span><em>${esc((conflict.reasons || []).join(' · '))}</em></div>`
  ).join('');
  const actions = [];
  if (['probing', 'downloading'].includes(task.status)) actions.push(`<button class="btn btn-ghost" type="button" data-action="acq-pause" data-id="${task.id}">${icon('pause')}暂停</button>`);
  if (running) actions.push(`<button class="btn btn-ghost" type="button" data-action="acq-cancel" data-id="${task.id}">${icon('x')}取消</button>`);
  if (task.status === 'paused') actions.push(`<button class="btn btn-primary" type="button" data-action="acq-resume" data-id="${task.id}">${icon('play')}继续</button>`);
  if (task.status === 'paused') actions.push(`<button class="btn btn-ghost" type="button" data-action="acq-cancel" data-id="${task.id}">${icon('x')}取消</button>`);
  if (['error', 'cancelled', 'interrupted'].includes(task.status)) actions.push(`<button class="btn btn-ghost" type="button" data-action="acq-retry" data-id="${task.id}">${icon('refresh')}继续 / 重试</button>`);
  if (task.status === 'done' || task.filePath || task.gameFolder) actions.push(`<button class="btn btn-ghost" type="button" data-action="acq-open-task" data-id="${task.id}">${icon('folder')}打开目录</button>`);
  if (task.status === 'conflict') {
    actions.push(`<button class="btn btn-primary" type="button" data-action="acq-resolve-overwrite" data-id="${task.id}">${icon('check')}覆盖并加入</button>`);
    actions.push(`<button class="btn btn-ghost" type="button" data-action="acq-resolve-keep" data-id="${task.id}">仅保留文件</button>`);
  }
  if (!running) actions.push(`<button class="btn btn-ghost task-delete" type="button" data-action="acq-delete-task" data-id="${task.id}">${icon('trash')}移除记录</button>`);
  const logs = (task.logs || []).slice(-3).map(line => `<div class="task-log">${esc(line.m)}</div>`).join('');
  const speedText = (task.status === 'downloading' || running) && task.speed ? `${fmtBytes(task.speed)}/s` : '—';
  const etaText = (task.status === 'downloading' || running) && task.eta ? fmtEta(task.eta) : (task.status === 'done' ? '已完成' : '—');
  const targetPath = currentLink?.filePath || task.filePath || task.targetDir || '';
  const collapsed = isTaskCollapsed(task);
  return `
    <div class="download-task ${task.status} ${collapsed ? 'is-collapsed' : ''}">
      <div class="download-task-head">
        <div class="download-task-title"><span class="download-status">${downloadStatusLabel(task.status)}</span><strong title="${esc(name)}">${esc(name)}</strong></div>
        <div class="download-task-percent">${percent.toFixed(1)}<span>%</span></div>
        <button class="task-collapse-btn ${collapsed ? '' : 'is-open'}" type="button" data-action="acq-toggle-task" data-id="${esc(task.id)}" aria-expanded="${!collapsed}" title="${collapsed ? '展开任务' : '收起任务'}">${icon('chevron-down')}</button>
      </div>
      <div class="download-task-glance">
        <span>${fmtBytes(task.got)} / ${fmtBytes(task.size)}</span>
        <span class="download-glance-speed">${esc(speedText)}</span>
        <span class="download-glance-target" title="${esc(targetPath)}">${icon('folder')}${esc(targetPath || '目标目录未设置')}</span>
      </div>
      <div class="download-task-body">
      <div class="download-task-meta">${esc(host)}${task.node ? ` · ${esc(task.node)}${task.colo ? ' (' + esc(task.colo) + ')' : ''}` : ''}<br><span>${esc(task.targetDir)}</span></div>
      <div class="download-progress"><i style="width:${percent.toFixed(2)}%"></i></div>
      <div class="download-task-stats">
        <div><span>已下载</span><b>${fmtBytes(task.got)} / ${fmtBytes(task.size)}</b></div>
        <div><span>速度</span><b>${speedText}</b></div>
        <div><span>剩余</span><b>${etaText}</b></div>
        <div><span>连接</span><b>${task.threads ? task.threads : '—'}</b></div>
      </div>
      <div class="download-route-line">
        ${task.status === 'probing'
          ? `<span class="download-route-probing">${icon('refresh', 'spin')}正在测速选择线路…</span>`
          : (selectedRoute
            ? `<span>线路</span><b>${esc(selectedRoute.host)}</b>${selectedRoute.ip ? `<span class="download-route-ip">${esc(selectedRoute.ip)}</span>` : ''}<span>${routes.length > 1 ? routes.length + ' 条 · 已选最快' : (((routes[0] || {}).single) ? '单线路 · 无需选路' : '已检测')}</span>`
            : '')}
      </div>
      ${routes.length > 1 ? `<details class="download-routes" data-task-id="${task.id}" ${state.openDownloadRoutes.has(String(task.id)) ? 'open' : ''}><summary>查看 ${routes.length} 条线路测速结果</summary><div class="download-route-list">
        ${routes.map(route => `<div class="download-route-row ${route.selected ? 'selected' : ''} ${route.ok ? 'ok' : 'bad'}">
          <div class="download-route-main">
            <span class="download-route-ip">${esc(route.ip || route.host || '未知线路')}</span>
            ${route.ip ? `<span class="download-route-host">${esc(route.host || '')}</span>` : ''}
          </div>
          <span class="download-route-speed">${route.ok ? `${fmtBytes(route.speed)}/s` : esc(route.error || '不可用')}${route.ok && route.sustained ? '<small>实测</small>' : ''}</span>
          <span class="download-route-latency">${route.ok && route.latency ? `${route.latency} ms` : ''}</span>
          <em>${route.selected ? '已选' : ''}</em>
        </div>`).join('')}
      </div></details>` : ''}
      ${links.length ? `<div class="download-links">${linkRows}</div>` : ''}
      ${task.status === 'conflict' ? `<div class="task-conflict"><strong>检测到可能重复的游戏，请选择是否覆盖：</strong>${conflicts}</div>` : ''}
      ${task.error ? `<div class="task-error">${esc(task.error)}</div>` : ''}
      ${task.status === 'error' && links.some(link => link.filePath)
        ? `<div class="task-password-retry">
            <input class="input" id="taskPassword-${esc(task.id)}" type="text" placeholder="解压密码" autocomplete="off" spellcheck="false">
            <button class="btn btn-soft btn-sm" type="button" data-action="acq-retry-extract" data-id="${esc(task.id)}">${icon('refresh')}用密码重试解压</button>
          </div>`
        : ''}
      ${actions.length ? `<div class="download-task-actions download-task-foot">${actions.join('')}</div>` : ''}
      ${logs ? `<details class="task-log-details" data-task-id="${task.id}" ${state.openTaskLogs.has(String(task.id)) ? 'open' : ''}><summary>最近日志</summary><div class="task-logs">${logs}</div></details>` : ''}
      </div>
    </div>`;
}
function renderDownloadTasks(tasks = state.downloads) {
  if (!tasks.length) {
    return `<div class="entry-empty">还没有下载任务。粘贴一个 https 链接开始。</div>`;
  }
  return tasks.map(renderDownloadTask).join('');
}

function renderAcqTaskList() {
  if (!state.downloads.length) return renderDownloadTasks([]);
  const pages = Math.max(1, Math.ceil(state.downloads.length / TASK_PAGE_SIZE));
  state.acqTaskPage = Math.max(1, Math.min(pages, state.acqTaskPage || 1));
  const pageTasks = state.downloads.slice((state.acqTaskPage - 1) * TASK_PAGE_SIZE, state.acqTaskPage * TASK_PAGE_SIZE);
  return renderDownloadTasks(pageTasks) + renderPager(state.downloads.length, state.acqTaskPage, TASK_PAGE_SIZE, 'task-page');
}

function ensureAcqRows() {
  if (!Array.isArray(state.acqLinkRows) || !state.acqLinkRows.length) {
    state.acqLinkRows = [{ url: '', mirrors: [] }];
  }
  state.acqLinkRows = state.acqLinkRows.map(row => {
    if (typeof row === 'string') return { url: row, mirrors: [] };
    return {
      url: String(row?.url || ''),
      mirrors: Array.isArray(row?.mirrors) ? row.mirrors.map(String).filter(Boolean) : [],
      mirrorOpen: !!row?.mirrorOpen
    };
  });
}

function renderAcqUrlRows() {
  ensureAcqRows();
  return state.acqLinkRows.map((row, index) => {
    const mirrorCount = row.mirrors.length;
    return `<div class="acq-url-item">
      <div class="acq-url-row">
        <span class="acq-url-index">${index + 1}</span>
        <input class="input mono" data-acq-url-index="${index}" value="${esc(row.url)}" placeholder="https://... 一个文件一行" spellcheck="false">
        <button class="acq-url-mirror${mirrorCount ? ' has-mirrors' : ''}${row.mirrorOpen ? ' open' : ''}" type="button" data-action="acq-url-mirror" data-index="${index}" title="同一文件的备用服务器">${mirrorCount ? mirrorCount + ' 镜像' : '镜像'}</button>
        <button class="acq-url-plus" type="button" data-action="acq-url-add" data-index="${index}" title="添加下一行">${icon('plus')}</button>
        ${state.acqLinkRows.length > 1 ? `<button class="acq-url-remove" type="button" data-action="acq-url-remove" data-index="${index}" title="移除这一行">${icon('x')}</button>` : ''}
      </div>
      ${row.mirrorOpen ? `<div class="acq-mirror-panel">
        <label>同一文件的备用服务器 · 一行一个</label>
        <textarea class="textarea mono" data-acq-mirror-index="${index}" rows="3" placeholder="https://mirror1.example/file.zip&#10;https://mirror2.example/file.zip" spellcheck="false">${esc(row.mirrors.join('\n'))}</textarea>
        <span>aria2 会从这些镜像中自适应测速选择；镜像地址也必须是 https。</span>
      </div>` : ''}
    </div>`;
  }).join('');
}

function updateAcqUrlRows() {
  const box = $('#acqUrlList');
  if (box) box.innerHTML = renderAcqUrlRows();
}

function addAcqUrlRow(index) {
  ensureAcqRows();
  const rowIndex = Number.isInteger(index) ? index : state.acqLinkRows.length - 1;
  const row = state.acqLinkRows[rowIndex];
  const value = String(row?.url || '').trim();
  if (!value) {
    toast('先填写上一行下载链接', 'warn');
    return;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') throw new Error();
  } catch {
    toast('下载链接必须是 https', 'warn');
    return;
  }
  state.acqLinkRows.splice(rowIndex + 1, 0, { url: '', mirrors: [] });
  updateAcqUrlRows();
  setTimeout(() => document.querySelector(`[data-acq-url-index="${rowIndex + 1}"]`)?.focus(), 20);
}

function removeAcqUrlRow(index) {
  if (!Number.isInteger(index) || state.acqLinkRows.length <= 1) return;
  state.acqLinkRows.splice(index, 1);
  updateAcqUrlRows();
}

function toggleAcqMirrors(index) {
  if (!Number.isInteger(index) || !state.acqLinkRows[index]) return;
  state.acqLinkRows[index].mirrorOpen = !state.acqLinkRows[index].mirrorOpen;
  updateAcqUrlRows();
  setTimeout(() => document.querySelector(`[data-acq-mirror-index="${index}"]`)?.focus(), 20);
}

function validHttps(url) {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

async function startAcqRows() {
  ensureAcqRows();
  const rows = state.acqLinkRows.filter(row => String(row.url || '').trim());
  if (!rows.length) { toast('先填写至少一行下载链接', 'warn'); return; }
  for (const row of rows) {
    if (!validHttps(String(row.url || '').trim())) {
      toast('下载链接必须是 https：' + row.url, 'warn');
      return;
    }
    if (!row.mirrors.every(validHttps)) {
      toast('镜像链接也必须是 https', 'warn');
      return;
    }
  }
  const select = $('#acqTargetSelect');
  const targetDir = select && select.value !== '__custom__' ? select.value : String($('#acqTargetCustom')?.value || '').trim();
  if (!targetDir) { toast('请选择保存目录', 'warn'); return; }
  if (state.busy.acqDownload) return;
  const submit = document.querySelector('[data-action="acq-start-download"]');
  state.busy.acqDownload = true;
  if (submit) {
    submit.disabled = true;
    submit.innerHTML = `${icon('refresh', 'spin')}正在启动…`;
  }
  try {
    const result = await api('/api/downloads', {
      method: 'POST',
      body: {
        links: rows.map(row => ({ url: String(row.url || '').trim(), mirrors: row.mirrors })),
        targetDir,
        autoExtract: !!$('#acqAutoExtract')?.checked,
        autoAdd: !!$('#acqAutoAdd')?.checked,
        password: String($('#acqArchivePassword')?.value || '').trim()
      }
    });
    state.downloads = result.downloads || state.downloads;
    syncDownloadFeedback(state.downloads, { silent: true });
    state.acqLinkRows = [{ url: '', mirrors: [] }];
    updateAcqUrlRows();
    updateAcqTaskList();
    toast('下载任务已开始', 'success');
    document.querySelector('[data-acq-url-index="0"]')?.focus();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    state.busy.acqDownload = false;
    if (submit) {
      submit.disabled = false;
      submit.innerHTML = `${icon('download')}开始下载`;
    }
  }
}
function syncDownloadFeedback(tasks, { silent = false } = {}) {
  const previous = state.downloadStatuses instanceof Map ? state.downloadStatuses : new Map();
  const collapsed = state.taskCollapsed instanceof Map ? state.taskCollapsed : new Map();
  let collapseChanged = false;
  const next = new Map();
  for (const task of Array.isArray(tasks) ? tasks : []) {
    const status = task.status || 'unknown';
    next.set(task.id, status);
    const old = previous.get(task.id);
    if (status === 'done' && !collapsed.has(String(task.id))) { collapsed.set(String(task.id), true); collapseChanged = true; }
    if (old === 'done' && status !== 'done') { collapsed.set(String(task.id), false); collapseChanged = true; }
    if (old === status) continue;
    if (silent || old === undefined) continue;
    const title = task.title || task.filename || '下载任务';
    if (status === 'probing') toast(`正在探测线路：${title}`, 'info');
    else if (status === 'downloading') toast(`开始下载：${title}`, 'info');
    else if (status === 'extracting') toast(`下载完成，正在自动解压：${title}`, 'info', 4500);
    else if (status === 'processing') toast(`解压完成，正在加入游戏库：${title}`, 'info', 4500);
    else if (status === 'done') {
      const joined = (task.createdGameIds || []).length > 0;
      const extracted = task.autoExtract !== false && !!task.gameFolder;
      const detail = joined ? '，已自动解压并加入游戏库' : (extracted ? '，已自动解压' : '');
      toast(`已完成：${title}${detail}${task.aiJobId ? '，AI 补全已开始' : ''}`, 'success', 5000);
      if (task.aiJobId) openAiJobWindow(task.aiJobId, (task.createdGameIds || []).length || 1);
    }
    else if (status === 'conflict') toast(`需要确认重复游戏：${title}`, 'warn', 5500);
    else if (status === 'error') toast(`失败：${title}${task.error ? ' — ' + task.error : ''}`, 'error', 7000);
  }
  state.downloadStatuses = next;
  state.taskCollapsed = collapsed;
  if (collapseChanged) writeTaskCollapseState();
}

function ensureFastScanSelection(scan) {
  if (!scan || scan.status === 'running' || scan.id === state.fastScanJobId) return;
  state.fastScanJobId = scan.id;
  state.fastScanSelection = new Set(
    (scan.candidates || []).filter(item => item.strict && !item.existing && !item.imported).map(item => item.id)
  );
}

function renderFastScanPanel() {
  const scan = state.fastScan;
  if (!scan || !scan.status || scan.status === 'idle') return '';
  ensureFastScanSelection(scan);
  const running = scan.status === 'running';
  const preview = scan.mode === 'preview';
  const results = Array.isArray(scan.results) ? scan.results : [];
  const candidates = Array.isArray(scan.candidates) ? scan.candidates : [];
  const names = results.filter(item => item.status === 'created').slice(-8).map(item => item.name);
  const selected = state.fastScanSelection instanceof Set ? state.fastScanSelection : new Set();
  const lowCount = candidates.filter(candidate => candidate.confidence === 'low').length;
  const visibleCandidates = preview && state.fastScanShowLow ? candidates : candidates.filter(candidate => candidate.confidence !== 'low');
  const reviewRows = preview ? visibleCandidates.map(candidate => {
    const disabled = candidate.imported || candidate.existing;
    const checked = disabled ? false : selected.has(candidate.id);
    const level = candidate.confidence === 'high' ? '高置信' : candidate.confidence === 'suspect' ? '疑似' : '低置信';
    return `<label class="acq3-review-item ${candidate.confidence || 'low'} ${checked ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}">
      <input type="checkbox" data-scan-id="${esc(candidate.id)}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
      <span class="acq3-review-copy">
        <b>${esc(candidate.name)}</b>
        <small title="${esc(candidate.path)}">${esc(candidate.path)}</small>
        <small>${candidate.signals?.length ? esc(candidate.signals.join(' · ')) : '仅凭目录判断'}${candidate.entry ? '' : ' · 无启动器'}</small>
      </span>
      <em>${candidate.imported ? '已导入' : candidate.existing ? '已在库' : level}</em>
    </label>`;
  }).join('') : '';
  return `
    <div class="acq3-fast ${running ? 'is-running' : ''} ${scan.status === 'error' ? 'is-error' : ''}">
      <div class="acq3-fast-head">
        ${running ? icon('refresh', 'spin') : icon(scan.status === 'error' ? 'alert' : 'check')}
        <b>${running ? '正在扫描' : scan.status === 'error' ? '扫描失败' : preview ? '扫描完成，等待确认' : '扫描完成'}</b>
        <span>${running
          ? (scan.current ? esc(scan.current) : '准备中…')
          : preview
            ? `发现 ${candidates.length} 个候选，已选 ${selected.size} 个`
            : `导入 ${Number(scan.created) || 0} 个，跳过 ${Number(scan.skipped) || 0} 个`}</span>
        ${running ? `<button class="btn btn-ghost btn-sm" type="button" data-action="acq-fast-cancel">停止</button>` : ''}
      </div>
      ${scan.error ? `<p class="acq3-fast-error">${esc(scan.error)}</p>` : ''}
      ${preview && running ? `<div class="acq3-fast-logs">${(scan.logs || []).slice(-3).map(item => `<span>${esc(item.m)}</span>`).join('')}</div>` : ''}
      ${preview && !running ? `
        ${candidates.length
          ? `<div class="acq3-review-head"><span>只导入你确认的目录；低置信项目默认不勾选。</span><span>已选 ${selected.size} / ${candidates.length}</span></div>
             <div class="acq3-review-list">${reviewRows || '<div class="acq3-empty-inline">低置信候选已隐藏。需要时点下方按钮展开。</div>'}</div>
             <div class="acq3-review-actions">
               <button class="btn btn-ghost btn-sm" type="button" data-action="acq-fast-select-all">全选可导入</button>
               ${lowCount ? `<button class="btn btn-ghost btn-sm" type="button" data-action="acq-fast-toggle-low">${state.fastScanShowLow ? '隐藏低置信' : `显示低置信 ${lowCount}`}</button>` : ''}
               <button class="btn btn-primary btn-sm" id="acqFastImportBtn" type="button" data-action="acq-fast-import" ${selected.size ? '' : 'disabled'}>导入选中 ${selected.size} 个</button>
             </div>`
          : `<div class="acq3-empty-inline">没有发现可信的候选，不会导入任何内容。</div>`}
      ` : ''}
      ${!preview && names.length ? `<div class="acq3-fast-results">${names.map(name => `<span>${esc(name)}</span>`).join('')}</div>` : ''}
      ${!preview && running ? `<div class="acq3-fast-logs">${(scan.logs || []).slice(-3).map(item => `<span>${esc(item.m)}</span>`).join('')}</div>` : ''}
    </div>`;
}

function renderAcqActivity() {
  const scan = state.fastScan;
  const active = state.downloads.filter(task => ['queued', 'probing', 'downloading', 'extracting', 'processing'].includes(task.status));
  const scanning = scan?.status === 'running';
  if (!scanning && !active.length) return '';
  const parts = [];
  if (scanning) {
    const found = scan.mode === 'preview' ? (scan.candidates || []).length : (Number(scan.created) || 0);
    parts.push(`<span class="acq3-activity-item">${icon('refresh', 'spin')}扫描中${scan.current ? ' · ' + esc(scan.current) : ''}<em>${scan.mode === 'preview' ? '已发现 ' : '已导入 '}${found}</em></span>`);
  }
  if (active.length) {
    const byStatus = active.reduce((map, task) => {
      map[task.status] = (map[task.status] || 0) + 1;
      return map;
    }, {});
    const label = Object.entries(byStatus).map(([status, count]) => `${downloadStatusLabel(status)} ${count}`).join(' · ');
    parts.push(`<span class="acq3-activity-item">${icon('download')}${label}<button class="acq3-activity-link" type="button" data-action="acq-mode" data-mode="download">查看</button></span>`);
  }
  return `<div class="acq3-activity">${parts.join('')}</div>`;
}

function renderAcquisitionPage() {
  const roots = acqRoots();
  const settings = state.settings || {};
  ensureAcqRows();
  const activeDownloads = state.downloads.filter(task => ['queued', 'probing', 'downloading', 'extracting', 'processing'].includes(task.status));
  const visibleGames = state.games.filter(game => game.folderExists && game.entryExists).length;
  const mode = ['library', 'local', 'download'].includes(state.acqMode) ? state.acqMode : 'library';
  const defaultTarget = settings.downloadDir || (roots[0] || '');
  const rootRows = roots.length
    ? roots.map(root => `<div class="acq3-root">
        <span class="acq3-root-icon">${icon('folder')}</span>
        <span class="acq3-root-copy"><b title="${esc(root)}">${esc(root)}</b><small>${acqRootCount(root)} 部已收录</small></span>
        <button class="acq3-root-remove" type="button" data-action="acq-remove-root" data-path="${esc(root)}" title="移除主文件夹">${icon('x')}</button>
      </div>`).join('')
    : `<div class="acq3-empty-inline">还没有主文件夹。添加后，扫描和下载都会自动归入这个目录。</div>`;
  const targetOptions = roots.map(root => `<option value="${esc(root)}">${esc(root)}</option>`).join('') +
    `<option value="__custom__">自定义目录…</option>`;
  const availability = state.downloadAvailable || {};
  const autoExtractEnabled = settings.downloadAutoExtract !== false;
  const autoAddEnabled = autoExtractEnabled && settings.downloadAutoAdd !== false;
  const toolNote = availability.aria2 === false
    ? '缺少内置下载引擎，下载暂不可用。'
    : (availability.sevenZip === false ? '缺少 7-Zip，下载后可手动解压。' : '');
  const modeTabs = [
    { id: 'library', icon: 'database', title: '库目录', desc: '扫描已有文件夹' },
    { id: 'local', icon: 'folder', title: '导入本机', desc: '单个游戏或整个目录' },
    { id: 'download', icon: 'download', title: '链接下载', desc: '粘贴 https 直链' }
  ].map(item => `<button class="acq3-tab ${mode === item.id ? 'active' : ''}" type="button" data-action="acq-mode" data-mode="${item.id}">
      ${icon(item.icon)}<span><b>${item.title}</b><small>${item.desc}</small></span>
    </button>`).join('');

  const localPanel = `
    <section class="acq3-card acq3-import">
      <div class="acq3-card-head">
        <div><span class="acq3-step-no">01</span><h2>选择游戏文件夹</h2></div>
        <span class="acq3-card-meta">本机已有文件</span>
      </div>
      <p class="acq3-card-lead">选中游戏所在的文件夹，星见会寻找启动入口，自动识别名称和封面。合集目录也可以直接添加。</p>
      <input type="hidden" id="acqLocalPath">
      <button class="acq3-drop" id="acqLocalPicker" type="button" data-action="acq-browse-local">
        <span class="acq3-drop-icon">${icon('folder')}</span>
        <span class="acq3-drop-copy">
          <b id="acqLocalPathLabel">点击选择游戏文件夹</b>
          <small id="acqLocalPathNote">也可以直接点「添加」，在选择窗口里选</small>
        </span>
        <span class="acq3-drop-cta">${icon('folder')}浏览…</span>
      </button>
      <div class="acq3-actions">
        <button class="btn btn-primary" id="acqLocalAddBtn" type="button" data-action="acq-add-local">${icon('plus')}添加到游戏库</button>
        <span class="acq3-action-note">不会移动原文件；重复游戏会先询问。</span>
      </div>
    </section>
    <section class="acq3-card acq3-scan-card">
      <div class="acq3-card-head">
        <div><span class="acq3-step-no">02</span><h2>扫描一个目录</h2></div>
        <span class="acq3-card-meta">批量导入 · 快速扫描</span>
      </div>
      <p class="acq3-card-lead">选择一个包含多个游戏的上层目录。星见会快速向下寻找启动器，但不会自动导入；扫描结束后会列出候选，由你确认后再加入。重复游戏会保留，由你之后处理。</p>
      <div class="acq3-scan-picker">
        <button class="btn btn-ghost" type="button" data-action="acq-browse-scan-dir">${icon('folder')}选择扫描目录</button>
        <code id="acqScanPathLabel">${state.acqScanPath ? esc(state.acqScanPath) : '尚未选择目录'}</code>
        <button class="btn btn-primary" type="button" data-action="acq-fast-scan-dir" ${state.fastScan?.status === 'running' ? 'disabled' : ''}>${icon('search')}扫描并预览</button>
      </div>
      ${renderFastScanPanel()}
    </section>`;

  const downloadPanel = `
    <section class="acq3-download-grid">
      <div class="acq3-card acq3-download-main">
        <div class="acq3-card-head">
          <div><span class="acq3-step-no">01</span><h2>粘贴下载链接</h2></div>
          <span class="acq3-card-meta">aria2 · 断点续传</span>
        </div>
        <p class="acq3-card-lead">一行一个文件；需要多行时点输入框后面的 +。多个服务器可以在「镜像」里补充，下载器会自动选择较快的线路。</p>
        <div class="acq-url-list acq3-url-list" id="acqUrlList">${renderAcqUrlRows()}</div>
        <div class="acq3-advanced-line">
          <label><input type="checkbox" id="acqAutoExtract" ${autoExtractEnabled ? 'checked' : ''}> 下载后自动解压</label>
          <label><input type="checkbox" id="acqAutoAdd" ${autoAddEnabled ? 'checked' : ''}> 解压后加入游戏库</label>
          ${toolNote ? `<span>${esc(toolNote)}</span>` : ''}
        </div>
        <div class="acq3-password-row">
          <label for="acqArchivePassword">解压密码</label>
          <input class="input" id="acqArchivePassword" type="text" value="${esc(state.acqPassword || '')}" placeholder="压缩包没有加密就留空" autocomplete="off" spellcheck="false">
          <span>遇到加密压缩包时填写，密码只保存在本机任务里。</span>
        </div>
      </div>
      <aside class="acq3-card acq3-target-card">
        <div class="acq3-card-head">
          <div><span class="acq3-step-no">02</span><h2>保存到</h2></div>
        </div>
        <p class="acq3-card-lead">默认放在主文件夹内，下载完成后可以直接按压缩包名建立目录。</p>
        <select class="select" id="acqTargetSelect">${targetOptions}</select>
        <button class="btn btn-ghost btn-sm acq3-browse-target" type="button" data-action="acq-browse-target">${icon('folder')}选择其他目录…</button>
        <input class="input mono acq-custom-target" id="acqTargetCustom" value="${esc(defaultTarget)}" placeholder="自定义保存目录">
        <div class="acq3-target-actions">
          <button class="btn btn-primary acq3-start" type="button" data-action="acq-start-download">${icon('download')}开始下载</button>
          <span class="acq3-action-note">至少填写一个链接</span>
        </div>
      </aside>
    </section>`;

  const libraryPanel = `
    <section class="acq3-card">
      <div class="acq3-card-head">
        <div><span class="acq3-step-no">01</span><h2>库目录</h2></div>
        <div class="acq3-card-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-action="acq-fast-scan-library" ${state.fastScan?.status === 'running' ? 'disabled' : ''}>${icon('search')}刷新主库</button>
          <button class="btn btn-soft btn-sm" type="button" data-action="acq-add-root">${icon('plus')}添加目录</button>
        </div>
      </div>
      <p class="acq3-card-lead">清晰扫描只检查每个主文件夹的下一级目录，把每个平级目录视为一部游戏；不会自动入库，扫描结束后由你确认。</p>
      <div class="acq3-root-list">${rootRows}</div>
      <div class="acq3-library-stats">
        <span><b>${roots.length}</b> 个主文件夹</span>
        <span><b>${state.games.length}</b> 部游戏已收录</span>
        <span><b id="acqLibraryActiveCount">${activeDownloads.length}</b> 个下载进行中</span>
      </div>
      ${renderFastScanPanel()}
    </section>`;

  return `
    <section class="acq3-page">
      <header class="acq3-head">
        <div>
          <p class="acq3-eyebrow">ACQUIRE GAME</p>
          <h2>把游戏放进库。</h2>
          <p class="acq3-lead">从本机导入，或者粘贴一个下载链接。三步以内完成，不需要先理解目录结构。</p>
        </div>
        <div class="acq3-summary">
          <span><b>${state.games.length}</b> 部游戏</span>
          <i></i>
          <span><b>${roots.length}</b> 个目录</span>
          <i></i>
          <span id="acqHeaderActive" class="${activeDownloads.length ? 'is-live' : ''}"><b id="acqHeaderActiveCount">${activeDownloads.length}</b> 个下载中</span>
        </div>
      </header>
      ${renderAcqActivity()}
      <div class="acq3-tabs" role="tablist">${modeTabs}</div>
      <div class="acq3-panel">${mode === 'download' ? downloadPanel : mode === 'library' ? libraryPanel : localPanel}</div>
      <section class="acq3-tasks">
        <div class="acq3-tasks-head">
          <h3>下载任务</h3>
          <span class="acq-task-count">${state.downloads.length} 个</span>
          <button class="icon-btn" type="button" data-action="acq-refresh-downloads" title="刷新">${icon('refresh')}</button>
        </div>
        <div id="acqTaskList">${renderAcqTaskList()}</div>
      </section>
    </section>`;
}

function renderAcquisitionPageLegacy() {
  const roots = acqRoots();
  const settings = state.settings || {};
  ensureAcqRows();
  const defaultTarget = settings.downloadDir || (roots[0] || '');
  const rootRows = roots.length
    ? roots.map(root => {
        const exists = state.settings?.rootExists !== false;
        return `<div class="root-row">
          <span class="root-row-icon">${icon('folder')}</span>
          <span class="root-row-main"><b title="${esc(root)}">${esc(root)}</b><small>${acqRootCount(root)} 部已收录</small></span>
          <button class="root-remove" type="button" data-action="acq-remove-root" data-path="${esc(root)}" title="从主文件夹移除">${icon('x')}</button>
        </div>`;
      }).join('')
    : `<div class="entry-empty">还没有主文件夹，先添加一个。</div>`;
  const targetOptions = roots.map(root => `<option value="${esc(root)}">${esc(root)}</option>`).join('') +
    `<option value="__custom__">自定义目录…</option>`;
  const availability = state.downloadAvailable || {};
  const toolNote = availability.aria2 === false
    ? '缺少内置下载引擎 tools/aria2/aria2c.exe，下载功能不可用。'
    : (availability.sevenZip === false ? '缺少内置 7-Zip；下载可正常进行，但不会自动解压。' : '');
  return `
    <section class="acquire-page acq2-page">
      <header class="acq2-head">
        <p class="acq2-lead">粘贴下载链接，选择保存位置。星见会按顺序下载，完成后统一整理。</p>
      </header>

      <section class="acq2-block acq2-folders">
        <div class="acq2-block-head">
          <div>
            <span class="acq2-tool-eyebrow">MAIN FOLDERS</span>
            <h2>主文件夹 <span class="acq2-block-count">${roots.length}</span></h2>
          </div>
          <div class="acq2-block-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-action="scan">${icon('refresh')}扫描</button>
          </div>
        </div>
        <div class="acq2-root-grid">${rootRows}</div>
        <p class="acq2-hint">扫描时只处理一级子文件夹；库目录外的自由选择不会被标记失效。</p>
        <div class="acq2-root-actions">
          <button class="btn btn-soft btn-sm acq2-confirm" type="button" data-action="acq-add-root">${icon('plus')}添加文件夹</button>
        </div>
      </section>

      <section class="acq2-block acq2-free">
        <div class="acq2-block-head">
          <div>
            <span class="acq2-tool-eyebrow">LOCAL</span>
            <h2>自由选择</h2>
          </div>
          <span class="acq2-tool-meta">本地游戏文件夹</span>
        </div>
        <input type="hidden" id="acqLocalPath">
        <button class="acq2-free-picker" id="acqLocalPicker" type="button" data-action="acq-browse-local" title="选择游戏文件夹">
          <span class="acq2-free-picker-icon">${icon('folder')}</span>
          <span class="acq2-free-picker-copy">
            <b id="acqLocalPathLabel">选择一个包含游戏的文件夹</b>
            <small id="acqLocalPathNote">点击选择；支持包含 exe、README 的目录</small>
          </span>
          <span class="acq2-free-picker-cta">浏览</span>
        </button>
        <p class="acq2-hint">选中后点「添加本地游戏」；也可以直接点按钮，先选择再添加。</p>
        <div class="acq2-free-actions">
          <button class="btn btn-soft btn-sm acq2-confirm" id="acqLocalAddBtn" type="button" data-action="acq-add-local" title="选择文件夹并立即添加">${icon('plus')}添加本地游戏</button>
        </div>
      </section>

      <section class="acq2-download">
        <div class="acq2-download-head">
          <div>
            <span class="acq2-tool-eyebrow">DOWNLOAD</span>
            <h2>下载</h2>
          </div>
          <span class="acq2-micro">aria2 · 多镜像 · 顺序下载</span>
        </div>
        <div class="acq2-download-main">
          <div class="acq2-step"><span>01</span><h2>下载链接</h2></div>
          <div class="acq-url-list" id="acqUrlList">${renderAcqUrlRows()}</div>
          <p class="acq2-hint">一行一个文件；有多个服务器时点「镜像」填入，aria2 会自适应测速选择。当前行不为空时，点 + 添加下一行。</p>
        </div>

        <aside class="acq2-target">
          <div class="acq2-step"><span>02</span><h2>保存到</h2></div>
          <div class="acq2-target-box">
            <select class="select" id="acqTargetSelect">${targetOptions}</select>
            <button class="btn btn-ghost btn-sm" type="button" data-action="acq-browse-target">${icon('folder')}浏览…</button>
            <input class="input mono acq-custom-target" id="acqTargetCustom" value="${esc(defaultTarget)}" placeholder="自定义保存目录">
          </div>
          <p class="acq2-hint">在主文件夹内会自动解压，并用第一个压缩包名建目录。</p>
        </aside>

        <footer class="acq2-download-foot">
          <div class="acq2-options">
            <label><input type="checkbox" id="acqAutoExtract" ${settings.downloadAutoExtract !== false ? 'checked' : ''}> 自动解压</label>
            <label><input type="checkbox" id="acqAutoAdd" ${settings.downloadAutoAdd !== false ? 'checked' : ''}> 解压后加入库</label>
            <span>${toolNote}</span>
          </div>
          <button class="btn btn-primary acq2-start" type="button" data-action="acq-start-download">${icon('download')}开始下载</button>
        </footer>
      </section>

      <section class="acq2-tasks">
        <div class="acq2-tasks-head">
          <h3>下载任务</h3>
          <span class="acq-task-count">${state.downloads.length} 个</span>
          <button class="icon-btn" type="button" data-action="acq-refresh-downloads" title="刷新">${icon('refresh')}</button>
        </div>
        <div id="acqTaskList">${renderDownloadTasks()}</div>
      </section>
    </section>`;
}

function syncAcqTargetUi() {
  const select = $('#acqTargetSelect');
  const custom = $('#acqTargetCustom');
  if (!select || !custom) return;
  const isCustom = select.value === '__custom__';
  custom.classList.toggle('show', isCustom);
  if (isCustom && !custom.value) custom.value = state.settings.downloadDir || '';
}

function stopAcqPolling() {
  if (state.acqPollTimer) {
    clearInterval(state.acqPollTimer);
    state.acqPollTimer = null;
  }
}

function updateAcqTaskList(fromPoll = false) {
  const acquireCount = $('#countAcquire');
  if (acquireCount) acquireCount.textContent = state.downloads.length;
  const activeCount = state.downloads.filter(task => ['queued', 'probing', 'downloading', 'extracting', 'processing'].includes(task.status)).length;
  const headerActive = $('#acqHeaderActive');
  if (headerActive) headerActive.classList.toggle('is-live', activeCount > 0);
  const headerCount = $('#acqHeaderActiveCount');
  if (headerCount) headerCount.textContent = activeCount;
  const libraryCount = $('#acqLibraryActiveCount');
  if (libraryCount) libraryCount.textContent = activeCount;
  const el = $('#acqTaskList');
  if (el) {
    el.querySelectorAll('.download-routes[open]').forEach(details => {
      const list = details.querySelector('.download-route-list');
      const taskId = details.dataset.taskId;
      if (list && taskId) state.downloadRouteScrolls.set(taskId, list.scrollTop);
    });
    el.innerHTML = renderAcqTaskList();
    el.querySelectorAll('.download-routes[open]').forEach(details => {
      const list = details.querySelector('.download-route-list');
      const taskId = details.dataset.taskId;
      if (list && taskId) list.scrollTop = state.downloadRouteScrolls.get(taskId) || 0;
    });
  }
  const card = $('.acq-task-count');
  if (card) card.textContent = state.downloads.length + ' 个';
  const active = state.downloads.some(task => ['queued', 'probing', 'downloading', 'extracting', 'processing'].includes(task.status));
  if (active) startAcqPolling();
  else stopAcqPolling();
}

async function loadAcquisition() {
  try {
    const data = await api('/api/downloads');
    state.downloads = Array.isArray(data.downloads) ? data.downloads : [];
    state.downloadAvailable = data.available || null;
    syncDownloadFeedback(state.downloads, { silent: state.downloadStatuses.size === 0 });
    const recentAiTask = state.downloads.find(task => task.aiJobId && task.status === 'done' && !state.seenAiJobs.has(task.aiJobId) && Date.now() - (task.updatedAt || 0) < 5 * 60 * 1000);
    if (recentAiTask) openAiJobWindow(recentAiTask.aiJobId, (recentAiTask.createdGameIds || []).length || 1);
    if (state.tab === 'acquisition') {
      updateAcqTaskList();
      const select = $('#acqTargetSelect');
      if (select && !select.value && acqRoots()[0]) select.value = acqRoots()[0];
      syncAcqTargetUi();
    }
  } catch (err) {
    if (state.tab === 'acquisition') toast(err.message, 'error');
  }
}

function startAcqPolling() {
  if (state.acqPollTimer) return;
  state.acqPollTimer = setInterval(async () => {
    try {
      const data = await api('/api/downloads');
      state.downloads = Array.isArray(data.downloads) ? data.downloads : [];
      state.downloadAvailable = data.available || state.downloadAvailable;
      syncDownloadFeedback(state.downloads);
      if (state.tab === 'acquisition') updateAcqTaskList(true);
      if (!state.downloads.some(task => ['queued', 'probing', 'downloading', 'extracting', 'processing'].includes(task.status))) {
        stopAcqPolling();
      }
    } catch {
      stopAcqPolling();
    }
  }, 1000);
}

function openAcquisitionPage() {
  libraryReturnState = null;
  state.tab = 'acquisition';
  if (!['library', 'local', 'download'].includes(state.acqMode)) state.acqMode = 'library';
  if (state.downloads.some(task => ['queued', 'probing', 'downloading', 'extracting', 'processing'].includes(task.status))) state.acqMode = 'download';
  state.pageGameId = null;
  state.collectionId = null;
  renderChrome();
  renderView();
  document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' });
  loadAcquisition();
}

async function browseAcqScanDir() {
  try {
    const picked = await api('/api/dialog/folder', { method: 'POST', body: { title: '选择要快速扫描的目录', initialDir: state.settings.root || '' } });
    if (!picked.path) return;
    state.acqScanPath = picked.path;
    renderView();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function stopFastScanPolling() {
  if (state.fastScanTimer) clearInterval(state.fastScanTimer);
  state.fastScanTimer = null;
}

function startFastScanPolling() {
  stopFastScanPolling();
  state.fastScanTimer = setInterval(async () => {
    try {
      const data = await api('/api/fast-scan');
      state.fastScan = data.scan || state.fastScan;
      if (state.tab === 'acquisition') renderView();
      if (state.fastScan?.status !== 'running') {
        stopFastScanPolling();
        await refreshState({ silent: true });
        if (state.tab === 'acquisition') {
          renderChrome();
          renderView();
        }
        const scan = state.fastScan;
        if (scan?.status === 'done') {
          if (scan.mode === 'preview') toast(`扫描完成，发现 ${(scan.candidates || []).length} 个候选，请确认`, 'success', 5200);
          else toast(`扫描完成，导入 ${scan.created || 0} 部`, 'success');
        }
        if (scan?.status === 'error') toast(scan.error || '扫描失败', 'error');
      }
    } catch {
      stopFastScanPolling();
    }
  }, 650);
}

async function startFastScan(mode) {
  const path = String(state.acqScanPath || '').trim();
  if (mode !== 'library' && !path) {
    toast('先选择一个要扫描的目录', 'warn');
    return;
  }
  try {
    const body = mode === 'library' ? { mode: 'library' } : { mode: 'preview', path };
    const result = await api('/api/fast-scan', { method: 'POST', body });
    state.fastScan = result.scan || null;
    state.fastScanJobId = '';
    state.fastScanSelection = new Set();
    state.fastScanShowLow = false;
    toast(mode === 'library' ? '快速扫描已开始' : '正在扫描目录，完成后会先给你确认', 'info', 4200);
    renderView();
    startFastScanPolling();
  } catch (error) {
    toast(error.message || '扫描启动失败', 'error');
  }
}

function updateFastScanControls() {
  const button = document.querySelector('#acqFastImportBtn');
  const count = document.querySelector('.acq3-review-head span:last-child');
  const selected = state.fastScanSelection instanceof Set ? state.fastScanSelection : new Set();
  if (button) {
    button.disabled = !selected.size;
    button.textContent = `导入选中 ${selected.size} 个`;
  }
  const candidates = state.fastScan?.candidates || [];
  if (count) count.textContent = `已选 ${selected.size} / ${candidates.length}`;
}

function toggleFastScanSelectAll() {
  const scan = state.fastScan;
  if (!scan) return;
  const selectable = (scan.candidates || []).filter(item =>
    !item.imported && !item.existing && (state.fastScanShowLow || item.confidence !== 'low')
  );
  const selected = state.fastScanSelection instanceof Set ? state.fastScanSelection : new Set();
  const allSelected = selectable.length > 0 && selectable.every(item => selected.has(item.id));
  state.fastScanSelection = new Set(allSelected ? [] : selectable.map(item => item.id));
  renderView();
}

async function importFastScanSelection() {
  const scan = state.fastScan;
  const selected = state.fastScanSelection instanceof Set ? state.fastScanSelection : new Set();
  const candidates = (scan?.candidates || []).filter(item => selected.has(item.id) && !item.imported && !item.existing);
  if (!candidates.length) { toast('先勾选要导入的游戏', 'warn'); return; }
  const low = candidates.filter(item => !item.strict).length;
  const ok = await confirmDialog({
    title: '确认导入扫描结果',
    text: `将导入 ${candidates.length} 个目录。${low ? `其中 ${low} 个是低置信候选，可能是工具或普通程序。` : '这些候选都有明确的游戏特征。'}`,
    details: candidates.slice(0, 8).map(item => ({ name: item.name, reasons: [item.path, item.entry ? '启动器：' + basename(item.entry) : '无启动器'] })),
    confirmText: `导入 ${candidates.length} 个`,
    danger: low > 0
  });
  if (!ok) return;
  try {
    const result = await api('/api/fast-scan/import', { method: 'POST', body: { ids: candidates.map(item => item.id) } });
    state.fastScan = result.scan || state.fastScan;
    state.fastScanSelection = new Set();
    await refreshState({ silent: true });
    renderChrome();
    renderView();
    toast(`已确认导入 ${result.created?.length || candidates.length} 部游戏`, 'success');
  } catch (error) {
    toast(error.message || '导入失败', 'error');
  }
}

async function cancelFastScan() {
  try {
    const result = await api('/api/fast-scan/cancel', { method: 'POST', body: {} });
    state.fastScan = result.scan || state.fastScan;
    stopFastScanPolling();
    renderView();
    toast('已停止扫描', 'info');
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function addLocalGamePath(folderPath, { silent = false } = {}) {
  const path = String(folderPath || '').trim();
  if (!path) { toast('先选择一个游戏文件夹', 'warn'); return false; }
  try {
    await api('/api/games', { method: 'POST', body: { path } });
  } catch (err) {
    if (err.code === 'GAME_CONFLICT' && err.details && Array.isArray(err.details.conflicts)) {
      const conflicts = err.details.conflicts.slice(0, 6).map(item => ({
        name: item.name,
        reasons: (item.reasons || []).slice(0, 4)
      }));
      const ok = await confirmDialog({
        title: '检测到可能重复的游戏',
        text: '这个文件夹可能已经在库里，或与已有游戏是同一部。覆盖会移除旧的库索引，不会删除旧游戏文件。',
        details: conflicts,
        confirmText: '覆盖并添加',
        danger: true
      });
      if (!ok) return false;
      await api('/api/games', { method: 'POST', body: { path, overwrite: true } });
    } else {
      throw err;
    }
  }
  await refreshState({ silent: true });
  if (!silent) toast('已添加本地游戏', 'success');
  return true;
}

async function refreshDownloadTasks() {
  await loadAcquisition();
}

async function addAcqRoot() {
  try {
    const picked = await api('/api/dialog/folder', { method: 'POST', body: { title: '选择主文件夹', initialDir: state.settings.root || '' } });
    if (!picked.path) return;
    const result = await api('/api/roots', { method: 'POST', body: { path: picked.path } });
    state.settings = result.settings || state.settings;
    renderChrome();
    renderView();
    toast('已添加主文件夹，开始扫描', 'success');
    await startImportPreview({ mode: 'combined', roots: [picked.path], title: '添加主库并扫描' });
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function removeAcqRoot(root) {
  const folderName = String(root || '').split(/[\\/]/).filter(Boolean).pop() || root;
  const isLast = acqRoots().length <= 1;
  const ok = await confirmDialog({
    title: '从主文件夹移除文件夹「' + folderName + '」？',
    text: isLast
      ? '只会停止扫描这个目录，不会删除游戏文件，也不会从库里移除已经收录的内容。这是最后一个主目录，删除后刷新库将暂停使用。'
      : '只会停止扫描这个目录，不会删除游戏文件，也不会从库里移除已经收录的内容。',
    confirmText: '从主文件夹移除',
    danger: true
  });
  if (!ok) return;
  try {
    const result = await api('/api/roots', { method: 'DELETE', body: { path: root } });
    state.settings = result.settings || state.settings;
    renderChrome();
    renderView();
    toast(acqRoots().length ? '已从主文件夹移除文件夹' : '已移除最后一个主目录，刷新库已暂停；添加目录后恢复', acqRoots().length ? 'success' : 'warn', 5000);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function browseAcqLocal() {
  try {
    const picked = await api('/api/dialog/folder', { method: 'POST', body: { title: '选择游戏文件夹', initialDir: state.settings.root || '' } });
    if (!picked.path) return;
    const input = $('#acqLocalPath');
    if (input) input.value = picked.path;
    syncAcqLocalAction();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function syncAcqLocalAction() {
  const input = $('#acqLocalPath');
  const button = $('#acqLocalAddBtn');
  if (!input || !button) return;
  const hasPath = !!input.value.trim();
  button.title = hasPath ? '按当前路径直接添加' : '选择文件夹并立即添加';
  const picker = $('#acqLocalPicker');
  const label = $('#acqLocalPathLabel');
  const note = $('#acqLocalPathNote');
  if (picker) picker.classList.toggle('has-path', hasPath);
  if (label) label.textContent = hasPath ? input.value.trim() : '选择一个包含游戏的文件夹';
  if (note) note.textContent = hasPath ? '已选择，点「添加本地游戏」加入' : '点击选择；支持包含 exe、README 的目录';
}

async function addAcqLocal() {
  const input = $('#acqLocalPath');
  if (!input) return;
  let folderPath = input.value.trim();
  if (!folderPath) {
    try {
      const picked = await api('/api/dialog/folder', { method: 'POST', body: { title: '选择游戏文件夹', initialDir: state.settings.root || '' } });
      if (!picked.path) return;
      folderPath = picked.path;
      input.value = folderPath;
      syncAcqLocalAction();
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
  }
  await startImportPreview({ mode: 'single', path: folderPath, title: '导入单个游戏' });
  input.value = '';
  syncAcqLocalAction();
}

async function browseAcqTarget() {
  try {
    const picked = await api('/api/dialog/folder', { method: 'POST', body: { title: '选择下载保存目录', initialDir: state.settings.downloadDir || state.settings.root || '' } });
    if (!picked.path) return;
    const select = $('#acqTargetSelect');
    const custom = $('#acqTargetCustom');
    if (select) select.value = '__custom__';
    if (custom) custom.value = picked.path;
    syncAcqTargetUi();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteDownloadTask(id) {
  try {
    const result = await api('/api/downloads/' + encodeURIComponent(id), { method: 'DELETE' });
    state.downloads = result.downloads || state.downloads;
    updateAcqTaskList();
    toast('已移除下载记录', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function openDownloadTask(id) {
  try {
    await api('/api/downloads/' + encodeURIComponent(id) + '/open-folder', { method: 'POST' });
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function downloadTaskAction(id, action, overwrite) {
  try {
    const result = await api('/api/downloads/' + encodeURIComponent(id) + '/' + action, {
      method: 'POST',
      body: action === 'resolve' ? { overwrite: !!overwrite } : undefined
    });
    state.downloads = result.downloads || state.downloads;
    syncDownloadFeedback(state.downloads);
    updateAcqTaskList();
    if (action === 'resolve') toast(overwrite ? '已覆盖并加入库' : '已保留文件', 'success');
    else if (action === 'pause') toast('已暂停下载', 'info');
    else if (action === 'resume') toast('已继续下载', 'info');
    else if (action === 'cancel') toast('已取消下载', 'info');
    else if (action === 'retry') toast('已重新排队', 'info');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function retryExtractWithPassword(id) {
  try {
    const input = document.getElementById('taskPassword-' + id);
    const password = String(input?.value || '').trim();
    const result = await api('/api/downloads/' + encodeURIComponent(id) + '/retry-extract', {
      method: 'POST',
      body: { password }
    });
    state.downloads = result.downloads || state.downloads;
    updateAcqTaskList();
    startAcqPolling();
    toast(password ? '已使用密码重试解压' : '已重试解压', 'info');
  } catch (err) {
    toast(err.message, 'error');
  }
}

const GAME_PAGE_SIZE = 25;
const TASK_PAGE_SIZE = 6;

function renderPager(total, page, size, kind) {
  const totalPages = Math.max(1, Math.ceil(total / size));
  if (totalPages <= 1) return '';
  const current = Math.max(1, Math.min(totalPages, page));
  return `<div class="pager pager-${kind}" data-pager="${kind}">
    <button class="pager-arrow" type="button" data-action="${kind}-prev" ${current <= 1 ? 'disabled' : ''} aria-label="上一页" title="上一页">‹</button>
    <span class="pager-count">
      <button class="pager-display" type="button" data-action="pager-edit" title="点击修改页码">${current}<span class="pager-sep"> / </span><span class="pager-total">${totalPages}</span></button>
      <span class="pager-edit"><input class="pager-input" type="number" inputmode="numeric" min="1" max="${totalPages}" value="${current}" data-pager-go="${kind}" data-pager-total="${totalPages}" aria-label="输入页码，回车跳转" hidden><span class="pager-total">/ ${totalPages}</span></span>
    </span>
    <button class="pager-arrow" type="button" data-action="${kind}-next" ${current >= totalPages ? 'disabled' : ''} aria-label="下一页" title="下一页">›</button>  </div>`;
}

function startPagerEdit(button) {
  const box = button?.closest('.pager-count');
  const input = box?.querySelector('.pager-input');
  if (!box || !input) return;
  box.classList.add('is-editing');
  input.hidden = false;
  requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

function renderView() {
  const view = $('#view');
  if (!view) return;
  stopHeroCarousel();
  stopDetailCarousel();
  if (state.pageGameId) {
    const pageGame = state.games.find(g => g.id === state.pageGameId);
    if (pageGame) {
      view.innerHTML = renderGamePage(pageGame);
      startDetailCarousel(pageGame);
      return;
    }
    state.pageGameId = null;
  }
  if (state.tab === 'acquisition') {
    updatePageCount(state.games.filter(game => game.folderExists && game.entryExists).length);
    view.innerHTML = renderAcquisitionPage();
    syncAcqLocalAction();
    syncAcqTargetUi();
    return;
  }
  if (state.tab === 'favorites') {
    if (!state.collectionId) {
      view.innerHTML = renderCollectionsOverview();
      return;
    }
    const folder = state.collections.find(f => f.id === state.collectionId);
    if (!folder) {
      state.collectionId = null;
      view.innerHTML = renderCollectionsOverview();
      return;
    }
    const games = getFiltered();
    const pageKey = [state.tab, 'collection:' + state.collectionId, state.query, state.sort, state.view].join('|');
    if (state.listPageKey !== pageKey) {
      state.listPage = 1;
      state.listPageKey = pageKey;
    }
    const pages = Math.max(1, Math.ceil(games.length / GAME_PAGE_SIZE));
    state.listPage = Math.max(1, Math.min(pages, state.listPage));
    const pageGames = games.slice((state.listPage - 1) * GAME_PAGE_SIZE, state.listPage * GAME_PAGE_SIZE);
    updatePageCount(games.length);
    view.innerHTML = renderCollectionView(folder, pageGames) + renderPager(games.length, state.listPage, GAME_PAGE_SIZE, 'game-page');
    return;
  }
  const list = getFiltered();
  updatePageCount(list.length);
  const pageKey = [state.tab, state.collectionId || '', state.query, state.sort, state.view].join('|');
  if (state.listPageKey !== pageKey) {
    state.listPage = 1;
    state.listPageKey = pageKey;
  }
  const pages = Math.max(1, Math.ceil(list.length / GAME_PAGE_SIZE));
  state.listPage = Math.max(1, Math.min(pages, state.listPage));
  const pageList = list.slice((state.listPage - 1) * GAME_PAGE_SIZE, state.listPage * GAME_PAGE_SIZE);

  if (!state.games.length) {
    view.innerHTML = renderEmptyLibrary();
    return;
  }
  if (!list.length) {
    view.innerHTML = renderEmptyFilter();
    return;
  }

  const showHero = state.tab === 'all' && !state.query.trim() && state.listPage === 1;
  let html = '';
  if (showHero) {
    const featured = pickFeatured(list);
    if (featured) html += '<div id="heroRoot">' + renderHero(featured) + '</div>';
  }
  html += renderShelf(list);
  html += state.view === 'list'
    ? '<div class="game-list">' + pageList.map((game, index) => renderRow(game, index)).join('') + '</div>'
    : '<div class="game-grid">' + pageList.map((game, index) => renderCard(game, index)).join('') + '</div>';
  html += renderPager(list.length, state.listPage, GAME_PAGE_SIZE, 'game-page');
  view.innerHTML = html;
  syncBatchEnrichButton();
  if (showHero) startHeroCarousel(list);
}

function gamesNeedingEnrichment() {
  return state.games.filter((game) => enrichMissingFields(game).length > 0);
}

function syncBatchEnrichButton() {
  const hasKey = !!(state.settings.deepseek && state.settings.deepseek.hasKey);
  const busy = !!state.busy.batchEnrich;
  const scanLabel = $('#scanBtnLabel');
  if (scanLabel && state.scanJob?.status !== 'running') {
    scanLabel.textContent = busy && state.batchEnrich
      ? `补全 ${state.batchEnrich.done}/${state.batchEnrich.total}`
      : '刷新库';
  }

  const button = $('#batchEnrichBtn');
  if (!button) return;
  const targets = state.games.filter(metadataIncomplete);
  button.disabled = !targets.length || busy || !hasKey;
  const label = $('#batchEnrichLabel');
  if (label) {
    label.textContent = busy && state.batchEnrich
      ? `补全中 ${state.batchEnrich.done}/${state.batchEnrich.total}`
      : '批量补全';
  }
  button.title = !targets.length
    ? '没有缺信息游戏'
    : (!hasKey ? '请先配置 DeepSeek API Key' : '只补全缺少的资料，不覆盖完整内容');
}

function renderGamePage(game) {
  return renderGamePageArchive(game);
}

function renderGamePageEditorial(game) {
  const [c1, c2] = game.accent || ['#7c3aed', '#22d3ee'];
  const portraitArt = game.coverWidth && game.coverHeight && game.coverHeight > game.coverWidth * 1.05;
  const art = game.coverUrl
    ? `<img class="game-page-art" src="${esc(game.coverUrl)}" alt="${esc(game.name)}" draggable="false">`
    : `<div class="cover-proc game-page-art" style="--c1:${esc(c1)};--c2:${esc(c2)}"><span class="proc-ring"></span><span class="proc-letter">${esc(firstChar(game))}</span><span class="proc-spark"></span><span class="proc-spark s2"></span></div>`;
  const tags = renderTags(game.tags, 12) || '<span class="section-hint">还没有标签</span>';
  const entryName = game.entry ? basename(game.entry) : '未设置启动入口';
  const aiSourceLabel = (game.aiSources && game.aiSources[0]) ? String(game.aiSources[0]).split(' · ')[0] : '';
  const descriptionSource = game.aiAt
    ? (aiSourceLabel || '在线资料')
    : (game.source === 'catalog' ? '精选资料' : '自动识别');
  const canLaunch = game.folderExists && game.entryExists && !game.running;
  const launchLabel = game.running ? '运行中' : (!game.entryExists ? '未找到入口' : '启动游戏');
  const description = game.description
    ? esc(game.description)
    : '还没有简介。可以点「AI 补全」，或打开侧边编辑手动填写。';
  const aiSourcesTitle = (game.aiSources || []).join('\n');
  const favIcon = game.favorite ? 'star-fill' : 'star';
  return `
    <article class="game-page" style="--c1:${esc(c1)};--c2:${esc(c2)}">
      <div class="game-page-nav">
        <button class="btn btn-ghost btn-sm" type="button" data-action="page-back">${icon('arrow-left')}返回游戏库</button>
        <div class="game-page-nav-right">
          <button class="btn btn-ghost btn-sm" type="button" data-action="toggle-fav" data-id="${game.id}">${icon(favIcon)}${game.favorite ? '已收藏' : '收藏'}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="edit-drawer" data-id="${game.id}">${icon('edit')}编辑资料</button>
        </div>
      </div>
      <div class="game-page-body">
        <section class="game-page-hero">
          <div class="game-page-ambient" style="background-image:url('${esc(game.coverUrl || '')}')"></div>
          <div class="game-poster-frame ${portraitArt ? 'portrait' : 'landscape'}">${art}</div>
          <div class="game-page-title">
            <div class="eyebrow">ARCHIVE · ${esc(game.folderName)}</div>
            <h1 title="${esc(game.name)}">${esc(game.name)}</h1>
            ${game.originalTitle
              ? `<div class="game-page-original">${esc(game.originalTitle)}${releaseYearMarkup(game.releaseYear)}</div>`
              : (game.releaseYear ? `<div class="game-page-original">${releaseYearMarkup(game.releaseYear)}</div>` : '')}
            <div class="game-page-tags">${tags}</div>
            <div class="game-page-meta">
              <span>${icon('clock')}${esc(formatDate(game.lastPlayedAt))}</span>
              <span>${icon('play')}${game.playCount || 0} 次启动</span>
              <span>${icon('monitor')}${durationShort(game.playSeconds)}</span>
              <span class="game-page-source" title="${esc(aiSourcesTitle)}">${icon('sparkles')}${esc(descriptionSource)}</span>
            </div>
            <div class="game-page-actions">
              <button class="btn btn-primary" type="button" data-action="launch" data-id="${game.id}" ${canLaunch ? '' : 'disabled'}>
                ${icon(game.running ? 'clock' : 'play')}${launchLabel}
              </button>
              <button class="btn btn-soft" type="button" data-action="enrich" data-id="${game.id}" ${!state.settings.deepseek?.hasKey ? 'disabled' : ''} title="${state.settings.deepseek?.hasKey ? '让 AI 补全资料' : '请先在设置中配置 API Key'}">
                ${icon('sparkles')}AI 补全
              </button>
              <button class="btn btn-ghost" type="button" data-action="cover-modal" data-id="${game.id}">${icon('image')}更换封面</button>
              <button class="btn btn-ghost" type="button" data-action="open-folder" data-id="${game.id}">${icon('folder')}打开目录</button>
            </div>
          </div>
        </section>

        <section class="game-page-about">
          <div class="game-section-head">
            <span class="eyebrow">ABOUT</span>
            <h2>简介</h2>
            <span class="game-about-source">${esc(descriptionSource)}</span>
          </div>
          <p class="${game.description ? '' : 'muted'}">${description}</p>
        </section>

        <div class="game-section-head game-details-head">
          <span class="eyebrow">DETAILS</span>
          <h2>游戏资料</h2>
          <span class="game-about-source">${esc(game.folderName)}</span>
        </div>

        <section class="game-facts">
          <div class="game-fact-card">
            <div class="game-fact-title">${icon('play')}启动信息</div>
            <div class="fact-row"><span>入口</span><b title="${esc(game.entry || '')}">${esc(entryName)}</b></div>
            <div class="fact-row"><span>状态</span><b class="${canLaunch ? 'ok' : 'bad'}">${game.running ? '运行中' : (canLaunch ? '已就绪' : '需要处理')}</b></div>
            <div class="fact-row"><span>候选入口</span><b>${(game.candidates || []).length} 个</b></div>
            <div class="fact-actions">
              <button class="btn btn-ghost btn-sm" type="button" data-action="edit-drawer" data-id="${game.id}">${icon('edit')}调整入口</button>
              <button class="btn btn-ghost btn-sm" type="button" data-action="redetect" data-id="${game.id}">${icon('refresh')}重新识别</button>
            </div>
          </div>

          <div class="game-fact-card">
            <div class="game-fact-title">${icon('clock')}游玩记录</div>
            <div class="fact-row"><span>启动次数</span><b>${game.playCount || 0} 次</b></div>
            <div class="fact-row"><span>累计时长</span><b>${durationShort(game.playSeconds)}</b></div>
            <div class="fact-row"><span>最近启动</span><b>${esc(formatDate(game.lastPlayedAt))}</b></div>
          </div>

          <div class="game-fact-card">
            <div class="game-fact-title">${icon('database')}作品档案</div>
            <div class="fact-row"><span>原名</span><b title="${esc(game.originalTitle || '')}">${esc(game.originalTitle || '—')}</b></div>
            <div class="fact-row"><span>文件夹</span><b title="${esc(game.folderName)}">${esc(game.folderName)}</b></div>
            <div class="fact-row"><span>游戏类型</span><b>${esc(gameAgeRatingLabel(game))}</b></div>
            <div class="fact-row"><span>文本量</span><b>${esc(gameTextLengthLabel(game))}</b></div>
            <div class="fact-row"><span>游玩时间</span><b title="正常游玩 ~ 慢玩 / 细致游玩">${esc(gamePlayTimeLabel(game))}</b></div>
          </div>

          <div class="game-fact-card">
            <div class="game-fact-title">${icon('sparkles')}标签与状态</div>
            <div class="game-page-tags game-page-tags-left">${tags}</div>
            <div class="fact-row"><span>收藏</span><b>${game.favorite ? '已收藏' : '未收藏'}</b></div>
            <div class="fact-row"><span>修复</span><b class="game-repair-summary">${esc(repairSummary(game))}</b></div>
          </div>
        </section>

        <section class="game-path-panel">
          <div class="game-fact-title">${icon('folder')}目录与文件</div>
          <div class="path-box">
            <span class="path" title="${esc(game.folderPath)}">${esc(game.folderPath)}</span>
            <button class="icon-btn" type="button" data-action="open-folder" data-id="${game.id}" title="打开目录">${icon('folder')}</button>
            <button class="icon-btn" type="button" data-action="reveal" data-id="${game.id}" title="定位启动文件">${icon('external')}</button>
          </div>
          <div class="game-path-note">${game.folderExists ? '目录正常' : '目录已失效'} · 入口 ${game.entryExists ? '正常' : '需要重新设置'}</div>
        </section>

        <div class="game-page-bottom">
          <button class="btn btn-primary" type="button" data-action="launch" data-id="${game.id}" ${canLaunch ? '' : 'disabled'}>
            ${icon(game.running ? 'clock' : 'play')}${launchLabel}
          </button>
          <button class="btn btn-ghost" type="button" data-action="page-back">${icon('arrow-left')}返回游戏库</button>
        </div>
      </div>
    </article>`;
}

function gamePageCommon(game) {
  const [c1, c2] = game.accent || ['#7c3aed', '#22d3ee'];
  const portrait = game.coverWidth && game.coverHeight && game.coverHeight > game.coverWidth * 1.05;
  const entryName = game.entry ? basename(game.entry) : '未设置启动入口';
  const aiSourceLabel = (game.aiSources && game.aiSources[0]) ? String(game.aiSources[0]).split(' · ')[0] : '';
  const descriptionSource = game.aiAt
    ? (aiSourceLabel || '在线资料')
    : (game.source === 'catalog' ? '精选资料' : '自动识别');
  const canLaunch = game.folderExists && game.entryExists && !game.running;
  const launchLabel = game.running ? '运行中' : (!game.entryExists ? '未找到入口' : '启动游戏');
  const description = game.description || '还没有简介。可以点「AI 补全」，或打开侧边编辑手动填写。';
  const aiSourcesTitle = (game.aiSources || []).join('\n');
  const favIcon = game.favorite ? 'star-fill' : 'star';
  const hasKey = !!(state.settings.deepseek && state.settings.deepseek.hasKey);
  const tags = renderTags(game.tags, 12) || '<span class="section-hint">还没有标签</span>';
  const companies = gameCompanies(game);
  const repair = repairSummary(game);
  const art = game.coverUrl
    ? `<img src="${esc(game.coverUrl)}" alt="${esc(game.name)}" draggable="false">`
    : '';
  const bg = game.coverUrl ? `url('${esc(game.coverUrl)}')` : 'none';
  return { c1, c2, portrait, entryName, descriptionSource, canLaunch, launchLabel, description, aiSourcesTitle, favIcon, hasKey, tags, art, bg, companies, repair };
}

function renderGamePageStore(game) {
  const c = gamePageCommon(game);
  return `
    <article class="gps-store-page" style="--c1:${esc(c.c1)};--c2:${esc(c.c2)}">
      <div class="gps-store-nav">
        <button class="btn btn-ghost btn-sm" type="button" data-action="page-back">${icon('arrow-left')}返回游戏库</button>
        <div class="gps-store-nav-right">
          <button class="btn btn-ghost btn-sm" type="button" data-action="toggle-fav" data-id="${game.id}">${icon(c.favIcon)}${game.favorite ? '已收藏' : '收藏'}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="edit-drawer" data-id="${game.id}">${icon('edit')}编辑资料</button>
        </div>
      </div>
      <header class="gps-store-hero">
        <div class="gps-store-hero-bg" style="background-image:${c.bg}"></div>
        <div class="gps-store-hero-shade"></div>
        <div class="gps-store-hero-inner">
          <div class="gps-store-eyebrow">STORE PAGE · ${esc(game.folderName)}</div>
          <h1 title="${esc(game.name)}">${esc(game.name)}</h1>
          ${game.originalTitle
            ? `<div class="gps-store-original">${esc(game.originalTitle)}${releaseYearMarkup(game.releaseYear)}</div>`
            : (game.releaseYear ? `<div class="gps-store-original">${releaseYearMarkup(game.releaseYear)}</div>` : '')}
          <div class="gps-store-tags">${c.tags}</div>
          <div class="gps-store-meta">
            <span>${icon('clock')}${esc(formatDate(game.lastPlayedAt))}</span>
            <span>${icon('play')}${game.playCount || 0} 次启动</span>
            <span>${icon('monitor')}${durationShort(game.playSeconds)}</span>
            <span>${icon('sparkles')}${esc(c.descriptionSource)}</span>
          </div>
          <div class="gps-store-actions">
            <button class="btn btn-primary" type="button" data-action="launch" data-id="${game.id}" ${c.canLaunch ? '' : 'disabled'}>${icon(game.running ? 'clock' : 'play')}${c.launchLabel}</button>
            <button class="btn btn-soft" type="button" data-action="enrich" data-id="${game.id}" ${!c.hasKey ? 'disabled' : ''}>${icon('sparkles')}AI 补全</button>
            <button class="btn btn-ghost" type="button" data-action="cover-modal" data-id="${game.id}">${icon('image')}更换封面</button>
          </div>
        </div>
      </header>
      <div class="gps-store-layout">
        <main class="gps-store-main">
          <section class="gps-store-section">
            <div class="gps-store-heading"><span>ABOUT</span><h2>关于这款游戏</h2><em>${esc(c.descriptionSource)}</em></div>
            <p>${esc(c.description)}</p>
          </section>
          <section class="gps-store-section">
            <div class="gps-store-heading"><span>LAUNCH</span><h2>启动与游玩</h2></div>
            <div class="gps-store-stats">
              <div><span>启动次数</span><b>${game.playCount || 0}</b><small>次</small></div>
              <div><span>累计时长</span><b>${esc(durationShort(game.playSeconds))}</b><small>目前</small></div>
              <div><span>最近启动</span><b>${esc(formatDate(game.lastPlayedAt))}</b><small>最近</small></div>
            </div>
            <div class="gps-store-entry">
              <span class="gps-store-entry-icon">${icon('play')}</span>
              <div><b>${esc(c.entryName)}</b><span>${game.entryExists ? '入口正常' : '需要重新设置入口'} · ${(game.candidates || []).length} 个候选</span></div>
              <button class="btn btn-ghost btn-sm" type="button" data-action="edit-drawer" data-id="${game.id}">调整</button>
            </div>
          </section>
          <section class="gps-store-section">
            <div class="gps-store-heading"><span>FILES</span><h2>目录与文件</h2></div>
            <div class="path-box">
              <span class="path" title="${esc(game.folderPath)}">${esc(game.folderPath)}</span>
              <button class="icon-btn" type="button" data-action="open-folder" data-id="${game.id}" title="打开目录">${icon('folder')}</button>
              <button class="icon-btn" type="button" data-action="reveal" data-id="${game.id}" title="定位启动文件">${icon('external')}</button>
            </div>
          </section>
        </main>
        <aside class="gps-store-aside">
          <div class="gps-store-buybox">
            <div class="gps-store-thumb">${game.coverUrl ? `<img src="${esc(game.coverUrl)}" alt="" draggable="false">` : `<div class="gps-store-thumb-empty">${icon('image')}</div>`}</div>
            <div class="gps-store-buy-eyebrow">GAME INFO</div>
            <h3>${esc(game.name)}</h3>
            <div class="gps-store-buy-note">${game.folderExists ? (game.entryExists ? '已就绪 · 可以启动' : '已收录 · 需要设置入口') : '目录已失效'}</div>
            <button class="btn btn-primary gps-store-buy-launch" type="button" data-action="launch" data-id="${game.id}" ${c.canLaunch ? '' : 'disabled'}>${icon(game.running ? 'clock' : 'play')}${c.launchLabel}</button>
            <div class="gps-store-rows">
              <div><span>原名</span><b title="${esc(game.originalTitle || '')}">${esc(game.originalTitle || '—')}</b></div>
              <div><span>入口</span><b title="${esc(game.entry || '')}">${esc(c.entryName)}</b></div>
              <div><span>收藏</span><b>${game.favorite ? '已收藏' : '未收藏'}</b></div>
              <div><span>游戏类型</span><b>${esc(gameAgeRatingLabel(game))}</b></div>
              <div><span>文本量</span><b>${esc(gameTextLengthLabel(game))}</b></div>
              <div><span>游玩时间</span><b title="正常游玩 ~ 慢玩 / 细致游玩">${esc(gamePlayTimeLabel(game))}</b></div>
            </div>
            <button class="btn btn-ghost btn-sm gps-store-buy-edit" type="button" data-action="edit-drawer" data-id="${game.id}">${icon('edit')}编辑资料</button>
          </div>
          <div class="gps-store-side-card">
            <h3>标签</h3>
            <div class="gps-store-tags gps-store-tags-left">${c.tags}</div>
          </div>
        </aside>
      </div>
      <div class="gps-store-bottom">
        <button class="btn btn-primary" type="button" data-action="launch" data-id="${game.id}" ${c.canLaunch ? '' : 'disabled'}>${icon(game.running ? 'clock' : 'play')}${c.launchLabel}</button>
        <button class="btn btn-ghost" type="button" data-action="page-back">${icon('arrow-left')}返回游戏库</button>
      </div>
    </article>`;
}

function renderGamePageOfficial(game) {
  const c = gamePageCommon(game);
  const tagline = (game.description || '').split(/[。！？!?]/)[0].slice(0, 80);
  return `
    <article class="gps-official-page" style="--c1:${esc(c.c1)};--c2:${esc(c.c2)}">
      <div class="gps-official-nav">
        <button class="btn btn-ghost btn-sm" type="button" data-action="page-back">${icon('arrow-left')}返回游戏库</button>
        <div class="gps-store-nav-right">
          <button class="btn btn-ghost btn-sm" type="button" data-action="toggle-fav" data-id="${game.id}">${icon(c.favIcon)}${game.favorite ? '已收藏' : '收藏'}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="edit-drawer" data-id="${game.id}">${icon('edit')}编辑资料</button>
        </div>
      </div>
      <header class="gps-official-hero">
        <div class="gps-official-bg" style="background-image:${c.bg}"></div>
        <div class="gps-official-vignette"></div>
        <div class="gps-official-hero-inner">
          <div class="gps-official-eyebrow">OFFICIAL SITE · ${esc(game.folderName)}</div>
          <h1 title="${esc(game.name)}">${esc(game.name)}</h1>
          ${game.originalTitle
            ? `<div class="gps-official-original">${esc(game.originalTitle)}${releaseYearMarkup(game.releaseYear)}</div>`
            : (game.releaseYear ? `<div class="gps-official-original">${releaseYearMarkup(game.releaseYear)}</div>` : '')}
          ${tagline ? `<p class="gps-official-tagline">${esc(tagline)}</p>` : ''}
          <div class="gps-official-tags">${c.tags}</div>
          <div class="gps-official-actions">
            <button class="btn btn-primary" type="button" data-action="launch" data-id="${game.id}" ${c.canLaunch ? '' : 'disabled'}>${icon(game.running ? 'clock' : 'play')}${c.launchLabel}</button>
            <button class="btn btn-ghost" type="button" data-action="enrich" data-id="${game.id}" ${!c.hasKey ? 'disabled' : ''}>${icon('sparkles')}AI 补全</button>
            <button class="btn btn-ghost" type="button" data-action="cover-modal" data-id="${game.id}">${icon('image')}更换封面</button>
          </div>
        </div>
        <div class="gps-official-scroll">SCROLL TO DISCOVER</div>
      </header>
      <section class="gps-official-about">
        <div class="gps-official-section-label"><span>01</span><em>ABOUT THE GAME</em></div>
        <h2>简介</h2>
        <p>${esc(c.description)}</p>
      </section>
      <section class="gps-official-features">
        <div class="gps-official-section-label"><span>02</span><em>AT A GLANCE</em></div>
        <div class="gps-official-feature-grid">
          <div class="gps-official-feature"><span>START</span><h3>启动信息</h3><p>${esc(c.entryName)}</p><small>${game.entryExists ? '入口已就绪' : '需要设置入口'} · ${(game.candidates || []).length} 个候选</small></div>
          <div class="gps-official-feature"><span>PLAY</span><h3>游玩记录</h3><p>${game.playCount || 0} 次启动 · ${esc(durationShort(game.playSeconds))}</p><small>最近：${esc(formatDate(game.lastPlayedAt))}</small></div>
          <div class="gps-official-feature"><span>ARCHIVE</span><h3>作品档案</h3><p>${esc(game.originalTitle || game.name)}</p><small>${esc(game.folderName)} · ${esc(gameAgeRatingLabel(game))}</small></div>
        </div>
      </section>
      <section class="gps-official-details">
        <div class="gps-official-section-label"><span>03</span><em>DETAILS</em></div>
        <div class="gps-official-detail-grid">
          <div class="gps-official-detail"><span>原名</span><b>${esc(game.originalTitle || '—')}</b></div>
          <div class="gps-official-detail"><span>目录</span><b title="${esc(game.folderPath)}">${esc(game.folderPath)}</b></div>
          <div class="gps-official-detail"><span>游戏类型</span><b>${esc(gameAgeRatingLabel(game))}</b></div>
          <div class="gps-official-detail"><span>AI 来源</span><b title="${esc(c.aiSourcesTitle)}">${esc(c.descriptionSource)}</b></div>
          <div class="gps-official-detail"><span>收藏</span><b>${game.favorite ? '已收藏' : '未收藏'}</b></div>
        </div>
        <div class="gps-official-final-actions">
          <button class="btn btn-primary" type="button" data-action="launch" data-id="${game.id}" ${c.canLaunch ? '' : 'disabled'}>${icon(game.running ? 'clock' : 'play')}${c.launchLabel}</button>
          <button class="btn btn-ghost" type="button" data-action="open-folder" data-id="${game.id}">${icon('folder')}打开目录</button>
          <button class="btn btn-ghost" type="button" data-action="edit-drawer" data-id="${game.id}">${icon('edit')}编辑资料</button>
        </div>
      </section>
    </article>`;
}

function renderGamePageArchive(game) {
  const c = gamePageCommon(game);
  return `
    <article class="gps-vault-page" style="--c1:${esc(c.c1)};--c2:${esc(c.c2)}">
      <header class="gps-vault-hero">
        ${game.coverUrl
          ? `<div class="gps-vault-bg" style="background-image:${c.bg}"></div>`
          : `<div class="gps-vault-bg cover-proc" style="--c1:${esc(c.c1)};--c2:${esc(c.c2)}"><span class="proc-ring"></span><span class="proc-letter">${esc(firstChar(game))}</span><span class="proc-spark"></span><span class="proc-spark s2"></span><span class="proc-spark s3"></span></div>`}
        <div class="gps-vault-shade"></div>
        <div class="gps-vault-top">
          <button class="gps-vault-back" type="button" data-action="page-back">${icon('arrow-left')}返回游戏库</button>
          <button class="gps-vault-fav ${game.favorite ? 'on' : ''}" type="button" data-action="toggle-fav" data-id="${game.id}" title="${game.favorite ? '取消收藏' : '加入收藏'}">${icon(c.favIcon)}</button>
        </div>
        <div class="gps-vault-content">
          <div class="gps-vault-title">
            <h1 title="${esc(game.name)}">${esc(game.name)}</h1>
            ${game.originalTitle
              ? `<div class="gps-vault-original">${esc(game.originalTitle)}${releaseYearMarkup(game.releaseYear)}</div>`
              : (game.releaseYear ? `<div class="gps-vault-original">${releaseYearMarkup(game.releaseYear)}</div>` : '')}
            <div class="gps-vault-tags">${c.tags}</div>
          </div>
          <div class="gps-vault-command">
            <button class="btn btn-primary gps-vault-launch" type="button" data-action="launch" data-id="${game.id}" ${c.canLaunch ? '' : 'disabled'}>${icon(game.running ? 'clock' : 'play')}${c.launchLabel}</button>
          </div>
        </div>
      </header>

      <div class="gps-vault-body">
        <main class="gps-vault-main">
          <section class="gps-vault-section gps-vault-section-about">
            <div class="gps-vault-section-head"><h2>简介</h2><span>${esc(c.descriptionSource)}</span></div>
            <p class="gps-vault-about">${esc(c.description)}</p>
          </section>
          <section class="gps-vault-section gps-vault-section-last">
            <div class="gps-vault-section-head"><h2>游玩记录</h2><span>PLAY LOG</span></div>
            <div class="gps-vault-stats">
              <div><b>${game.playCount || 0}</b><span>启动次数</span></div>
              <div><b>${esc(durationShort(game.playSeconds))}</b><span>累计时长</span></div>
              <div><b>${esc(formatDate(game.lastPlayedAt))}</b><span>最近启动</span></div>
            </div>
          </section>
        </main>

        <aside class="gps-vault-side">
          <div class="gps-vault-side-title">游戏资料</div>
          <div class="gps-vault-fields">
            <div><span>原名</span><b title="${esc(game.originalTitle || '')}">${esc(game.originalTitle || '—')}</b></div>
            <div><span>会社</span><b title="${esc(c.companies.join(' / '))}">${esc(c.companies.join(' / ') || '—')}</b></div>
            <div><span>游戏类型</span><b>${esc(gameAgeRatingLabel(game))}</b></div>
            <div><span>AI 来源</span><b title="${esc(c.aiSourcesTitle)}">${esc(c.descriptionSource)}</b></div>
            <div><span>文本量</span><b>${esc(gameTextLengthLabel(game))}</b></div>
            <div><span>游玩时间</span><b title="正常游玩 ~ 慢玩 / 细致游玩">${esc(gamePlayTimeLabel(game))}</b></div>
            <div><span>修复</span><b class="gps-vault-repair ${c.repair === '正常' ? 'ok' : 'warn'}">${esc(c.repair)}</b></div>
          </div>
          <div class="gps-vault-side-actions">
            <button class="btn btn-soft btn-sm" type="button" data-action="edit-drawer" data-id="${game.id}">${icon('edit')}编辑资料</button>
            <button class="btn btn-ghost btn-sm" type="button" data-action="open-cover-editor" data-id="${game.id}">${icon('image')}编辑封面</button>
            <button class="btn btn-ghost btn-sm" type="button" data-action="open-folder" data-id="${game.id}">${icon('folder')}打开文件夹</button>
          </div>
        </aside>
      </div>
    </article>`;
}
function stopHeroCarousel() {
  if (state.heroTimer) {
    clearTimeout(state.heroTimer);
    state.heroTimer = null;
  }
}

function startHeroCarousel(list) {
  stopHeroCarousel();
  const pool = (list || []).filter(game => game.folderExists && game.coverUrl);
  if (pool.length < 2 || !$('#heroRoot')) return;
  const schedule = () => {
    // 约一分钟一次，具体间隔随机，避免固定节拍感
    const delay = 60000 + Math.floor(Math.random() * 25000);
    state.heroTimer = setTimeout(() => {
      if (state.pageGameId || state.tab !== 'all' || state.query.trim() || !$('#heroRoot')) {
        stopHeroCarousel();
        return;
      }
      const root = $('#heroRoot');
      let index = pool.findIndex(game => game.id === state.featuredId);
      if (index < 0) index = 0;
      const next = pool[(index + 1) % pool.length];
      if (next) {
        state.featuredId = next.id;
        root.classList.add('is-switching');
        setTimeout(() => {
          const liveRoot = $('#heroRoot');
          if (!liveRoot) return;
          liveRoot.innerHTML = renderHero(next);
          liveRoot.classList.remove('is-switching');
        }, 300);
      }
      schedule();
    }, delay);
  };
  schedule();
}

function stopDetailCarousel() {
  if (state.detailTimer) {
    clearTimeout(state.detailTimer);
    state.detailTimer = null;
  }
}

function startDetailCarousel(game) {
  stopDetailCarousel();
  if (!game) return;
  const urls = [];
  if (game.coverUrl) urls.push(game.coverUrl);
  for (const option of (game.coverOptions || [])) {
    if (option.url && !urls.includes(option.url)) urls.push(option.url);
  }
  if (urls.length < 2) return;
  let index = 0;
  const apply = () => {
    const bg = $('.gps-vault-bg');
    if (!bg) return;
    bg.style.backgroundImage = 'url("' + String(urls[index]).replace(/"/g, '\\"') + '")';
    bg.style.opacity = '1';
  };
  const schedule = () => {
    state.detailTimer = setTimeout(() => {
      if (state.pageGameId !== game.id) return;
      const bg = $('.gps-vault-bg');
      if (!bg) return;
      index = (index + 1) % urls.length;
      bg.style.opacity = '0';
      setTimeout(apply, 300);
      schedule();
    }, 60000 + Math.floor(Math.random() * 25000));
  };
  schedule();
}

function pickFeatured(list) {
  const current = state.games.find(g => g.id === state.featuredId);
  if (current && list.some(g => g.id === current.id)) return current;
  const playable = list.filter(g => g.folderExists && g.entryExists);
  const pool = playable.length ? playable : list;
  const withArt = pool.filter(g => g.coverUrl && g.folderExists);
  const candidates = withArt.length ? withArt : pool;
  const chosen = candidates.length
    ? candidates[Math.floor(Math.random() * candidates.length)]
    : null;
  if (chosen) state.featuredId = chosen.id;
  return chosen;
}

function renderHero(game) {
  const [c1, c2] = game.accent || ['#7c3aed', '#22d3ee'];
  const hasArt = !!game.coverUrl;
  const portraitArt = hasArt && game.coverWidth && game.coverHeight && game.coverHeight > game.coverWidth * 1.05;
  const index = state.games.findIndex(g => g.id === game.id);
  const serial = pad(index < 0 ? 1 : index + 1, 2);
  const badges = statusBadges(game, true).join('');
  const isRunning = !!game.running;
  const canLaunch = game.folderExists && game.entryExists && !isRunning;
  const launchLabel = isRunning ? '运行中' : (!game.entryExists ? '未找到入口' : '启动游戏');
  const description = game.description
    ? esc(game.description)
    : '<span style="color:var(--faint)">还没有简介。打开详情编辑，或让 DeepSeek 根据文件夹内容补全。</span>';
  const bg = hasArt
    ? `<div class="hero-bg" style="background-image:url('${esc(game.coverUrl)}')"></div>`
    : `<div class="hero-bg cover-proc" style="--c1:${esc(c1)};--c2:${esc(c2)}"><span class="proc-ring"></span><span class="proc-letter">${esc(firstChar(game))}</span><span class="proc-spark"></span><span class="proc-spark s2"></span></div>`;
  const watermark = `<div class="hero-watermark">${esc(firstChar(game))}</div>`;
  const shuffle = state.games.length > 1
    ? `<button class="hero-shuffle" type="button" data-action="hero-shuffle" title="换一部推荐">${icon('refresh')}</button>`
    : '';
  const portraitShuffle = portraitArt && state.games.length > 1
    ? `<button class="hero-shuffle hero-shuffle-floating" type="button" data-action="hero-shuffle" title="换一部推荐">${icon('refresh')}</button>`
    : '';
  const poster = portraitArt
    ? `<div class="hero-poster"><img src="${esc(game.coverUrl)}" alt="" draggable="false"></div>`
    : '';

  return `
    <section class="hero ${hasArt ? '' : 'proc-hero'} ${portraitArt ? 'portrait-hero' : ''}" style="${hasArt ? '' : '--c1:' + esc(c1) + ';--c2:' + esc(c2)}">
      ${bg}
      <div class="hero-overlay"></div>
      ${portraitShuffle}
      ${watermark}
      ${poster}
      <div class="hero-orbit"><i></i></div>
      <div class="hero-content">
        <h2 class="hero-title" title="${esc(game.name)}">${esc(game.name)}</h2>
        ${game.originalTitle ? `<div class="hero-original">${esc(game.originalTitle)}</div>` : ''}
        <p class="hero-desc">${description}</p>
        <div class="hero-tags">${renderTags(game.tags, 4)}</div>
        <div class="hero-meta">
          <span>${icon('folder')}${esc(game.folderName)}</span>
          <span title="文本量">${icon('database')}${esc(gameTextLengthLabel(game))}</span>
          <span title="常规游玩时长">${icon('clock')}${esc(gamePlayTimeNormalLabel(game))}</span>
        </div>
        <div class="hero-actions">
          <button class="btn btn-primary" type="button" data-action="launch" data-id="${game.id}" ${canLaunch ? '' : 'disabled'}>
            ${icon(isRunning ? 'clock' : 'play')}${launchLabel}
          </button>
          <button class="btn btn-ghost" type="button" data-action="open" data-id="${game.id}">
            ${icon('info')}查看详情
          </button>
          ${badges ? `<div class="row-badges" style="margin-left:6px">${badges}</div>` : ''}
        </div>
      </div>
      <div class="hero-side">
        <div class="hero-index">${serial}<small>ARCHIVE</small></div>
        ${shuffle}
      </div>
    </section>`;
}

function renderShelf(list) {
  const total = state.games.length;
  const countLabel = state.tab === 'all' && !state.query.trim()
    ? `<span class="shelf-count">${list.length} 部</span>`
    : `<span class="shelf-count">${list.length} / ${total}</span>`;
  const title = state.query.trim()
    ? '搜索结果'
    : (state.tab === 'all' ? '全部作品' : TABS[state.tab].title);
  const recentFilter = state.tab === 'recent'
    ? `<div class="recent-filter" role="group" aria-label="最近游玩范围">
        ${Object.entries(RECENT_RANGES).map(([key, range]) =>
          `<button type="button" class="recent-filter-btn ${key === currentRecentRange() ? 'active' : ''}" data-action="set-recent-range" data-range="${key}" title="${range.title}">${range.label}</button>`
        ).join('')}
      </div>`
    : '';
  const repairAction = state.tab === 'missing'
    ? `<button class="btn btn-soft btn-sm repair-batch-btn" id="batchEnrichBtn" type="button" data-action="batch-enrich-missing">
        ${icon('sparkles')}<span id="batchEnrichLabel">批量补全</span>
      </button>`
    : '';
  return `
    <div class="shelf-head">
      <div class="shelf-title">
        <h2>${esc(title)}</h2>
        ${countLabel}
        <span class="shelf-line"></span>
      </div>
      <div class="shelf-controls">
        ${recentFilter}
        ${repairAction}
      </div>
    </div>`;
}

function metadataMissingFields(game) {
  const missing = [];
  if (!String(game.description || '').trim()) missing.push('简介');
  if (!Array.isArray(game.tags) || !game.tags.some(tag => String(tag || '').trim())) missing.push('标签');
  if (!game.releaseYear) missing.push('发行年');
  return missing;
}

function enrichMissingFields(game) {
  const missing = metadataMissingFields(game);
  if (!gameCompanies(game).length) missing.push('会社');
  if (gameAgeRatingLabel(game) === '—') missing.push('游戏类型');
  if (!game.textLength && isTextFocusedGame(game)) missing.push('文本量');
  if (!game.playTimeNormal || !game.playTimeSlow) missing.push('游玩时间');
  return missing;
}

function isTextFocusedGame(game) {
  const text = [
    ...(Array.isArray(game.tags) ? game.tags : []),
    game.description || '',
    game.name || '',
  ].join(' ');
  return /视觉小说|文字冒险|galgame|adv|剧情|恋爱|悬疑|推理|日常|校园|泣系|萌系|拔作|ノベル|ビジュアルノベル/i.test(text);
}

function gameAgeRatingLabel(game) {
  return AGE_RATINGS.includes(game.ageRating) ? game.ageRating : '—';
}

function gameCompanies(game) {
  if (Array.isArray(game.companies)) {
    return game.companies.map(company => String(company || '').trim()).filter(Boolean);
  }
  if (typeof game.company === 'string' && game.company.trim()) return [game.company.trim()];
  return [];
}

function formatReferenceNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return '';
  return Number.isInteger(number) ? String(number) : String(Math.round(number * 10) / 10);
}

function gameTextLengthLabel(game) {
  const text = formatReferenceNumber(game.textLength);
  return text ? `${text} 万字` : '—';
}

function gamePlayTimeLabel(game) {
  const normal = formatReferenceNumber(game.playTimeNormal);
  const slow = formatReferenceNumber(game.playTimeSlow);
  if (normal && slow) {
    return normal === slow ? `${normal} 小时` : `${normal}~${slow} 小时`;
  }
  return (normal || slow) ? `${normal || slow} 小时` : '—';
}

function gamePlayTimeNormalLabel(game) {
  const normal = formatReferenceNumber(game.playTimeNormal);
  return normal ? `${normal} 小时` : '—';
}

function gameReferenceSummary(game) {
  const parts = [];
  const words = formatReferenceNumber(game.textLength);
  const normal = formatReferenceNumber(game.playTimeNormal);
  if (words) parts.push(`${words} 万字`);
  if (normal) parts.push(`${normal} 小时`);
  return parts.join(' | ');
}

function repairIssues(game) {
  const issues = [];
  if (!game.folderExists) issues.push({ level: '无目录', rank: 3, details: [] });
  if (!game.entryExists) issues.push({ level: '无启动', rank: 2, details: [] });
  const missing = metadataMissingFields(game);
  if (missing.length) issues.push({ level: '缺信息', rank: 1, details: missing });
  return issues;
}

function repairSummary(game) {
  const issues = repairIssues(game);
  if (!issues.length) return '正常';
  return issues
    .map(issue => issue.level + (issue.details.length ? '：' + issue.details.join(' / ') : ''))
    .join(' / ');
}

function repairRank(game) {
  return repairIssues(game).reduce((rank, issue) => Math.max(rank, issue.rank), 0);
}

function metadataIncomplete(game) {
  return metadataMissingFields(game).length > 0;
}

function needsRepair(game) {
  return !game.folderExists || !game.entryExists || metadataIncomplete(game);
}

function statusBadges(game, includeAi = false) {
  const out = [];
  if (game.running) out.push('<span class="badge badge-running"><i class="dot"></i>运行中</span>');
  if (!game.folderExists) out.push('<span class="badge badge-err"><i class="dot"></i>无目录</span>');
  else if (!game.entryExists) out.push('<span class="badge badge-warn"><i class="dot"></i>无启动</span>');
  else if (metadataIncomplete(game)) out.push('<span class="badge badge-warn"><i class="dot"></i>缺信息</span>');
  return out;
}

function releaseYearMarkup(year) {
  return year ? `<span class="release-year"><b>${esc(String(year))}</b></span>` : '';
}

function renderTags(tags, max = 3) {
  const list = (tags || []).filter(Boolean);
  if (!list.length) return '';
  let html = list.slice(0, max).map(t => `<span class="tag" title="${esc(t)}">${esc(t)}</span>`).join('');
  if (list.length > max) html += `<span class="tag more" title="${esc(list.slice(max).join(' / '))}">+${list.length - max}</span>`;
  return html;
}

function coverMarkup(game, index, extraClass = '') {
  if (game.coverUrl) {
    const portrait = game.coverWidth && game.coverHeight && game.coverHeight > game.coverWidth * 1.05;
    return `<img class="cover-img ${portrait ? 'portrait' : ''} ${extraClass}" src="${esc(game.coverUrl)}" alt="" loading="lazy" draggable="false">`;
  }
  const [c1, c2] = game.accent || ['#7c3aed', '#22d3ee'];
  return `
    <div class="cover-proc ${extraClass}" style="--c1:${esc(c1)};--c2:${esc(c2)}">
      <span class="proc-ring"></span>
      <span class="proc-letter">${esc(firstChar(game))}</span>
      <span class="proc-spark"></span><span class="proc-spark s2"></span><span class="proc-spark s3"></span>
      <span class="proc-serial">NO. ${pad(index + 1, 3)}</span>
    </div>`;
}

function renderCard(game, index) {
  const [c1, c2] = game.accent || ['#7c3aed', '#22d3ee'];
  const badges = statusBadges(game).slice(0, 2).join('');
  const tags = renderTags(game.tags, 2);
  const last = game.running
    ? '<i class="run-dot"></i>运行中'
    : icon('clock') + esc(game.lastPlayedAt ? formatDate(game.lastPlayedAt) : '尚未游玩');
  const reference = gameReferenceSummary(game);
  const right = reference;
  return `
    <article class="game-card" tabindex="0" data-action="open" data-id="${game.id}"
      style="--glow:${esc(c1)};--delay:${Math.min(index * 28, 380)}ms">
      <div class="card-cover" style="background:radial-gradient(90% 80% at 18% 0%, ${esc(c1)}66, transparent 60%), radial-gradient(90% 90% at 100% 100%, ${esc(c2)}33, transparent 60%), #0a0c14">
        ${coverMarkup(game, index)}
        <div class="cover-shade"></div>
        <div class="cover-sheen"></div>
        <div class="card-top">
          <div class="card-badges">${badges}</div>
          <button class="fav-btn ${game.favorite ? 'on' : ''}" type="button" data-action="toggle-fav" data-id="${game.id}"
            aria-label="${game.favorite ? '取消收藏' : '收藏'}" title="${game.favorite ? '取消收藏' : '收藏'}">
            ${icon(game.favorite ? 'star-fill' : 'star')}
          </button>
        </div>
      </div>
      <div class="card-body">
        <h3 class="card-title" title="${esc(game.name)}">${esc(game.name)}</h3>
        <div class="card-orig" title="${esc(game.originalTitle || game.folderName)}">${esc(game.originalTitle || game.folderName)}</div>
        <div class="card-tags">${tags || '<span class="tag more">未添加标签</span>'}</div>
        <div class="card-foot">
          <span class="time">${last}</span>
          <span class="card-reference" title="${esc(reference)}">${esc(right)}</span>
        </div>
      </div>
    </article>`;
}

function renderRow(game, index) {
  const [c1, c2] = game.accent || ['#7c3aed', '#22d3ee'];
  const badges = statusBadges(game).slice(0, 2).join('');
  const reference = gameReferenceSummary(game);
  return `
    <article class="game-row" tabindex="0" data-action="open" data-id="${game.id}"
      style="--glow:${esc(c1)};--delay:${Math.min(index * 22, 300)}ms">
      <div class="row-cover" style="background:radial-gradient(90% 80% at 18% 0%, ${esc(c1)}66, transparent 60%), #0a0c14">
        ${coverMarkup(game, index)}
        <div class="cover-shade"></div>
      </div>
      <div class="row-main">
        <div class="row-title">${esc(game.name)}</div>
        <div class="row-desc">${esc(game.description || '还没有简介 · ' + game.folderName)}</div>
        <div class="row-tags">${renderTags(game.tags, 3)}${reference ? `<span class="row-reference" title="${esc(reference)}">${esc(reference)}</span>` : ''}</div>
      </div>
      <div class="row-side">
        <div class="row-badges">${badges}</div>
        <div class="row-time">${icon('clock')}${esc(game.lastPlayedAt ? formatDate(game.lastPlayedAt) : '尚未游玩')}</div>
        <button class="row-play" type="button" data-action="launch" data-id="${game.id}">
          ${icon('play')}${game.running ? '运行中' : '启动'}
        </button>
      </div>
    </article>`;
}

function renderEmptyLibrary() {
  const root = state.settings.root || '未设置';
  const rootMissing = !state.settings.rootExists;
  return `
    <section class="empty-panel">
      <div class="empty-art">${icon('gamepad')}</div>
      <h2 class="empty-title">还没有收录任何游戏</h2>
      <p class="empty-sub">
        把 galgame 文件夹放进库目录（每个一级子文件夹视为一部游戏），<br>
        然后点「刷新库」，星见会自动识别入口、生成条目，并让 DeepSeek 补全名称与简介。
      </p>
      <div class="empty-actions">
        <button class="btn btn-primary" type="button" data-action="scan">${icon('refresh')}扫描库目录</button>
        <button class="btn btn-ghost" type="button" data-action="open-add">${icon('plus')}手动添加</button>
        <button class="btn btn-ghost" type="button" data-action="open-settings">${icon('settings')}设置</button>
      </div>
      <div class="empty-root ${rootMissing ? 'bad' : ''}">
        ${rootMissing ? '目录不可用：' : '当前库目录：'}${esc(root)}
      </div>
    </section>`;
}

function renderEmptyFilter() {
  const query = state.query.trim();
  return `
    <section class="empty-panel small">
      <div class="empty-art" style="width:74px;height:74px">${icon('search')}</div>
      <h2 class="empty-title" style="font-size:20px">${query ? '没有找到匹配的游戏' : '这里还空着'}</h2>
      <p class="empty-sub">${query ? '试试更换关键词，或者回到全部游戏。' : '切换分类，或者先去收藏几部作品。'}</p>
      <div class="empty-actions">
        ${query ? '<button class="btn btn-ghost" type="button" data-action="clear-search">清除搜索</button>' : ''}
        <button class="btn btn-ghost" type="button" data-action="scan">${icon('refresh')}刷新库</button>
      </div>
    </section>`;
}

// ---------------------------------------------------------------------------
// 渲染：详情
// ---------------------------------------------------------------------------

function makeDraft(game) {
  return {
    name: game.name || '',
    originalTitle: game.originalTitle || '',
    releaseYear: game.releaseYear ? String(game.releaseYear) : '',
    ageRating: game.ageRating || '',
    textLength: game.textLength != null ? String(game.textLength) : '',
    playTimeNormal: game.playTimeNormal != null ? String(game.playTimeNormal) : '',
    playTimeSlow: game.playTimeSlow != null ? String(game.playTimeSlow) : '',
    companiesText: gameCompanies(game).join(' / '),
    description: game.description || '',
    tagsText: (game.tags || []).join(' / '),
    entry: game.entry || '',
    args: game.args || '',
    runAsAdmin: !!game.runAsAdmin
  };
}

function openDrawer(id) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  closeMenu();
  state.coverDrawerId = null;
  state.drawerId = id;
  state.draft = makeDraft(game);
  state.dirty = false;
  renderDrawer();
}

function openGame(id) {
  openGamePage(id);
}

function openCoverEditor(id) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  if (state.drawerId) closeDrawerForce();
  state.coverDrawerId = id;
  state.drawerId = null;
  state.draft = null;
  state.dirty = false;
  renderDrawer();
}

function applyGameUpdate(result) {
  const index = state.games.findIndex(g => g.id === result.game.id);
  if (index >= 0) state.games[index] = result.game;
  renderChrome();
  renderView();
  if (state.drawerId || state.coverDrawerId) renderDrawer();
}

async function searchCoverCandidates(id) {
  const game = state.games.find(g => g.id === id);
  if (!game || state.busy.coverSearch) return;
  state.busy.coverSearch = true;
  renderDrawer();
  toast('正在联网找候选封面…', 'info', 6000);
  try {
    const result = await api('/api/games/' + id + '/cover/list/search', { method: 'POST' });
    state.busy.coverSearch = false;
    applyGameUpdate(result);
    toast(result.message || ('已添加 ' + (result.added || 0) + ' 张候选封面'), result.added ? 'success' : 'info');
  } catch (err) {
    state.busy.coverSearch = false;
    renderDrawer();
    toast(err.message, 'error');
  }
}

async function uploadCoverToLibrary(id) {
  const game = state.games.find(g => g.id === id);
  if (!game || state.busy.coverUpload) return;
  state.busy.coverUpload = true;
  renderDrawer();
  try {
    const picked = await api('/api/dialog/image', { method: 'POST', body: { title: '选择封面图片', initialDir: game.folderPath } });
    if (!picked.path) {
      state.busy.coverUpload = false;
      renderDrawer();
      return;
    }
    const result = await api('/api/games/' + id + '/cover', { method: 'POST', body: { path: picked.path } });
    state.busy.coverUpload = false;
    applyGameUpdate(result);
    toast('已上传并设为当前封面', 'success');
  } catch (err) {
    state.busy.coverUpload = false;
    renderDrawer();
    toast(err.message, 'error');
  }
}

async function activateCoverOption(id, optionId) {
  try {
    const result = await api('/api/games/' + id + '/cover/list/' + encodeURIComponent(optionId) + '/activate', { method: 'POST' });
    applyGameUpdate(result);
    toast('已设为当前封面', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteCoverOption(id, optionId) {
  const game = state.games.find(g => g.id === id);
  const option = game && (game.coverOptions || []).find(o => o.id === optionId);
  if (!option) return;
  if (option.active) {
    const ok = await confirmDialog({
      title: '删除当前封面？',
      text: '删除后会切换到封面库里的另一张；如果删空了，就恢复程序生成的封面。',
      confirmText: '删除并切换',
      danger: true
    });
    if (!ok) return;
  }
  try {
    const result = await api('/api/games/' + id + '/cover/list/' + encodeURIComponent(optionId), { method: 'DELETE' });
    applyGameUpdate(result);
    toast('封面已删除', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

let libraryReturnState = null;

function captureLibraryViewState() {
  const main = document.querySelector('.main');
  return {
    tab: state.tab,
    collectionId: state.collectionId,
    query: state.query,
    sort: state.sort,
    sortDirection: sortDirectionForPage(),
    view: state.view,
    hash: location.hash || '#/',
    scrollTop: main ? main.scrollTop : 0,
  };
}

function restoreLibraryViewState(snapshot) {
  if (!snapshot) return;
  if (TABS[snapshot.tab]) state.tab = snapshot.tab;
  state.collectionId = snapshot.collectionId || null;
  state.query = snapshot.query || '';
  const snapshotSort = normalizeSortKey(snapshot.sort);
  if (snapshotSort) {
    const key = sortPageKey(snapshot.tab || state.tab);
    state.sorts[key] = snapshotSort;
    state.sort = snapshotSort;
    state.sortDirections = state.sortDirections || {};
    state.sortDirections[key] = snapshot.sortDirection === 'asc' || snapshot.sortDirection === 'desc'
      ? snapshot.sortDirection
      : directionFromSortValue(snapshot.sort, snapshotSort);
  }
  if (snapshot.view === 'grid' || snapshot.view === 'list') state.view = snapshot.view;
}

function restoreLibraryScroll(top) {
  if (typeof top !== 'number') return;
  requestAnimationFrame(() => {
    const main = document.querySelector('.main');
    if (!main) return;
    main.scrollTop = top;
    requestAnimationFrame(() => {
      if (main.scrollTop !== top) main.scrollTop = top;
    });
  });
}

function openGamePage(id) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  closeMenu();
  if (state.drawerId) closeDrawerForce();
  if (!state.pageGameId) libraryReturnState = captureLibraryViewState();
  state.pageGameId = id;
  if (location.hash !== '#game/' + id) {
    history.pushState({ game: id }, '', '#game/' + id);
  }
  renderChrome();
  renderView();
  const main = document.querySelector('.main');
  if (main) main.scrollTo(0, 0);
}

function closeGamePage() {
  const snapshot = libraryReturnState;
  libraryReturnState = null;
  state.pageGameId = null;
  if (snapshot) restoreLibraryViewState(snapshot);
  if (location.hash.startsWith('#game/')) {
    history.replaceState({}, '', snapshot?.hash || '#/');
  }
  renderChrome();
  renderView();
  restoreLibraryScroll(snapshot?.scrollTop);
}

function currentDrawerGame() {
  return state.games.find(g => g.id === state.drawerId) || null;
}

function renderDrawer() {
  if (state.coverDrawerId) return renderCoverDrawer();
  return renderDataDrawer();
}

function renderDataDrawer() {
  const root = $('#drawerRoot');
  if (!root) return;
  const game = state.drawerId ? currentDrawerGame() : null;
  if (!game) {
    root.innerHTML = '';
    state.drawerVisible = false;
    document.body.classList.remove('drawer-open');
    return;
  }
  if (!state.draft) state.draft = makeDraft(game);
  const draft = state.draft;
  const [c1, c2] = game.accent || ['#7c3aed', '#22d3ee'];
  const wasOpen = state.drawerVisible;
  const portraitCover = game.coverWidth && game.coverHeight && game.coverHeight > game.coverWidth * 1.05;
  const cover = game.coverUrl
    ? `<img class="cover-img ${portraitCover ? 'portrait' : ''}" src="${esc(game.coverUrl)}" alt="">`
    : `<div class="cover-proc" style="--c1:${esc(c1)};--c2:${esc(c2)}"><span class="proc-ring"></span><span class="proc-letter">${esc(firstChar(game))}</span><span class="proc-spark"></span><span class="proc-spark s2"></span></div>`;
  const badges = statusBadges(game, true).join('');
  const entryCandidates = buildEntryCandidates(game, draft);
  const topScore = entryCandidates.length ? Math.max(...entryCandidates.map(c => c.score || 0)) : 0;
  const selectedEntryExists = draft.entry === game.entry ? game.entryExists : !!draft.entry;
  const tagsPreview = parseTags(draft.tagsText).map(t => `<span class="tag">${esc(t)}</span>`).join('');
  const aiBusy = state.busy.enrich;
  const saveBusy = state.busy.save;
  const hasKey = !!(state.settings.deepseek && state.settings.deepseek.hasKey);
  const missingFields = enrichMissingFields(game);
  const canLaunch = !!draft.entry && selectedEntryExists && game.folderExists && !game.running;

  const entryRows = entryCandidates.length
    ? entryCandidates.map(cand => {
        const selected = cand.path === draft.entry;
        const isBest = (cand.score || 0) >= topScore && topScore > 0;
        const missing = cand.exists === false;
        return `
          <div class="entry-row ${selected ? 'selected' : ''}" data-action="pick-entry" data-entry="${esc(cand.path)}" title="${esc(cand.path)}">
            <span class="entry-radio"></span>
            <div class="entry-main">
              <span class="entry-name">${esc(cand.name || basename(cand.path))}</span>
              <span class="entry-path">${esc(cand.path)}</span>
            </div>
            <div class="entry-badges">
              ${isBest && !selected ? '<span class="mini best">推荐</span>' : ''}
              ${selected ? '<span class="mini best">当前</span>' : ''}
              ${missing ? '<span class="mini warn">缺失</span>' : ''}
              ${(cand.reasons || []).some(r => /汉化|中文/.test(r)) ? '<span class="mini cn">汉化</span>' : ''}
              ${(cand.reasons || []).some(r => /README/.test(r)) ? '<span class="mini">README</span>' : ''}
              ${(cand.reasons || []).some(r => /64 位/.test(r)) ? '<span class="mini">64-bit</span>' : ''}
            </div>
          </div>`;
      }).join('')
    : `<div class="entry-empty">${game.folderExists ? '没有找到可执行入口。可以点击下方「浏览选择」，手动指定游戏 exe。' : '游戏目录不存在，请检查路径。'}</div>`;

  const stats = `
    <div class="stats-grid">
      <div class="stat"><div class="stat-value">${game.playCount || 0}</div><div class="stat-label">启动次数</div></div>
      <div class="stat"><div class="stat-value">${esc(durationShort(game.playSeconds))}</div><div class="stat-label">累计游玩</div></div>
      <div class="stat"><div class="stat-value" style="font-size:12px">${esc(game.lastPlayedAt ? formatDate(game.lastPlayedAt) : '—')}</div><div class="stat-label">最近启动</div></div>
    </div>`;

  const advanced = `
    <details class="advanced" ${draft.args || draft.runAsAdmin ? 'open' : ''}>
      <summary>${icon('chevron-down')}高级启动选项</summary>
      <div class="advanced-body">
        <div class="field">
          <label>启动参数</label>
          <input class="input mono" data-field="args" value="${esc(draft.args)}" placeholder="可选，例如 -window">
        </div>
        <div class="switch-line">
          <span>以管理员身份运行</span>
          <button type="button" class="switch ${draft.runAsAdmin ? 'on' : ''}" data-action="toggle-admin" aria-label="以管理员身份运行"></button>
        </div>
      </div>
    </details>`;

  root.innerHTML = `
    <div class="drawer-layer ${wasOpen ? 'open' : ''}">
      <div class="drawer-backdrop" data-action="close-drawer"></div>
      <aside class="drawer" role="dialog" aria-modal="true" aria-label="游戏详情">
        <div class="drawer-cover">
          ${cover}
          <div class="drawer-cover-shade"></div>
          <button class="drawer-close" type="button" data-action="close-drawer" aria-label="关闭">${icon('x')}</button>
          <div class="drawer-cover-badges">${badges}</div>
        </div>
        <div class="drawer-body">
          <div class="drawer-eyebrow">ARCHIVE <b>#${serialOf(game)}</b> · ${esc(game.folderName)}</div>
          <input class="drawer-title-input" data-field="name" value="${esc(draft.name)}" maxlength="120" placeholder="游戏名称">
          <input class="drawer-sub-input" data-field="originalTitle" value="${esc(draft.originalTitle)}" maxlength="160" placeholder="原名 / 副标题">
          <div class="drawer-meta-grid">
            <div class="field">
              <label>发行年份<span class="required-star" title="必填">*</span></label>
              <input class="input" type="number" data-field="releaseYear" value="${esc(draft.releaseYear)}" min="1900" max="2100" placeholder="例如 2019">
            </div>
            <div class="field">
              <label>会社</label>
              <input class="input" data-field="companiesText" value="${esc(draft.companiesText)}" maxlength="500" placeholder="多个会社用 / 或、分隔">
            </div>
            <div class="field field-full">
              <label>游戏类型</label>
              <div class="age-rating-options" role="group" aria-label="游戏类型">
                <button class="age-rating-option ${draft.ageRating ? '' : 'active'}" type="button" data-action="set-age-rating" data-value="" aria-pressed="${draft.ageRating ? 'false' : 'true'}">未标注</button>
                ${AGE_RATINGS.map((rating) => `<button class="age-rating-option ${draft.ageRating === rating ? 'active' : ''}" type="button" data-action="set-age-rating" data-value="${rating}" aria-pressed="${draft.ageRating === rating}">${rating}</button>`).join('')}
              </div>
            </div>
          </div>

          <div class="section">
            <div class="section-head drawer-intro-head">
              <div class="section-title">${icon('edit')}简介<span class="required-star" title="必填">*</span></div>
              <div class="drawer-ai-actions">
                ${missingFields.length ? `<button class="btn btn-ghost btn-sm drawer-ai-inline" type="button" data-action="enrich-missing" data-id="${game.id}" ${aiBusy || !hasKey ? 'disabled' : ''} title="只补全缺少的资料，不覆盖已有内容">${icon('plus')}AI 补缺</button>` : ''}
                <button class="btn btn-soft btn-sm drawer-ai-inline" type="button" data-action="enrich" data-id="${game.id}" ${aiBusy || !hasKey ? 'disabled' : ''} title="AI 补全会覆盖名称 / 原名 / 发行年份 / 游戏类型 / 会社 / 简介 / 标签 / 文本量 / 游玩时间">${icon(aiBusy ? 'refresh' : 'sparkles', aiBusy ? 'spin' : '')}${aiBusy ? '补全中…' : 'AI 补全资料'}</button>
              </div>
            </div>
            <div class="field">
              <textarea class="textarea" data-field="description" maxlength="2000" placeholder="写一句简介，或让 DeepSeek 根据文件夹内容补全…">${esc(draft.description)}</textarea>
            </div>
          </div>

          <div class="section">
            <div class="section-head">
              <div class="section-title">${icon('clock')}作品参考</div>
              <span class="section-hint">可留空，用于挑选游戏</span>
            </div>
            <div class="drawer-meta-grid">
              <div class="field">
                <label>文本量（万字）</label>
                <input class="input" type="number" min="0" step="0.1" data-field="textLength" value="${esc(draft.textLength)}" placeholder="仅文本向作品填写">
              </div>
              <div class="field">
                <label>正常游玩（小时）</label>
                <input class="input" type="number" min="0" step="0.1" data-field="playTimeNormal" value="${esc(draft.playTimeNormal)}" placeholder="按正常节奏通关">
              </div>
              <div class="field">
                <label>慢玩 / 细致游玩（小时）</label>
                <input class="input" type="number" min="0" step="0.1" data-field="playTimeSlow" value="${esc(draft.playTimeSlow)}" placeholder="含支线 / 收集">
              </div>
            </div>
            <div class="entry-note">文本量按字数统计（万字），只给以文本为主的作品填写；游玩时间取正常游玩到慢玩 / 细致游玩一遍的参考区间。</div>
          </div>

          <div class="section">
            <div class="section-head">
              <div class="section-title">${icon('filter')}标签<span class="required-star" title="必填">*</span></div>
              <span class="section-hint">用 / 或、分隔</span>
            </div>
            <input class="input" data-field="tagsText" value="${esc(draft.tagsText)}" placeholder="例如：校园 / 恋爱喜剧 / 汉化">
          </div>

          <div class="section">
            <div class="section-head">
              <div class="section-title">${icon('play')}启动入口</div>
              <span class="section-hint ${selectedEntryExists ? 'ok' : 'bad'}">${selectedEntryExists ? '已就绪' : '需要指定'}</span>
            </div>
            <div class="entry-list">${entryRows}</div>
            <div class="entry-note">优先选择带「汉化 / 中文」含义的入口；已为你按 README、版本信息与文件名打分。</div>
            <div style="display:flex;gap:8px;margin-top:10px">
              <button class="btn btn-ghost btn-sm" type="button" data-action="browse-entry">${icon('folder')}浏览选择…</button>
              <button class="btn btn-ghost btn-sm" type="button" data-action="redetect" data-id="${game.id}">${icon('refresh')}重新识别</button>
            </div>
          </div>

          <div class="section">${advanced}</div>

          <div class="section">
            <div class="path-box">
              <span class="path" title="${esc(game.folderPath)}">${esc(game.folderPath)}</span>
              <button class="icon-btn" type="button" data-action="open-folder" data-id="${game.id}" title="打开目录">${icon('folder')}</button>
              <button class="icon-btn" type="button" data-action="reveal" data-id="${game.id}" title="定位启动文件">${icon('external')}</button>
            </div>
          </div>

          <button class="danger-link" type="button" data-action="delete-game" data-id="${game.id}">
            ${icon('trash')}从库中移除（不会删除游戏文件）
          </button>
        </div>
        <div class="drawer-footer">
          <span class="grow"></span>
          <span class="footer-note ${state.dirty ? 'dirty' : ''}" id="drawerDirty">${state.dirty ? '有未保存的修改' : '已同步'}</span>
          <button class="btn btn-ghost btn-sm" type="button" data-action="close-drawer">关闭</button>
          <button class="btn btn-primary btn-sm" type="button" id="saveDrawerBtn" data-action="save-drawer" ${state.dirty && !saveBusy ? '' : 'disabled'}>
            ${icon(saveBusy ? 'refresh' : 'check', saveBusy ? 'spin' : '')}${saveBusy ? '保存中…' : '保存'}
          </button>
        </div>
      </aside>
    </div>`;

  document.body.classList.add('drawer-open');
  if (!wasOpen) {
    state.drawerVisible = true;
    requestAnimationFrame(() => {
      const layer = $('#drawerRoot .drawer-layer');
      if (layer) layer.classList.add('open');
    });
  }
}

function renderCoverDrawer() {
  const root = $('#drawerRoot');
  if (!root) return;
  const game = state.games.find(g => g.id === state.coverDrawerId);
  if (!game) {
    root.innerHTML = '';
    state.coverDrawerId = null;
    document.body.classList.remove('drawer-open');
    return;
  }
  const [c1, c2] = game.accent || ['#7c3aed', '#22d3ee'];
  const options = game.coverOptions || [];
  const full = options.length >= 10;
  const searchBusy = state.busy.coverSearch;
  const uploadBusy = state.busy.coverUpload;
  const tavilyReady = !!(state.settings.tavily && state.settings.tavily.hasKey);
  const currentCover = game.coverUrl
    ? `<img class="cover-img" src="${esc(game.coverUrl)}" alt="">`
    : `<div class="cover-proc" style="--c1:${esc(c1)};--c2:${esc(c2)}"><span class="proc-ring"></span><span class="proc-letter">${esc(firstChar(game))}</span><span class="proc-spark"></span><span class="proc-spark s2"></span></div>`;
  const tiles = options.length
    ? options.map(option => `
        <div class="cover-option ${option.active ? 'active' : ''}">
          <div class="cover-option-img"><img src="${esc(option.url)}" alt="" loading="lazy">${option.active ? '<span class="cover-option-active">当前</span>' : ''}</div>
          <div class="cover-option-meta">
            <span>${esc(option.credit || option.source || '在线封面')}</span>
            <span>${option.width || '?'}×${option.height || '?'}</span>
          </div>
          <div class="cover-option-actions">
            ${option.active ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-action="cover-activate" data-id="${game.id}" data-opt="${option.id}">设为封面</button>`}
            <button class="icon-btn cover-option-delete" type="button" data-action="cover-delete" data-id="${game.id}" data-opt="${option.id}" title="删除这张封面">${icon('trash')}</button>
          </div>
        </div>`).join('')
    : '<div class="cover-empty">封面库还是空的，先上传或联网搜索。</div>';
  root.innerHTML = `
    <div class="drawer-layer open">
      <div class="drawer-backdrop" data-action="close-cover-drawer"></div>
      <aside class="drawer cover-editor" role="dialog" aria-modal="true" aria-label="编辑封面">
        <div class="drawer-cover">
          ${currentCover}
          <div class="drawer-cover-shade"></div>
          <button class="drawer-close" type="button" data-action="close-cover-drawer" aria-label="关闭">${icon('x')}</button>
          <div class="drawer-cover-badges"><span class="badge">${icon('image')}当前封面</span></div>
        </div>
        <div class="drawer-body">
          <div class="drawer-eyebrow">COVER STUDIO · ${esc(game.folderName)}</div>
          <div class="cover-editor-head">
            <h2>编辑封面</h2>
            <span>${options.length} / 10</span>
          </div>
          <div class="cover-editor-actions">
            <button class="btn btn-primary btn-sm" type="button" data-action="cover-search" data-id="${game.id}" ${searchBusy || full || !tavilyReady ? 'disabled' : ''}>${icon(searchBusy ? 'refresh' : 'sparkles', searchBusy ? 'spin' : '')}${searchBusy ? '搜索中…' : (tavilyReady ? 'AI 网络搜索，最多 8 张' : '需先配置 AI 搜索 Key')}</button>
            <button class="btn btn-ghost btn-sm" type="button" data-action="cover-upload" data-id="${game.id}" ${uploadBusy || full ? 'disabled' : ''}>${icon(uploadBusy ? 'refresh' : 'upload', uploadBusy ? 'spin' : '')}${uploadBusy ? '上传中…' : '上传本地图片'}</button>
          </div>
          <div class="cover-editor-note">${tavilyReady ? 'AI 网络搜索：每次追加新的联网候选，不删除已有候选；本地上传和当前封面会保留。' : '联网搜索使用 AI 网络搜索。请先在 设置 → 封面搜索 填写 AI 搜索 Key；本地上传和封面库管理仍可用。'}和当前封面重复的图会跳过。封面库最多 10 个，可随意删除。</div>
          <div class="cover-gallery">${tiles}</div>
        </div>
      </aside>
    </div>`;
  document.body.classList.add('drawer-open');
}

function buildEntryCandidates(game, draft) {
  const list = (game.candidates || []).slice();
  if (draft.entry && !list.some(c => c.path === draft.entry)) {
    list.unshift({
      path: draft.entry,
      name: basename(draft.entry),
      size: 0,
      score: 1,
      reasons: ['手动指定'],
      exists: true
    });
  }
  return list.slice(0, 12);
}

function markDirty() {
  state.dirty = true;
  const saveBtn = $('#saveDrawerBtn');
  if (saveBtn) saveBtn.disabled = false;
  const note = $('#drawerDirty');
  if (note) {
    note.textContent = '有未保存的修改';
    note.classList.add('dirty');
  }
}

async function tryCloseDrawer() {
  if (!state.drawerId) return;
  if (state.dirty) {
    const ok = await confirmDialog({
      title: '放弃未保存的修改？',
      text: '这个条目的名称、简介或入口有改动尚未保存。关闭后将丢失这些修改。',
      confirmText: '放弃修改',
      danger: true
    });
    if (!ok) return;
  }
  closeDrawerForce();
}

function closeDrawerForce() {
  const id = state.drawerId;
  const layer = $('#drawerRoot .drawer-layer');
  if (layer) layer.classList.remove('open');
  state.drawerId = null;
  state.draft = null;
  state.dirty = false;
  state.drawerVisible = false;
  document.body.classList.remove('drawer-open');
  setTimeout(() => {
    if (!state.drawerId && !state.coverDrawerId && id) $('#drawerRoot').innerHTML = '';
  }, 420);
}

function closeCoverDrawerForce() {
  const id = state.coverDrawerId;
  const layer = $('#drawerRoot .drawer-layer');
  if (layer) layer.classList.remove('open');
  state.coverDrawerId = null;
  document.body.classList.remove('drawer-open');
  setTimeout(() => {
    if (!state.drawerId && !state.coverDrawerId && id) $('#drawerRoot').innerHTML = '';
  }, 420);
}

async function saveDrawer({ silent = false } = {}) {
  const game = currentDrawerGame();
  if (!game || !state.draft) return false;
  if (state.busy.save) return false;
  const draft = state.draft;
  if (!draft.name.trim()) {
    toast('名称不能为空', 'warn');
    return false;
  }
  const releaseYear = String(draft.releaseYear || '').trim();
  if (releaseYear && !/^\d{4}$/.test(releaseYear)) {
    toast('发行年份需要是四位数字', 'warn');
    return false;
  }
  const readOptionalNumber = (value, label) => {
    const text = String(value || '').trim();
    if (!text) return null;
    const number = Number(text);
    if (!Number.isFinite(number) || number <= 0) {
      toast(`${label}需要是大于 0 的数字`, 'warn');
      return NaN;
    }
    return Math.round(number * 10) / 10;
  };
  const textLength = readOptionalNumber(draft.textLength, '文本量');
  const playTimeNormal = readOptionalNumber(draft.playTimeNormal, '正常游玩时长');
  const playTimeSlow = readOptionalNumber(draft.playTimeSlow, '慢玩 / 细致游玩时长');
  if (Number.isNaN(textLength) || Number.isNaN(playTimeNormal) || Number.isNaN(playTimeSlow)) return false;
  if (playTimeNormal && playTimeSlow && playTimeSlow < playTimeNormal) {
    toast('慢玩时长不能小于正常游玩时长', 'warn');
    return false;
  }
  const scrollTop = $('#drawerRoot .drawer-body')?.scrollTop || 0;
  state.busy.save = true;
  const saveButton = $('#saveDrawerBtn');
  if (saveButton) {
    saveButton.disabled = true;
    saveButton.innerHTML = icon('refresh', 'spin') + '保存中…';
  }
  try {
    const result = await api('/api/games/' + game.id, {
      method: 'PATCH',
      body: {
        name: draft.name.trim(),
        originalTitle: draft.originalTitle.trim(),
        companies: parseTags(draft.companiesText),
        releaseYear: releaseYear ? Number(releaseYear) : null,
        ageRating: draft.ageRating || null,
        textLength,
        playTimeNormal,
        playTimeSlow,
        description: draft.description.trim(),
        tags: parseTags(draft.tagsText),
        entry: draft.entry || null,
        args: draft.args,
        runAsAdmin: draft.runAsAdmin
      }
    });
    const index = state.games.findIndex(g => g.id === game.id);
    if (index >= 0) state.games[index] = result.game;
    state.draft = makeDraft(result.game);
    state.dirty = false;
    state.busy.save = false;
    renderChrome();
    renderView();
    renderDrawer();
    const body = $('#drawerRoot .drawer-body');
    if (body) body.scrollTop = scrollTop;
    if (!silent) toast('已保存修改', 'success');
    return true;
  } catch (err) {
    state.busy.save = false;
    renderDrawer();
    const body = $('#drawerRoot .drawer-body');
    if (body) body.scrollTop = scrollTop;
    toast(err.message, 'error');
    return false;
  }
}

async function launchGame(id, { fromDrawer = false } = {}) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  if (state.busy.launch) return;
  if (game.running) {
    toast('这个游戏已经在运行了', 'warn');
    return;
  }
  if (!game.folderExists) {
    toast('游戏目录不存在，无法启动', 'error');
    return;
  }
  if (!game.entryExists) {
    toast('还没有设置可用的启动入口', 'warn');
    if (!fromDrawer) openDrawer(game.id);
    return;
  }
  if (fromDrawer && state.dirty) {
    const saved = await saveDrawer({ silent: true });
    if (!saved) return;
  }
  state.busy.launch = id;
  try {
    const result = await api('/api/games/' + id + '/launch', { method: 'POST' });
    const index = state.games.findIndex(g => g.id === id);
    if (index >= 0 && result.game) state.games[index] = result.game;
    renderChrome();
    renderView();
    if (state.drawerId === id) renderDrawer();
    toast('正在启动「' + (result.game?.name || game.name) + '」', 'success');
    if (result.elevated) {
      toast('需要管理员权限：如果弹出 UAC 窗口，请点击“是”', 'info', 8000);
    }
    setTimeout(() => { refreshState({ silent: true }).catch(() => {}); }, 1500);
  } catch (err) {
    toast(err.message, 'error');
    if (err.code === 'NO_ENTRY' || err.code === 'ENTRY_MISSING') {
      if (!fromDrawer) openDrawer(id);
    }
  } finally {
    state.busy.launch = null;
  }
}

async function enrichGame(id) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  if (!(state.settings.deepseek && state.settings.deepseek.hasKey)) {
    toast('请先在设置中配置 DeepSeek API Key', 'warn');
    return;
  }
  const confirmed = await confirmDialog({
    title: '用 AI 覆盖当前资料？',
    text: 'AI 补全会覆盖名称、简介、标签、文本量、游玩时间和游戏类型，包括你手动写的内容。启动入口、存档和游戏文件不会改动。',
    confirmText: '覆盖并补全',
    danger: true
  });
  if (!confirmed) return;
  if (state.drawerId === id && state.dirty) {
    const saved = await saveDrawer({ silent: true });
    if (!saved) return;
  }
  if (state.busy.enrich) return;
  state.busy.enrich = true;
  if (state.drawerId === id) renderDrawer();
  try {
    const result = await api('/api/games/' + id + '/enrich', { method: 'POST', body: { force: true } });
    const index = state.games.findIndex(g => g.id === id);
    if (index >= 0) state.games[index] = result.game;
    if (state.drawerId === id) {
      state.draft = makeDraft(result.game);
      state.dirty = false;
    }
    state.busy.enrich = false;
    renderChrome();
    renderView();
    if (state.drawerId === id) renderDrawer();
    toast('DeepSeek 已补全「' + result.game.name + '」', 'success');
  } catch (err) {
    state.busy.enrich = false;
    if (state.drawerId === id) renderDrawer();
    toast(err.message, 'error');
  }
}

async function enrichGameMissing(id) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  if (!enrichMissingFields(game).length) {
    toast('这部游戏没有缺少的资料', 'info');
    return;
  }
  if (!(state.settings.deepseek && state.settings.deepseek.hasKey)) {
    toast('请先在设置中配置 DeepSeek API Key', 'warn');
    return;
  }
  if (state.drawerId === id && state.dirty) {
    const saved = await saveDrawer({ silent: true });
    if (!saved) return;
  }
  if (state.busy.enrich) return;
  state.busy.enrich = true;
  if (state.drawerId === id) renderDrawer();
  try {
    const result = await api('/api/games/' + id + '/enrich', {
      method: 'POST',
      body: { fillMissing: true }
    });
    const index = state.games.findIndex(g => g.id === id);
    if (index >= 0) state.games[index] = result.game;
    if (state.drawerId === id) {
      state.draft = makeDraft(result.game);
      state.dirty = false;
    }
    state.busy.enrich = false;
    renderChrome();
    renderView();
    if (state.drawerId === id) renderDrawer();
    toast('AI 已补齐「' + result.game.name + '」缺少的资料', 'success');
  } catch (err) {
    state.busy.enrich = false;
    if (state.drawerId === id) renderDrawer();
    toast(err.message, 'error');
  }
}

async function runBatchEnrich(targets, { emptyMessage = '没有需要补全的资料', successLabel = '批量补全' } = {}) {
  if (state.busy.batchEnrich) return;
  if (!(state.settings.deepseek && state.settings.deepseek.hasKey)) {
    toast('请先在设置中配置 DeepSeek API Key', 'warn');
    return;
  }
  if (!targets.length) {
    toast(emptyMessage, 'info');
    return;
  }
  state.busy.batchEnrich = true;
  state.batchEnrich = { done: 0, total: targets.length };
  renderChrome();
  let cursor = 0;
  let ok = 0;
  let failed = 0;
  const worker = async () => {
    while (cursor < targets.length) {
      const game = targets[cursor++];
      try {
        const result = await api('/api/games/' + game.id + '/enrich', {
          method: 'POST',
          body: { fillMissing: true }
        });
        const index = state.games.findIndex(g => g.id === game.id);
        if (index >= 0 && result.game) state.games[index] = result.game;
        ok++;
      } catch {
        failed++;
      }
      state.batchEnrich.done++;
      syncBatchEnrichButton();
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, targets.length) }, () => worker()));
  state.busy.batchEnrich = false;
  state.batchEnrich = null;
  await refreshState({ silent: true });
  toast(
    failed
      ? `${successLabel}完成：成功 ${ok}，失败 ${failed}`
      : `${successLabel}完成：已处理 ${ok} 部`,
    failed ? 'info' : 'success'
  );
}

async function batchEnrichMissing() {
  await runBatchEnrich(state.games.filter(metadataIncomplete), {
    emptyMessage: '没有缺信息的游戏',
    successLabel: '批量补全',
  });
}

async function batchEnrichAllMissing() {
  const targets = gamesNeedingEnrichment();
  await runBatchEnrich(targets, {
    emptyMessage: '所有游戏资料都已完整',
    successLabel: '刷新补全',
  });
}

async function maybeEnrichAfterRefresh() {
  if (!state.refreshFillPending) return;
  state.refreshFillPending = false;
  if (state.busy.batchEnrich) return;
  if (!(state.settings.deepseek && state.settings.deepseek.hasKey)) {
    toast('刷新完成；未配置 DeepSeek API Key，已跳过资料补全', 'info');
    return;
  }
  if (!gamesNeedingEnrichment().length) return;
  await batchEnrichAllMissing();
}

async function redetectGame(id) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  try {
    const result = await api('/api/games/' + id + '/redetect', { method: 'POST' });
    const index = state.games.findIndex(g => g.id === id);
    if (index >= 0) state.games[index] = result.game;
    if (state.drawerId === id) {
      state.draft.entry = result.game.entry || '';
      state.dirty = false;
    }
    renderChrome();
    renderView();
    if (state.drawerId === id) renderDrawer();
    toast('入口已重新识别', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteGame(id) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  const ok = await confirmDialog({
    title: '从库中移除「' + game.name + '」？',
    text: '只会删除星见里的索引，不会删除硬盘上的游戏文件。下次刷新库时它可能会重新被收录。',
    confirmText: '移除索引',
    danger: true
  });
  if (!ok) return;
  try {
    await api('/api/games/' + id, { method: 'DELETE' });
    if (state.drawerId === id) closeDrawerForce();
    await refreshState({ silent: true });
    toast('已从库中移除', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function updateFavoriteUi(game) {
  const id = String(game.id);
  const favorite = !!game.favorite;
  const label = favorite ? '取消收藏' : '收藏';
  document.querySelectorAll('[data-action="toggle-fav"]').forEach(button => {
    if (String(button.dataset.id) !== id) return;
    button.classList.toggle('on', favorite);
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(favorite));
    button.title = label;
    const iconOnly = button.classList.contains('fav-btn') || button.classList.contains('gps-vault-fav');
    button.innerHTML = icon(favorite ? 'star-fill' : 'star')
      + (iconOnly ? '' : (favorite ? '已收藏' : '收藏'));
  });
  document.querySelectorAll('.fact-row, .gps-official-detail').forEach(row => {
    const key = row.querySelector('span');
    if (!key || key.textContent.trim() !== '收藏') return;
    const value = row.querySelector('b');
    if (value) value.textContent = favorite ? '已收藏' : '未收藏';
  });
}

function removeUnfavoritedCard(id) {
  document.querySelectorAll('.game-card, .game-row').forEach(card => {
    if (String(card.dataset.id) !== String(id)) return;
    card.classList.add('is-unfavoriting');
    setTimeout(() => card.remove(), 180);
  });
  setTimeout(() => {
    if (!document.querySelector('.game-card, .game-row')) renderView();
  }, 220);
}

async function toggleFavorite(id) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  try {
    const result = await api('/api/games/' + id, { method: 'PATCH', body: { favorite: !game.favorite } });
    const index = state.games.findIndex(g => g.id === id);
    if (index >= 0) state.games[index] = result.game;
    if (result.collections) state.collections = result.collections.folders;
    updateFavoriteUi(result.game);
    renderChrome();
    if (state.tab === 'favorites' && !result.game.favorite) {
      removeUnfavoritedCard(id);
      updatePageCount(Math.max(0, getFiltered().length));
    }
    toast(result.game.favorite ? '已加入「我的收藏」' : '已取消收藏', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function browseEntry() {
  const game = currentDrawerGame();
  if (!game) return;
  try {
    const result = await api('/api/dialog/exe', { method: 'POST', body: { title: '选择启动文件', initialDir: game.folderPath } });
    if (!result.path) return;
    if (!isInsidePath(game.folderPath, result.path)) {
      toast('启动文件必须位于这个游戏的文件夹内', 'warn');
      return;
    }
    const rel = result.path.slice(game.folderPath.replace(/[\\/]+$/, '').length + 1).replace(/\\/g, '/');
    state.draft.entry = rel;
    markDirty();
    renderDrawer();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---------------------------------------------------------------------------
// 启动/扫描
// ---------------------------------------------------------------------------

async function startScan() {
  if (state.scanJob && state.scanJob.status === 'running') {
    toast('扫描正在进行中', 'warn');
    return;
  }
  try {
    const result = await api('/api/scan', { method: 'POST', body: { ai: true } });
    clearScanHideTimer();
    state.dismissedScanId = null;
    state.scanJob = result.job;
    renderChrome();
    renderScanDock();
    startScanPolling();
    toast('开始扫描库目录', 'info');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function startScanPolling() {
  stopScanPolling();
  state.scanTimer = setInterval(pollScan, 800);
}

function stopScanPolling() {
  if (state.scanTimer) {
    clearInterval(state.scanTimer);
    state.scanTimer = null;
  }
}

function attachScan(job) {
  if (!job) return;
  if (!state.scanJob || state.scanJob.id !== job.id) {
    stopScanPolling();
    clearScanHideTimer();
  }
  state.scanJob = job;
  renderChrome();
  renderScanDock();
  if (job.status === 'running') startScanPolling();
  else scheduleScanHide();
}

async function pollScan() {
  if (state.scanPollBusy) return;
  const job = state.scanJob;
  if (!job || job.status !== 'running') return;
  state.scanPollBusy = true;
  try {
    const next = await api('/api/scan/' + job.id);
    if (!state.scanJob || state.scanJob.id !== next.id) return;
    state.scanJob = next;
    renderScanDock();
    if (next.status !== 'running') {
      stopScanPolling();
      await refreshState({ silent: true });
      if (next.status === 'done') {
        const summary = '扫描完成：新增 ' + next.newCount + ' 部，更新 ' + next.updatedCount + ' 部';
        toast(summary, 'success');
      } else if (next.status === 'error') {
        toast(next.error || '扫描失败', 'error');
      }
      scheduleScanHide();
    }
  } catch (err) {
    stopScanPolling();
    toast(err.message, 'error');
  } finally {
    state.scanPollBusy = false;
  }
}

function clearScanHideTimer() {
  clearTimeout(state.scanHideTimer);
  state.scanHideTimer = null;
  state.scanHideJobId = null;
}

function scheduleScanHide() {
  const job = state.scanJob;
  if (!job || job.status === 'running') return;
  if (state.scanHideTimer && state.scanHideJobId === job.id) return;
  clearTimeout(state.scanHideTimer);
  state.scanHideJobId = job.id;
  state.scanHideTimer = setTimeout(() => {
    state.scanHideTimer = null;
    state.scanHideJobId = null;
    if (state.scanJob && state.scanJob.status !== 'running') {
      state.dismissedScanId = state.scanJob.id;
      state.scanJob = null;
      renderScanDock();
      renderChrome();
    }
  }, 2000);
}

async function cancelScan() {
  const job = state.scanJob;
  if (!job) return;
  try {
    await api('/api/scan/' + job.id + '/cancel', { method: 'POST' });
    toast('正在取消扫描…', 'warn');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function scanProgress(job) {
  const total = Math.max(1, job.total || 0);
  if (job.status === 'done') return 100;
  if (job.phase === 'enriching') {
    const base = 82;
    const ratio = job.aiTotal ? Math.min(1, job.aiDone / job.aiTotal) : 0;
    return Math.round(base + ratio * 18);
  }
  if (job.phase === 'merging') return 78;
  if (job.phase === 'metadata') return 72;
  return Math.round(Math.min(70, ((job.processed || 0) / total) * 70));
}

function scanPhaseTitle(job) {
  switch (job.phase) {
    case 'discovering': return '读取库目录';
    case 'detecting': return '识别游戏入口';
    case 'metadata': return '读取版本信息';
    case 'merging': return '整理游戏资料';
    case 'enriching': return 'DeepSeek 补全中';
    case 'done': return '扫描完成';
    case 'error': return '扫描失败';
    case 'cancelled': return '已取消';
    default: return '扫描中';
  }
}

function renderScanDock() {
  const root = $('#scanRoot');
  if (!root) return;
  const job = state.scanJob;
  if (!job) {
    root.innerHTML = '';
    return;
  }
  if (job.status !== 'running') scheduleScanHide();
  const running = job.status === 'running';
  const pct = scanProgress(job);
  const phase = scanPhaseTitle(job);
  const current = job.current && running ? job.current : '';
  const statChips = [];
  if (job.total) statChips.push(`<span class="scan-stat">发现 <b>${job.total}</b></span>`);
  if (running && job.total) statChips.push(`<span class="scan-stat">处理 <b>${job.processed}/${job.total}</b></span>`);
  if (job.newCount) statChips.push(`<span class="scan-stat">新增 <b>${job.newCount}</b></span>`);
  if (job.updatedCount) statChips.push(`<span class="scan-stat">更新 <b>${job.updatedCount}</b></span>`);
  if (job.missingCount) statChips.push(`<span class="scan-stat">失效 <b>${job.missingCount}</b></span>`);
  if (job.aiTotal) statChips.push(`<span class="scan-stat ai">AI <b>${job.aiDone}/${job.aiTotal}</b></span>`);
  const logs = (job.logs || []).slice(-5).map(line =>
    `<div class="scan-logline ${line.level || ''}">${esc(line.m)}</div>`
  ).join('') || '<div class="scan-logline muted">等待开始…</div>';
  const summary = job.status === 'done'
    ? `新增 ${job.newCount || 0} · 更新 ${job.updatedCount || 0} · 失效 ${job.missingCount || 0}`
    : (job.status === 'error' ? (job.error || '扫描失败') : (current || '正在准备…'));
  root.innerHTML = `
    <div class="scan-dock ${job.status === 'done' ? 'done' : ''} ${job.status === 'error' ? 'error' : ''}">
      <div class="scan-head">
        <i class="scan-pulse"></i>
        <div class="scan-title">${phase}<small>${esc(summary)}</small></div>
        <span class="scan-mini">${pct}%</span>
      </div>
      <div class="scan-bar"><i style="width:${pct}%"></i></div>
      <div class="scan-stats">${statChips.join('') || '<span class="scan-stat">准备中…</span>'}</div>
      <div class="scan-log">${logs}</div>
    </div>`;
}

// ---------------------------------------------------------------------------
// 排序 / 菜单 / 右键
// ---------------------------------------------------------------------------

function openSortMenu(anchor) {
  const rect = anchor.getBoundingClientRect();
  const activeSort = sortForPage();
  const activeDirection = sortDirectionForPage();
  const items = Object.keys(SORTS).map((key) =>
    `<button class="menu-item" type="button" data-action="set-sort" data-sort="${key}">
      ${key === activeSort ? '<span style="width:14px;color:var(--accent)">✓</span>' : '<span style="width:14px"></span>'}
      <span>${SORTS[key]}</span>
    </button>`
  ).join('');
  const direction = `
    <div class="menu-sort-group">
      <span class="menu-sort-label">方向</span>
      <div class="menu-sort-dirs">
        <button class="menu-sort-dir ${activeDirection === 'asc' ? 'active' : ''}" type="button" data-action="set-sort-direction" data-direction="asc" aria-pressed="${activeDirection === 'asc'}">正序</button>
        <button class="menu-sort-dir ${activeDirection === 'desc' ? 'active' : ''}" type="button" data-action="set-sort-direction" data-direction="desc" aria-pressed="${activeDirection === 'desc'}">倒序</button>
      </div>
    </div>
    <div class="menu-sort-hint">未填写的项目始终排在最后</div>`;
  openMenu(`<div class="menu-label">排序方式</div>${items}<div class="menu-sep"></div>${direction}`, rect.right - 230, rect.bottom + 8);
  const menu = $('#menuRoot .menu');
  if (menu) menu.style.minWidth = '230px';
}

function openContextMenu(game, event) {
  const canLaunch = game.folderExists && game.entryExists;
  const activeFolder = state.tab === 'favorites' && state.collectionId
    ? state.collections.find(folder => folder.id === state.collectionId)
    : null;
  const menu = `
    <div class="menu-label">${esc(game.name)}</div>
    <button class="menu-item" type="button" data-action="launch" data-id="${game.id}" ${canLaunch ? '' : 'disabled'}>${icon('play')}启动游戏</button>
    <button class="menu-item" type="button" data-action="open" data-id="${game.id}">${icon('info')}查看详情</button>
    <div class="menu-sep"></div>
    <button class="menu-item" type="button" data-action="open-folder" data-id="${game.id}">${icon('folder')}打开游戏目录</button>
    <button class="menu-item" type="button" data-action="redetect" data-id="${game.id}">${icon('refresh')}重新识别入口</button>
    <button class="menu-item" type="button" data-action="toggle-fav" data-id="${game.id}">${icon(game.favorite ? 'star-fill' : 'star')}${game.favorite ? '取消收藏' : '加入收藏'}</button>
    ${activeFolder ? `<button class="menu-item" type="button" data-action="remove-from-collection" data-id="${game.id}" data-collection-id="${esc(activeFolder.id)}">${icon('folder')}从「${esc(activeFolder.name)}」移出</button>` : ''}
    <div class="menu-sep"></div>
    <button class="menu-item danger" type="button" data-action="delete-game" data-id="${game.id}">${icon('trash')}从库中移除</button>`;
  openMenu(menu, event.clientX, event.clientY);
}

function openMenu(html, x, y) {
  const root = $('#menuRoot');
  root.innerHTML = `<div class="menu" style="left:0;top:0">${html}</div>`;
  const menu = root.firstElementChild;
  if (!menu) return;
  const rect = menu.getBoundingClientRect();
  const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
  const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}

function closeMenu() {
  const root = $('#menuRoot');
  if (root) root.innerHTML = '';
}

// ---------------------------------------------------------------------------
// 设置
// ---------------------------------------------------------------------------

function openSettings(tab = 'library') {
  const ds = state.settings.deepseek || {};
  state.modal = {
    type: 'settings',
    data: {
      tab: ['library', 'ai', 'covers'].includes(tab) ? tab : 'library',
      root: state.settings.root || '',
      key: '',
      hasKey: !!ds.hasKey,
      fromEnv: !!ds.fromEnv,
      clearKey: false,
      showKey: false,
      baseUrl: ds.baseUrl || 'https://api.deepseek.com',
      model: ds.model || 'deepseek-chat',
      autoEnrich: state.settings.autoEnrich !== false,
      coverSearchPrompt: state.settings.coverSearchPrompt || COVER_DEFAULT_PROMPT,
      coverSources: (Array.isArray(state.settings.coverSources) && state.settings.coverSources.length
        ? state.settings.coverSources
        : COVER_DEFAULT_SOURCES).join('\n'),
      tavilyKey: '',
      hasTavilyKey: !!(state.settings.tavily && state.settings.tavily.hasKey),
      tavilyFromEnv: !!(state.settings.tavily && state.settings.tavily.fromEnv),
      clearTavilyKey: false,
      test: null,
      saving: false
    }
  };
  renderModal();
}

function renderSettingsModal() {
  const data = state.modal.data;
  const test = data.test;
  const activeTab = ['library', 'ai', 'covers'].includes(data.tab) ? data.tab : 'library';
  const tabs = [
    { id: 'library', icon: 'database', label: '游戏库', desc: '目录与扫描' },
    { id: 'ai', icon: 'brain', label: 'AI 服务', desc: 'DeepSeek 与补全' },
    { id: 'covers', icon: 'search', label: '封面搜索', desc: '提示词与可信源' }
  ];
  const meta = {
    library: { eyebrow: 'LIBRARY', title: '游戏库', desc: '设置主目录，以及星见扫描游戏时使用的范围。' },
    ai: { eyebrow: 'AI SERVICE', title: 'AI 服务', desc: '配置用于补全名称、简介和标签的模型服务。' },
    covers: { eyebrow: 'COVER SEARCH', title: '封面搜索', desc: '控制联网检索封面时使用的搜索服务、提示词和可信来源。' }
  }[activeTab];
  let testHtml = '';
  if (test) {
    if (test.state === 'loading') testHtml = `<span class="test-status loading">${icon('refresh', 'spin')}正在连接…</span>`;
    else if (test.state === 'ok') testHtml = `<span class="test-status ok">${icon('check')}连接成功 · ${test.latency} ms</span>`;
    else testHtml = `<span class="test-status err">${icon('alert')}${esc(test.message)}</span>`;
  } else {
    testHtml = '<span class="test-status">尚未测试</span>';
  }
  const nav = tabs.map(tab => `
    <button class="settings-nav-item${tab.id === activeTab ? ' active' : ''}" type="button"
      data-action="settings-tab" data-tab="${tab.id}" ${tab.id === activeTab ? 'aria-current="page"' : ''}>
      <span class="settings-nav-icon">${icon(tab.icon)}</span>
      <span class="settings-nav-text"><b>${tab.label}</b><small>${tab.desc}</small></span>
    </button>`).join('');
  let body = '';
  if (activeTab === 'library') {
    body = `
      <div class="settings-tab-body">
        <div class="settings-stats">
          <div><b>${state.games.length}</b><span>库内游戏</span></div>
          <div><b>${Array.isArray(state.settings.monitorRoots) ? state.settings.monitorRoots.length : 1}</b><span>主文件夹</span></div>
          <div><b>${state.settings.rootExists === false ? '缺失' : '正常'}</b><span>目录状态</span></div>
        </div>
        <section class="settings-block">
          <div class="settings-block-head">
            <h4>游戏库目录</h4>
            <p>这个目录会被当作游戏库根目录，刷新时扫描它下面的一级子文件夹。</p>
          </div>
          <div class="field">
            <label>目录路径</label>
            <div class="input-row">
              <input class="input mono" data-settings-field="root" value="${esc(data.root)}" placeholder="D:\\Game\\galgame">
              <button class="btn btn-ghost btn-sm" type="button" data-action="settings-choose-root">${icon('folder')}选择</button>
            </div>
          </div>
          <div class="settings-note">每个一级子文件夹视为一部游戏。也可以在「获取游戏」页自由选择任意目录添加。</div>
        </section>
      </div>`;
  } else if (activeTab === 'ai') {
    body = `
      <div class="settings-tab-body">
        <div class="settings-stats">
          <div><b>${data.hasKey ? '已配置' : '未配置'}</b><span>DeepSeek</span></div>
          <div><b>${esc(data.model || 'deepseek-chat')}</b><span>当前模型</span></div>
          <div><b>${data.autoEnrich ? '开启' : '关闭'}</b><span>自动补全</span></div>
        </div>
        <section class="settings-block">
          <div class="settings-block-head">
            <h4>DeepSeek 连接</h4>
            <p>用于补全游戏名称、简介和标签。Key 只保存在本机的设置文件中。</p>
          </div>
          <div class="field">
            <label>API KEY ${data.fromEnv ? '· 已检测到环境变量' : ''}</label>
            <div class="input-wrap">
              <input class="input mono" type="${data.showKey ? 'text' : 'password'}" data-settings-field="key"
                value="${esc(data.key)}" placeholder="${data.hasKey ? '已保存 · 留空保持不变' : 'sk-…'}" autocomplete="off" spellcheck="false">
              <button class="icon-btn" type="button" data-action="settings-toggle-key" title="${data.showKey ? '隐藏' : '显示'}">${icon(data.showKey ? 'eye-off' : 'eye')}</button>
            </div>
            ${data.hasKey && !data.fromEnv ? '<button class="danger-link" type="button" data-action="settings-clear-key" style="margin-top:8px">清除已保存的 Key</button>' : ''}
          </div>
          <div class="settings-grid">
            <div class="field">
              <label>BASE URL</label>
              <input class="input mono" data-settings-field="baseUrl" value="${esc(data.baseUrl)}" placeholder="https://api.deepseek.com">
            </div>
            <div class="field">
              <label>MODEL</label>
              <input class="input mono" data-settings-field="model" value="${esc(data.model)}" placeholder="deepseek-chat">
            </div>
          </div>
          <div class="settings-actions">
            <button class="btn btn-soft btn-sm" type="button" data-action="settings-test" ${test && test.state === 'loading' ? 'disabled' : ''}>
              ${icon('sparkles')}测试连接
            </button>
            ${testHtml}
          </div>
          <div class="settings-note">使用 OpenAI 兼容的 <code>/chat/completions</code> 接口；补全会先检索 VNDB / Bing 作为证据，再交给模型整理。</div>
        </section>
        <section class="settings-block">
          <div class="settings-block-head">
            <h4>自动补全</h4>
            <p>扫描到新游戏时，自动让模型补全可编辑的资料。</p>
          </div>
          <div class="switch-line">
            <span>扫描时自动为新游戏补全资料</span>
            <button type="button" class="switch ${data.autoEnrich ? 'on' : ''}" data-action="settings-toggle-auto" aria-label="自动补全"></button>
          </div>
        </section>
      </div>`;
  } else if (activeTab === 'covers') {
    body = `
      <div class="settings-tab-body">
        <section class="settings-block">
          <div class="settings-block-head">
            <h4>AI 网络搜索</h4>
            <p>用于联网查找封面和作品资料页。未填写时只影响联网搜索，本地封面不受影响。</p>
          </div>
          <div class="field">
            <label>搜索服务 KEY ${data.tavilyFromEnv ? '· 已检测到环境变量' : ''}</label>
            <div class="input-wrap">
              <input class="input mono" type="password" data-settings-field="tavilyKey" value="${esc(data.tavilyKey)}"
                placeholder="${data.hasTavilyKey ? '已保存 · 留空保持不变' : '填写 AI 搜索服务 Key（可选）'}" autocomplete="off" spellcheck="false">
            </div>
            ${data.hasTavilyKey && !data.tavilyFromEnv ? '<button class="danger-link" type="button" data-action="settings-clear-tavily" style="margin-top:8px">清除已保存的搜索 Key</button>' : ''}
          </div>
          <div class="settings-note">该服务免费额度约 1000 次/月；Key 只保存在本机 <code>data/settings.json</code>，不会上传。</div>
        </section>
        <section class="settings-block">
          <div class="settings-block-head">
            <h4>检索提示词</h4>
            <p>让模型从搜索页中挑选可靠资料页，再读取页面自己的封面图。</p>
          </div>
          <div class="field">
            <textarea class="textarea" data-settings-field="coverSearchPrompt" rows="4" spellcheck="false" placeholder="只选可靠资料页 / 官方站点；拒绝截图、CG、壁纸">${esc(data.coverSearchPrompt)}</textarea>
          </div>
        </section>
        <section class="settings-block">
          <div class="settings-block-head">
            <h4>可信源域名</h4>
            <p>每行一个域名，不用写 https://。搜索和封面读取只在这里的站点中筛选。</p>
          </div>
          <div class="field">
            <textarea class="textarea mono" data-settings-field="coverSources" rows="8" spellcheck="false" placeholder="vndb.org&#10;touchgal.ink">${esc(data.coverSources)}</textarea>
          </div>
          <div class="settings-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-action="settings-reset-cover">${icon('rotate')}恢复默认提示词 / 可信源</button>
          </div>
        </section>
      </div>`;
  }
  return `
    <div class="modal-layer${state.modalOpen ? ' open' : ''}">
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal settings-modal" role="dialog" aria-modal="true" aria-label="设置">
        <aside class="settings-side">
          <div class="settings-brand">
            <div class="modal-eyebrow">CONFIGURATION</div>
            <h2>设置</h2>
            <p>所有配置只保存在本机。</p>
          </div>
          <nav class="settings-nav" aria-label="设置分类">${nav}</nav>
          <div class="settings-side-foot">HOSHIMI v4.3.4 · LOCAL</div>
        </aside>
        <section class="settings-main">
          <header class="settings-main-head">
            <div>
              <div class="modal-eyebrow">${meta.eyebrow}</div>
              <h3>${meta.title}</h3>
              <p>${meta.desc}</p>
            </div>
            <button class="icon-btn settings-close" type="button" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
          </header>
          <div class="settings-main-body">${body}</div>
          <footer class="settings-main-foot">
            <span class="settings-foot-note">更改保存后会写入本机设置。</span>
            <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
            <button class="btn btn-primary" type="button" data-action="settings-save" ${data.saving ? 'disabled' : ''}>
              ${icon(data.saving ? 'refresh' : 'check', data.saving ? 'spin' : '')}${data.saving ? '保存中…' : '保存设置'}
            </button>
          </footer>
        </section>
      </div>
    </div>`;
}

async function chooseRoot() {
  try {
    const result = await api('/api/dialog/folder', { method: 'POST', body: { title: '选择 galgame 库目录', initialDir: state.modal?.data?.root } });
    if (!result.path) return;
    state.modal.data.root = result.path;
    renderModal();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function saveSettings() {
  const data = state.modal && state.modal.data;
  if (!data || data.saving) return;
  data.saving = true;
  renderModal();
  const oldRoot = state.settings.root;
  const payload = {
    root: data.root,
    autoEnrich: data.autoEnrich,
    coverSearchPrompt: data.coverSearchPrompt,
    coverSources: data.coverSources,
    tavilyKey: data.tavilyKey || '',
    clearTavily: !!data.clearTavilyKey,
    deepseek: {
      baseUrl: data.baseUrl,
      model: data.model
    }
  };
  if (data.key) payload.deepseek.apiKey = data.key;
  else if (data.clearKey) {
    payload.deepseek.apiKey = '';
    payload.clearKey = true;
  }
  try {
    await api('/api/settings', { method: 'POST', body: payload });
    data.saving = false;
    closeModal();
    await refreshState({ silent: true });
    if (state.pageGameId) renderView();
    toast('设置已保存', 'success');
    if (oldRoot !== data.root) {
      toast('库目录已更新，开始扫描…', 'info');
      setTimeout(() => { startScan(); }, 250);
    }
  } catch (err) {
    data.saving = false;
    renderModal();
    toast(err.message, 'error');
  }
}

async function testSettings() {
  const data = state.modal && state.modal.data;
  if (!data) return;
  if (!data.key && !data.hasKey) {
    toast('请先填写 API Key', 'warn');
    return;
  }
  data.test = { state: 'loading' };
  renderModal();
  try {
    const result = await api('/api/settings/test', {
      method: 'POST',
      body: {
        apiKey: data.key || undefined,
        baseUrl: data.baseUrl,
        model: data.model
      }
    });
    data.test = { state: 'ok', latency: result.latency };
  } catch (err) {
    data.test = { state: 'error', message: err.message };
  }
  if (state.modal && state.modal.type === 'settings') renderModal();
}

// ---------------------------------------------------------------------------
// 添加游戏
// ---------------------------------------------------------------------------

async function openAddModal() {
  state.modal = {
    type: 'add',
    data: {
      tab: 'root',
      root: state.settings.root || '',
      loading: true,
      error: null,
      folders: null,
      query: '',
      selected: new Set(),
      manual: '',
      adding: false,
      progress: ''
    }
  };
  renderModal();
  await loadAddFolders();
}

async function loadAddFolders() {
  const data = state.modal && state.modal.data;
  if (!data) return;
  data.loading = true;
  data.error = null;
  renderModal();
  try {
    const result = await api('/api/folders');
    if (!state.modal || state.modal.type !== 'add') return;
    data.root = result.root;
    data.folders = result.folders;
    data.loading = false;
    renderModal();
  } catch (err) {
    if (!state.modal || state.modal.type !== 'add') return;
    data.loading = false;
    data.error = err.message;
    renderModal();
  }
}

function renderAddModal() {
  const data = state.modal.data;
  const folders = data.folders || [];
  const indexedCount = folders.filter(f => f.indexed).length;
  const addable = folders.filter(f => !f.indexed);
  const selectedCount = data.selected.size;
  const query = data.query.trim().toLowerCase();
  const visible = folders.filter(f => !query || f.name.toLowerCase().includes(query));
  const folderRows = visible.length
    ? visible.map(f => {
        const checked = data.selected.has(f.path);
        return `
          <div class="folder-row ${checked ? 'checked' : ''} ${f.indexed ? 'disabled' : ''}"
            data-action="${f.indexed ? '' : 'toggle-folder'}" data-path="${esc(f.path)}" title="${esc(f.path)}">
            <span class="folder-check"></span>
            <div class="folder-info">
              <span class="folder-name">${esc(f.name)}</span>
              <span class="folder-path">${esc(f.path)}</span>
            </div>
            <span class="folder-state ${f.indexed ? 'indexed' : ''}">${f.indexed ? '已在库' : '可添加'}</span>
          </div>`;
      }).join('')
    : `<div class="entry-empty">${query ? '没有匹配的文件夹' : '目录里没有可用的子文件夹'}</div>`;

  const rootTab = `
    <div class="folder-tools">
      <input class="input folder-search" id="folderSearchInput" value="${esc(data.query)}" placeholder="筛选文件夹…">
      <button class="btn btn-ghost btn-sm" id="selectAllBtn" type="button" data-action="add-select-all" ${addable.length ? '' : 'disabled'}>${selectedCount === addable.length && addable.length ? '取消全选' : '全选'}</button>
      <button class="icon-btn" type="button" data-action="add-refresh" title="重新读取">${icon('refresh')}</button>
    </div>
    <div class="folder-list">${folderRows}</div>`;

  const canAdd = data.tab === 'root' ? selectedCount > 0 : !!String(data.manual || '').trim();
  const manualTab = `
    <div class="manual-box">
      <div class="field">
        <label>游戏文件夹路径</label>
        <div class="input-row">
          <input class="input mono" data-add-field="manual" value="${esc(data.manual)}" placeholder="例如 D:\\Game\\galgame\\新游戏">
          <button class="btn btn-ghost btn-sm" type="button" data-action="add-browse">${icon('folder')}浏览</button>
        </div>
      </div>
      <div class="manual-hint">选择一个包含游戏文件的文件夹；星见会识别其中的 exe、README 与版本信息，并在配置了 DeepSeek 时自动补全名称与简介。如果文件夹里包含多个应用或游戏，会按一级子文件夹拆成多个条目。</div>
    </div>`;

  return `
    <div class="modal-layer${state.modalOpen ? ' open' : ''}">
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal wide" role="dialog" aria-modal="true" aria-label="添加游戏">
        <div class="modal-head">
          <div>
            <div class="modal-eyebrow">ADD TO LIBRARY</div>
            <h2 class="modal-title">添加游戏</h2>
            <div class="modal-sub">从库目录选择尚未收录的文件夹，或直接指定一个游戏文件夹。</div>
          </div>
          <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
        </div>
        <div class="modal-body">
          <div class="tabs">
            <button class="tab ${data.tab === 'root' ? 'active' : ''}" type="button" data-action="add-tab" data-tab="root">从库目录选择</button>
            <button class="tab ${data.tab === 'manual' ? 'active' : ''}" type="button" data-action="add-tab" data-tab="manual">手动指定路径</button>
          </div>
          ${data.error ? `<div class="entry-empty" style="margin-bottom:12px">${esc(data.error)} <button class="btn btn-ghost btn-sm" type="button" data-action="open-settings" style="margin-left:8px">去设置目录</button></div>` : ''}
          ${data.tab === 'root' ? (data.loading ? '<div class="cover-loading">' + icon('refresh', 'spin') + '正在读取目录…</div>' : rootTab) : manualTab}
          ${data.adding || data.progress ? `<div class="add-progress" id="addProgress"><i class="spin-dot"></i><span>${esc(data.progress || '正在添加…')}</span></div>` : ''}
          ${data.tab === 'root' && !data.loading ? `<div class="settings-note">共 ${folders.length} 个文件夹，${indexedCount} 个已在库，${addable.length} 个可添加。</div>` : ''}
        </div>
        <div class="modal-foot">
          <div class="left">
            ${data.tab === 'root' && !data.loading ? `<span class="settings-note" style="margin:0">已选择 ${selectedCount} 个</span>` : ''}
          </div>
          <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-primary" id="addSubmitBtn" type="button" data-action="add-submit" ${data.adding || !canAdd ? 'disabled' : ''}>
            ${icon(data.adding ? 'refresh' : 'plus', data.adding ? 'spin' : '')}${data.adding ? '添加中…' : '添加'}
          </button>
        </div>
      </div>
    </div>`;
}

function updateAddSelectionUi() {
  const data = state.modal && state.modal.data;
  if (!data) return;
  $$('#modalRoot .folder-row').forEach(row => {
    const path = row.getAttribute('data-path') || '';
    row.classList.toggle('checked', data.selected.has(path));
  });
  const countEl = $('#modalRoot .modal-foot .left .settings-note');
  if (countEl) countEl.textContent = '已选择 ' + data.selected.size + ' 个';
  updateAddButtonState();
}

function updateAddButtonState() {
  const data = state.modal && state.modal.data;
  const button = $('#addSubmitBtn');
  if (!data || !button) return;
  const can = !data.adding && (data.tab === 'root'
    ? data.selected.size > 0
    : !!String(data.manual || '').trim());
  button.disabled = !can;
}

async function submitAdd() {
  const data = state.modal && state.modal.data;
  if (!data || data.adding) return;
  let paths = [];
  if (data.tab === 'root') {
    paths = Array.from(data.selected);
  } else {
    const manual = String(data.manual || '').trim();
    if (manual) paths = [manual];
  }
  if (!paths.length) {
    toast(data.tab === 'root' ? '请先选择要添加的文件夹' : '请填写游戏文件夹路径', 'warn');
    return;
  }
  data.adding = true;
  data.progress = '准备添加 ' + paths.length + ' 个文件夹…';
  renderModal();
  let ok = 0;
  const errors = [];
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    data.progress = '正在识别 ' + (i + 1) + '/' + paths.length + '：' + basename(path) + (state.settings.deepseek?.hasKey ? '（含 AI 补全）' : '');
    updateAddProgress(data.progress);
    try {
      const result = await api('/api/games', { method: 'POST', body: { path } });
      ok += Math.max(1, Array.isArray(result.games) ? result.games.length : 1);
    } catch (err) {
      errors.push({ path, message: err.message });
    }
  }
  data.adding = false;
  data.progress = '';
  await refreshState({ silent: true });
  closeModal();
  if (ok) toast('已添加 ' + ok + ' 个应用', 'success');
  if (errors.length) {
    const first = errors[0];
    toast('有 ' + errors.length + ' 个添加失败：' + first.message, 'error');
  }
}

function updateAddProgress(text) {
  const el = $('#addProgress span');
  if (el) el.textContent = text;
}

// ---------------------------------------------------------------------------
// 封面
// ---------------------------------------------------------------------------

async function openCoverModal(id) {
  const game = state.games.find(g => g.id === id);
  if (!game) return;
  state.modal = {
    type: 'cover',
    data: {
      gameId: id,
      loading: false,
      error: null,
      images: [],
      current: game.coverUrl,
      busy: false
    }
  };
  renderModal();
}

function renderCoverModal() {
  const data = state.modal.data;
  const game = state.games.find(g => g.id === data.gameId);
  const grid = data.images.length
    ? data.images.map(img => `
        <div class="cover-thumb" data-action="pick-cover" data-rel="${esc(img.rel)}" title="${esc(img.name)}">
          <img src="${esc(img.url)}" alt="" loading="lazy">
          <span class="name">${esc(img.name)}</span>
        </div>`).join('')
    : `<div class="entry-empty" style="grid-column:1/-1">这里是手动更换封面：上传本地图片，或恢复程序生成。AI 联网找封面在侧边编辑面板里单独操作。</div>`;
  return `
    <div class="modal-layer${state.modalOpen ? ' open' : ''}">
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal wide" role="dialog" aria-modal="true" aria-label="更换封面">
        <div class="modal-head">
          <div>
            <div class="modal-eyebrow">KEY VISUAL</div>
            <h2 class="modal-title">更换封面</h2>
            <div class="modal-sub">手动更换封面：上传本地图片，或恢复程序生成。不再自动读取游戏文件夹里的图片。</div>
          </div>
          <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
        </div>
        <div class="modal-body">
          ${game && game.coverUrl ? `<div style="margin-bottom:12px"><img src="${esc(game.coverUrl)}" alt="" style="width:100%;max-height:220px;object-fit:cover;object-position:center 22%;border-radius:14px;border:1px solid var(--line)"></div>` : ''}
          ${data.loading ? `<div class="cover-loading">${icon('refresh', 'spin')}正在读取图片…</div>` : `<div class="cover-modal-grid">${grid}</div>`}
          ${data.error ? `<div class="entry-empty" style="margin-top:10px">${esc(data.error)}</div>` : ''}
          <div class="cover-actions">
            <button class="btn btn-primary btn-sm" type="button" data-action="cover-upload" ${data.busy ? 'disabled' : ''}>${icon('upload')}上传本地图片</button>
            <button class="btn btn-ghost btn-sm" type="button" data-action="cover-reset" ${data.busy ? 'disabled' : ''}>${icon('rotate')}恢复程序生成</button>
          </div>
        </div>
        <div class="modal-foot">
          <span class="settings-note" style="margin:0 auto 0 0">点击图片即可应用</span>
          <button class="btn btn-ghost" type="button" data-action="close-modal">关闭</button>
        </div>
      </div>
    </div>`;
}

async function setCover(pathOrRel, { rel = false } = {}) {
  const data = state.modal && state.modal.data;
  if (!data || data.busy) return;
  const game = state.games.find(g => g.id === data.gameId);
  if (!game) return;
  data.busy = true;
  renderModal();
  try {
    const body = rel ? { rel: pathOrRel } : { path: pathOrRel };
    const result = await api('/api/games/' + game.id + '/cover', { method: 'POST', body });
    const index = state.games.findIndex(g => g.id === game.id);
    if (index >= 0) state.games[index] = result.game;
    data.busy = false;
    closeModal();
    renderChrome();
    renderView();
    if (state.drawerId === game.id) renderDrawer();
    toast('封面已更新', 'success');
  } catch (err) {
    data.busy = false;
    renderModal();
    toast(err.message, 'error');
  }
}

async function uploadCover() {
  const data = state.modal && state.modal.data;
  if (!data) return;
  const game = state.games.find(g => g.id === data.gameId);
  try {
    const result = await api('/api/dialog/image', { method: 'POST', body: { title: '选择封面图片', initialDir: game?.folderPath } });
    if (!result.path) return;
    await setCover(result.path);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function resetCover() {
  const data = state.modal && state.modal.data;
  if (!data) return;
  const game = state.games.find(g => g.id === data.gameId);
  if (!game) return;
  try {
    const result = await api('/api/games/' + game.id + '/cover', { method: 'POST', body: { reset: true } });
    const index = state.games.findIndex(g => g.id === game.id);
    if (index >= 0) state.games[index] = result.game;
    closeModal();
    renderChrome();
    renderView();
    if (state.drawerId === game.id) renderDrawer();
    toast('已恢复程序生成封面', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function findOnlineCover(gameId, { fromModal = false } = {}) {
  if (state.busy.cover) return;
  const game = state.games.find(g => g.id === gameId);
  if (!game) return;
  const confirmed = await confirmDialog({
    title: '用 AI 覆盖当前封面？',
    text: 'AI 会联网搜索并覆盖当前封面，包括你手动上传的封面。找不到相关图片时会保留原封面。',
    confirmText: '联网并覆盖',
    danger: true
  });
  if (!confirmed) return;
  const data = fromModal && state.modal ? state.modal.data : null;
  state.busy.cover = true;
  if (data) {
    data.busy = true;
    renderModal();
  }
  toast('正在联网搜索高清封面…', 'info', 8000);
  try {
    const result = await api('/api/games/' + game.id + '/cover/online', { method: 'POST' });
    const index = state.games.findIndex(g => g.id === game.id);
    if (index >= 0) state.games[index] = result.game;
    state.busy.cover = false;
    if (data) {
      data.busy = false;
      closeModal();
    } else if (state.drawerId === game.id) {
      renderDrawer();
    }
    renderChrome();
    renderView();
    if (result.kept) toast(result.message || '没有找到更合适的新封面，已保留当前封面', 'info');
    else toast(`封面已更新（${result.credit || '在线图片'}）`, 'success');
  } catch (err) {
    state.busy.cover = false;
    if (data) {
      data.busy = false;
      renderModal();
    }
    toast(err.message, 'error');
  }
}

// ---------------------------------------------------------------------------
// 模态框 / 确认
// ---------------------------------------------------------------------------

function maybeShowRootsOnboarding() {
  const params = new URLSearchParams(location.search);
  if (params.has('noboot') || params.get('static') === '1') return;
  if (state.settings.rootsOnboarded === true) return;
  if (state.settings.rootsOnboarded === undefined && acqRoots().length) return;
  if (state.modal) return;
  state.modal = { type: 'roots-onboarding', data: { saving: false, error: '' } };
  renderModal();
}

function renderRootsOnboardingModal() {
  const data = state.modal.data;
  return `
    <div class="modal-layer${state.modalOpen ? ' open' : ''}">
      <div class="modal-backdrop" data-action="roots-onboarding-default"></div>
      <div class="modal narrow onboarding-modal roots-onboarding-modal" role="dialog" aria-modal="true" aria-label="选择游戏主目录">
        <div class="modal-head">
          <div>
            <div class="modal-eyebrow">FIRST RUN · GAME LIBRARY</div>
            <h2 class="modal-title">先把游戏目录放进星见</h2>
            <div class="modal-sub">选择一个或多个主目录，星见会从里面识别游戏。也可以先用默认目录，之后随时调整。</div>
          </div>
          <button class="icon-btn modal-close" type="button" data-action="roots-onboarding-default" aria-label="使用默认目录" ${data.saving ? 'disabled' : ''}>${icon('x')}</button>
        </div>
        <div class="modal-body">
          <div class="onboarding-hero">
            <div class="onboarding-mark">${icon('folder')}</div>
            <div>
              <b>主目录是游戏库的入口</b>
              <p>支持选择多个目录。没有选择时，会在星见自己的 data 目录下创建 Library 文件夹。</p>
            </div>
          </div>
          <div class="roots-onboarding-list">
            <span>${icon('check')} 可以随时在「获取游戏 → 库目录」中增删主目录</span>
            <span>${icon('check')} 删除到没有主目录时，刷新库会暂停使用，但不会删除已有游戏索引</span>
          </div>
          ${data.error ? `<div class="onboarding-error">${esc(data.error)}</div>` : ''}
          <div class="roots-onboarding-actions">
            <button class="btn btn-primary" type="button" data-action="roots-onboarding-pick" ${data.saving ? 'disabled' : ''}>
              ${icon(data.saving ? 'refresh' : 'folder', data.saving ? 'spin' : '')}选择游戏文件夹
            </button>
            <button class="btn btn-ghost" type="button" data-action="roots-onboarding-default" ${data.saving ? 'disabled' : ''}>
              使用默认目录
            </button>
          </div>
          <p class="roots-onboarding-note">默认目录位于星见自己的 data/Library，不占用系统目录；你之后可以把它换成自己的游戏盘。</p>
        </div>
      </div>
    </div>`;
}

async function completeRootsOnboarding(message) {
  state.modal = null;
  renderModal();
  await refreshState({ silent: true });
  renderChrome();
  renderView();
  toast(message || '主目录已设置', 'success', 4500);
  maybeShowApiOnboarding();
}

async function pickRootsOnboarding() {
  const data = state.modal && state.modal.type === 'roots-onboarding' ? state.modal.data : null;
  if (!data || data.saving) return;
  try {
    const picked = await api('/api/dialog/folders', {
      method: 'POST',
      body: { title: '选择游戏主目录（可多选）', initialDir: state.settings.root || '' },
    });
    if (!picked.paths || !picked.paths.length) return;
    data.saving = true;
    data.error = '';
    renderModal();
    let result = null;
    for (const folder of picked.paths) {
      result = await api('/api/roots', { method: 'POST', body: { path: folder } });
    }
    if (result?.settings) state.settings = result.settings;
    await completeRootsOnboarding(`已添加 ${picked.paths.length} 个主目录`);
  } catch (err) {
    data.saving = false;
    data.error = err.message;
    renderModal();
  }
}

async function useDefaultRootOnboarding() {
  const data = state.modal && state.modal.type === 'roots-onboarding' ? state.modal.data : null;
  if (!data || data.saving) return;
  data.saving = true;
  data.error = '';
  renderModal();
  try {
    const result = await api('/api/roots/default', { method: 'POST' });
    if (result.settings) state.settings = result.settings;
    await completeRootsOnboarding('已使用默认主目录');
  } catch (err) {
    data.saving = false;
    data.error = err.message;
    renderModal();
  }
}
function maybeShowApiOnboarding() {
  const params = new URLSearchParams(location.search);
  if (params.has('noboot') || params.get('static') === '1') return;
  if (state.settings.deepseek?.hasKey && state.settings.tavily?.hasKey) return;
  try {
    if (localStorage.getItem(API_ONBOARDING_KEY)) return;
  } catch {}
  if (state.modal) return;
  const ds = state.settings.deepseek || {};
  const tv = state.settings.tavily || {};
  state.modal = {
    type: 'onboarding',
    data: {
      key: '',
      baseUrl: ds.baseUrl || 'https://api.deepseek.com',
      model: ds.model || 'deepseek-chat',
      tavilyKey: '',
      hasDeepseek: !!ds.hasKey,
      hasTavily: !!tv.hasKey,
      saving: false,
      error: ''
    }
  };
  renderModal();
}

function renderApiOnboardingModal() {
  const data = state.modal.data;
  return `
    <div class="modal-layer${state.modalOpen ? ' open' : ''}">
      <div class="modal-backdrop" data-action="onboarding-skip"></div>
      <div class="modal narrow onboarding-modal" role="dialog" aria-modal="true" aria-label="配置 AI 服务">
        <div class="modal-head">
          <div>
            <div class="modal-eyebrow">FIRST RUN · AI SERVICE</div>
            <h2 class="modal-title">${data.hasDeepseek ? '补全 AI 网络搜索' : '让星见认识你的游戏'}</h2>
            <div class="modal-sub">DeepSeek 用于补全资料，Tavily 用于联网搜索封面和资料页。两者都可以稍后配置。</div>
          </div>
          <button class="icon-btn modal-close" type="button" data-action="onboarding-skip" aria-label="稍后设置">${icon('x')}</button>
        </div>
        <div class="modal-body">
          <div class="onboarding-hero">
            <div class="onboarding-mark">${icon('sparkles')}</div>
            <div>
              <b>Key 只保存在本机</b>
              <p>不会上传到星见服务器；只在启用 AI 补全或联网搜索时由本机直接请求对应服务。</p>
            </div>
          </div>
          <div class="field">
            <label>DEEPSEEK API KEY ${data.hasDeepseek ? '· 已配置' : ''}</label>
            <input class="input mono" type="password" data-onboarding-field="key" value="${esc(data.key)}"
              placeholder="${data.hasDeepseek ? '已保存 · 留空保持不变' : 'sk-…'}" autocomplete="off" spellcheck="false" autofocus>
            <p class="onboarding-key-link">没有 Key？<a href="https://platform.deepseek.com/api_keys" target="_blank" rel="noopener noreferrer">去 DeepSeek 获取</a></p>
          </div>
          <details class="onboarding-advanced">
            <summary>DeepSeek 高级设置（可选）</summary>
            <div class="settings-grid">
              <div class="field">
                <label>BASE URL</label>
                <input class="input mono" data-onboarding-field="baseUrl" value="${esc(data.baseUrl)}"
                  placeholder="https://api.deepseek.com">
              </div>
              <div class="field">
                <label>MODEL</label>
                <input class="input mono" data-onboarding-field="model" value="${esc(data.model)}"
                  placeholder="deepseek-chat">
              </div>
            </div>
          </details>
          <div class="field onboarding-tavily">
            <label>TAVILY API KEY · 可选</label>
            <input class="input mono" type="password" data-onboarding-field="tavilyKey" value="${esc(data.tavilyKey)}"
              placeholder="${data.hasTavily ? '已保存 · 留空保持不变' : 'tvly-…'}" autocomplete="off" spellcheck="false">
            <p class="onboarding-key-link">还不知道怎么配置？<a href="https://app.tavily.com/home" target="_blank" rel="noopener noreferrer">打开 Tavily 获取 Key</a></p>
            <div class="settings-note">用于 AI 网络搜索封面和资料页；不填写不影响扫描、启动和 DeepSeek 补全。</div>
          </div>
          ${data.error ? `<div class="onboarding-error">${esc(data.error)}</div>` : ''}
          <div class="settings-note">也可以先跳过，之后在「设置 → AI 服务 / 封面搜索」里配置。跳过不会影响启动、扫描和游戏启动。</div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" type="button" data-action="onboarding-skip">稍后设置</button>
          <button class="btn btn-primary" type="button" data-action="onboarding-save" ${data.saving ? 'disabled' : ''}>
            ${icon(data.saving ? 'refresh' : 'check', data.saving ? 'spin' : '')}${data.saving ? '保存中…' : '保存并继续'}
          </button>
        </div>
      </div>
    </div>`;
}

async function saveApiOnboarding() {
  const data = state.modal && state.modal.type === 'onboarding' ? state.modal.data : null;
  if (!data || data.saving) return;
  const key = String(data.key || '').trim();
  const tavilyKey = String(data.tavilyKey || '').trim();
  if (!data.hasDeepseek && !key && !tavilyKey) {
    data.error = '请至少填写一个 Key，或选择「稍后设置」。';
    renderModal();
    return;
  }
  data.saving = true;
  data.error = '';
  renderModal();
  try {
    const body = { autoEnrich: true };
    if (key) {
      body.deepseek = { apiKey: key, baseUrl: data.baseUrl, model: data.model };
    }
    if (tavilyKey) body.tavilyKey = tavilyKey;
    const result = await api('/api/settings', { method: 'POST', body });
    if (result.settings) state.settings = result.settings;
    try { localStorage.setItem(API_ONBOARDING_KEY, 'done'); } catch {}
    closeModal();
    renderChrome();
    renderView();
    toast('AI 配置已保存', 'success');
  } catch (err) {
    data.saving = false;
    data.error = err.message;
    renderModal();
  }
}

function skipApiOnboarding() {
  try { localStorage.setItem(API_ONBOARDING_KEY, 'done'); } catch {}
  closeModal();
  toast('已跳过，可随时在设置里配置 AI', 'info');
}

function importStatusText(candidate) {
  if (candidate.imported) return '已导入';
  if (candidate.existing) return candidate.duplicateOf ? '疑似重复' : '已在库';
  if (!candidate.hasEntry) return '无启动器';
  if (candidate.confidence === 'low') return '不像游戏';
  return '可导入';
}

function ensureImportSelection(job) {
  if (!job || job.status === 'running' || job.id === state.importJobId) return;
  state.importJobId = job.id;
  state.importSelection = new Set(
    (job.candidates || []).filter(item => item.selected && !item.existing && !item.imported).map(item => item.id)
  );
}

function renderImportModal() {
  const job = state.importJob;
  const running = !job || ['starting', 'running'].includes(job.status);
  const busy = state.importBusy;
  const candidates = Array.isArray(job?.candidates) ? job.candidates : [];
  const selection = state.importSelection instanceof Set ? state.importSelection : new Set();
  const visible = candidates.filter(item => item.kind !== 'fuzzy' || state.importShowLow || item.confidence !== 'low');
  const lowCount = candidates.filter(item => item.kind === 'fuzzy' && item.confidence === 'low').length;
  const total = Number(job?.total) || 0;
  const done = Number(job?.done) || 0;
  const percent = total ? Math.min(100, Math.round(done / total * 100)) : 0;
  const progressClass = total ? '' : 'is-indeterminate';
  const rows = visible.map(candidate => {
    const disabled = busy || candidate.imported || candidate.existing;
    const checked = !disabled && selection.has(candidate.id);
    const stateText = importStatusText(candidate);
    const stateClass = candidate.imported || candidate.existing ? 'muted' : (!candidate.hasEntry || candidate.confidence === 'low') ? 'warn' : 'ok';
    return `<label class="import-row ${checked ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}">
      <input type="checkbox" data-import-id="${esc(candidate.id)}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
      <span class="import-row-name"><b>${esc(candidate.name)}</b><small>${esc(candidate.signals?.join(' · ') || '仅按目录名判断')}</small></span>
      <span class="import-row-path" title="${esc(candidate.path)}">${esc(candidate.path)}</span>
      <span class="import-row-state ${stateClass}">${stateText}</span>
    </label>`;
  }).join('');
  const selectable = visible.filter(item => !busy && !item.imported && !item.existing);
  const allSelected = selectable.length > 0 && selectable.every(item => selection.has(item.id));
  const summary = state.importSummary;
  const checkedGames = Number(job?.checkedGames) || 0;
  const missingFolders = Number(job?.missingFolders) || 0;
  const missingEntries = Number(job?.missingEntries) || 0;
  return `<div class="modal-layer">
    <div class="modal-backdrop" data-action="${running ? 'import-cancel' : 'import-close'}"></div>
    <div class="modal import-modal" role="dialog" aria-modal="true">
      <div class="import-modal-head">
        <div><span class="import-eyebrow">IMPORT REVIEW</span><h2>${esc(state.importTitle || '导入游戏')}</h2></div>
        ${!running && !busy ? `<button class="icon-btn" type="button" data-action="import-close" title="关闭">${icon('x')}</button>` : ''}
      </div>
      ${running ? `<div class="import-progress-body">
        <div class="import-spinner">${icon('refresh', 'spin')}</div>
        <p>${job?.status === 'starting' ? '正在准备扫描…' : '正在扫描，请稍候…'}</p>
        <div class="import-progress ${progressClass}"><i style="width:${percent}%"></i></div>
        <div class="import-progress-meta"><span>${total ? `${done} / ${total}` : `已发现 ${candidates.length} 个候选`}</span><span>${esc(job?.current || '')}</span></div>
        <button class="btn btn-ghost btn-sm" type="button" data-action="import-cancel">取消扫描</button>
      </div>` : busy ? `<div class="import-progress-body"><div class="import-spinner">${icon('refresh', 'spin')}</div><p>正在加入游戏库…</p><div class="import-progress is-indeterminate"><i></i></div></div>` : `
        ${summary ? `<div class="import-success">${icon('check')}已导入 ${summary.created || 0} 个；${summary.pending || 0} 个会进入待修复。${summary.enriching ? ' AI 补全已在后台开始。' : ''}</div>` : ''}
        <p class="import-lead">扫描结果不会自动入库。勾选后确认导入，未勾选的内容会被丢弃。</p>
        ${job?.status === 'done' && job?.mode === 'clear' ? (checkedGames ? `<div class="import-check ${missingFolders ? 'is-warning' : ''}">${icon(missingFolders ? 'alert' : 'check')}已检查 ${checkedGames} 个已入库游戏${missingFolders ? `，${missingFolders} 个文件夹已失效` : '，文件夹均存在'}${missingEntries ? `，${missingEntries} 个启动入口失效` : ''}。</div>` : `<div class="import-check">${icon('check')}没有已入库游戏需要检查。</div>`) : ''}
        ${job?.status === 'error' ? `<div class="acq3-fast-error">${esc(job.error || '')}</div>` : ''}
        <div class="import-table-head"><span>游戏名</span><span>目录</span><span>状态</span></div>
        <div class="import-rows">${rows || `<div class="acq3-empty-inline">${checkedGames ? '没有发现新的可导入目录。' : '没有发现可导入的目录。'}</div>`}</div>
        <div class="import-modal-foot">
          <div class="import-foot-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-action="import-select-all">${allSelected ? '取消全选' : '全选可导入'}</button>
            ${lowCount ? `<button class="btn btn-ghost btn-sm" type="button" data-action="import-toggle-low">${state.importShowLow ? '隐藏低置信' : `显示低置信 ${lowCount}`}</button>` : ''}
          </div>
          <div class="import-foot-actions">
            <span class="import-selected-count">已选 ${selection.size} 个</span>
            <button class="btn btn-ghost" type="button" data-action="import-close">${summary ? '关闭' : '放弃'}</button>
            <button class="btn btn-primary" id="importConfirmBtn" type="button" data-action="import-confirm" ${selection.size ? '' : 'disabled'}>导入选中 ${selection.size} 个</button>
          </div>
        </div>
      `}
    </div>
  </div>`;
}

function stopImportPolling() {
  if (state.importTimer) clearInterval(state.importTimer);
  state.importTimer = null;
}

function startImportPolling() {
  stopImportPolling();
  state.importTimer = setInterval(async () => {
    try {
      const data = await api('/api/fast-scan');
      if (!state.modal || state.modal.type !== 'import') { stopImportPolling(); return; }
      state.importJob = data.scan || state.importJob;
      if (state.importJob?.status !== 'running') {
        stopImportPolling();
        ensureImportSelection(state.importJob);
        renderModal();
        if (state.importJob?.status === 'error') toast(state.importJob.error || '扫描失败', 'error');
        else if (state.importJob?.status === 'done') maybeEnrichAfterRefresh().catch(() => {});
      } else {
        renderModal();
      }
    } catch {
      stopImportPolling();
    }
  }, 500);
}

async function startImportPreview({ mode, path = '', roots = null, title = '导入游戏', fillAfter = false } = {}) {
  stopImportPolling();
  state.importJob = { id: '', status: 'starting', mode, current: '', total: 0, done: 0, candidates: [] };
  state.importTitle = title;
  state.importSelection = new Set();
  state.importJobId = '';
  state.importShowLow = false;
  state.importSummary = null;
  state.importBusy = false;
  state.refreshFillPending = !!fillAfter;
  state.modal = { type: 'import', data: {} };
  renderModal();
  try {
    const body = { mode };
    if (path) body.path = path;
    if (Array.isArray(roots) && roots.length) body.roots = roots;
    const result = await api('/api/fast-scan', { method: 'POST', body });
    state.importJob = result.scan || state.importJob;
    renderModal();
    startImportPolling();
  } catch (error) {
    state.importJob = { ...(state.importJob || {}), status: 'error', error: error.message };
    renderModal();
    toast(error.message || '扫描启动失败', 'error');
  }
}

async function cancelImportFlow() {
  state.refreshFillPending = false;
  try {
    await api('/api/fast-scan/cancel', { method: 'POST', body: {} });
  } catch {
    // Closing the modal is still allowed when cancellation fails.
  }
  stopImportPolling();
  closeModal();
  toast('已取消导入扫描', 'info');
}

async function importChosenCandidates() {
  const selection = state.importSelection instanceof Set ? state.importSelection : new Set();
  if (!selection.size || state.importBusy) return;
  state.importBusy = true;
  renderModal();
  try {
    const result = await api('/api/fast-scan/import', { method: 'POST', body: { ids: [...selection] } });
    const created = Array.isArray(result.created) ? result.created : [];
    const pending = (result.scan?.candidates || []).filter(item => selection.has(item.id) && !item.hasEntry).length;
    state.importJob = result.scan || state.importJob;
    state.importSelection = new Set();
    state.importSummary = { created: created.length, pending, enriching: !!result.enriching };
    await refreshState({ silent: true });
    renderChrome();
    renderView();
    state.importBusy = false;
    renderModal();
    toast(`已导入 ${created.length} 个游戏${pending ? `，${pending} 个进入待修复` : ''}${result.enriching ? '，AI 补全已开始' : ''}`, 'success', 5200);
    if (result.enriching && result.aiJobId) openAiJobWindow(result.aiJobId, created.length);
    if (result.enriching) {
      setTimeout(() => refreshState({ silent: true }).then(() => { if (state.tab === 'acquisition') renderView(); }).catch(() => {}), 6000);
      setTimeout(() => refreshState({ silent: true }).then(() => { if (state.tab === 'acquisition') renderView(); }).catch(() => {}), 16000);
    }
  } catch (error) {
    state.importBusy = false;
    renderModal();
    toast(error.message || '导入失败', 'error');
  }
}

function stopAiJobPolling() {
  if (state.aiJobTimer) clearInterval(state.aiJobTimer);
  state.aiJobTimer = null;
}

function closeAiJobWindow() {
  stopAiJobPolling();
  if (state.aiJobHideTimer) clearTimeout(state.aiJobHideTimer);
  state.aiJobHideTimer = null;
  state.aiJobWindow = null;
  const root = document.getElementById('aiJobRoot');
  if (root) root.innerHTML = '';
}

function renderAiJobWindow() {
  const job = state.aiJobWindow;
  let root = document.getElementById('aiJobRoot');
  if (!root) {
    root = document.createElement('div');
    root.id = 'aiJobRoot';
    document.body.appendChild(root);
  }
  if (!job) { root.innerHTML = ''; return; }
  const running = job.status === 'running';
  const failed = job.status === 'error';
  const total = Number(job.total) || 0;
  const done = Number(job.done) || 0;
  const percent = total ? Math.min(100, Math.round(done / total * 100)) : (running ? 6 : 100);
  const latest = (job.logs || []).slice(-2).reverse();
  root.innerHTML = `<div class="ai-job ${running ? 'is-running' : failed ? 'is-error' : 'is-done'}">
    <div class="ai-job-head">
      <span class="ai-job-icon">${icon(running ? 'sparkles' : failed ? 'alert' : 'check')}</span>
      <div><b>${running ? 'AI 补全中' : failed ? 'AI 补全失败' : 'AI 补全完成'}</b><small>${job.names?.length ? esc(job.names.slice(0, 2).join('、')) + (job.names.length > 2 ? ' 等' : '') : ''}</small></div>
      <button class="ai-job-close" type="button" data-action="ai-job-close" title="关闭">${icon('x')}</button>
    </div>
    <div class="ai-job-progress"><i style="width:${percent}%"></i></div>
    <div class="ai-job-meta"><span>${done} / ${total || '?'}</span><span>${running ? '后台补全中…' : failed ? '需要检查设置或网络' : (job.failed ? `${job.failed} 个失败` : '全部成功')}</span></div>
    ${job.error ? `<p class="ai-job-error">${esc(job.error)}</p>` : ''}
    ${latest.length ? `<div class="ai-job-log">${latest.map(line => `<span class="${esc(line.type || '')}">${esc(line.m)}</span>`).join('')}</div>` : ''}
  </div>`;
}

async function pollAiJob() {
  const current = state.aiJobWindow;
  if (!current || !current.id) { stopAiJobPolling(); return; }
  try {
    const data = await api('/api/ai-jobs/' + encodeURIComponent(current.id));
    if (!state.aiJobWindow || state.aiJobWindow.id !== current.id) return;
    state.aiJobWindow = { ...current, ...(data.job || {}) };
    renderAiJobWindow();
    if (state.aiJobWindow.status !== 'running') {
      stopAiJobPolling();
      await refreshState({ silent: true });
      renderChrome();
      if (state.tab === 'acquisition') renderView();
      else if (!state.pageGameId) renderView();
      if (state.aiJobWindow.status === 'done') scheduleAiJobAutoClose();
    }
  } catch (error) {
    if (!state.aiJobWindow || state.aiJobWindow.id !== current.id) return;
    state.aiJobWindow = { ...current, status: 'error', error: error.message || '无法读取 AI 补全状态' };
    renderAiJobWindow();
    stopAiJobPolling();
  }
}

function scheduleAiJobAutoClose() {
  if (state.aiJobHideTimer) clearTimeout(state.aiJobHideTimer);
  state.aiJobHideTimer = setTimeout(() => {
    if (!state.aiJobWindow || state.aiJobWindow.status !== 'done') return;
    const card = document.querySelector('#aiJobRoot .ai-job');
    if (card) card.classList.add('is-leaving');
    setTimeout(() => {
      if (state.aiJobWindow?.status === 'done') closeAiJobWindow();
    }, 280);
  }, 5000);
}
function openAiJobWindow(id, count) {
  if (!id) return;
  state.seenAiJobs.add(id);
  closeAiJobWindow();
  state.aiJobWindow = { id, status: 'running', total: count, done: 0, failed: 0, logs: [], names: [] };
  renderAiJobWindow();
  state.aiJobTimer = setInterval(pollAiJob, 900);
}
function toggleImportSelectAll() {
  const job = state.importJob;
  if (!job) return;
  const visible = (job.candidates || []).filter(item => item.kind !== 'fuzzy' || state.importShowLow || item.confidence !== 'low');
  const selectable = visible.filter(item => !item.imported && !item.existing);
  const selected = state.importSelection instanceof Set ? state.importSelection : new Set();
  const allSelected = selectable.length > 0 && selectable.every(item => selected.has(item.id));
  state.importSelection = new Set(allSelected ? [] : selectable.map(item => item.id));
  renderModal();
}
function renderModal() {
  const root = $('#modalRoot');
  if (!root) return;
  if (!state.modal) {
    closeModalDom();
    return;
  }
  let html = '';
  if (state.modal.type === 'settings') html = renderSettingsModal();
  else if (state.modal.type === 'onboarding') html = renderApiOnboardingModal();
  else if (state.modal.type === 'roots-onboarding') html = renderRootsOnboardingModal();
  else if (state.modal.type === 'add') html = renderAddModal();
  else if (state.modal.type === 'cover') html = renderCoverModal();
  else if (state.modal.type === 'collection-name') html = renderCollectionNameModal();
  else if (state.modal.type === 'collection-add') html = renderCollectionAddModal();
  else if (state.modal.type === 'confirm') html = renderConfirmModal();
  else if (state.modal.type === 'import') html = renderImportModal();
  if (!html) return;
  const wasOpen = state.modalOpen;
  root.innerHTML = html;
  state.modalOpen = true;
  document.body.classList.add('modal-open');
  if (state.modal.type === 'add') updateAddButtonState();
  requestAnimationFrame(() => {
    const layer = $('#modalRoot .modal-layer');
    if (layer) layer.classList.add('open');
  });
}

function renderConfirmModal() {
  const data = state.modal.data;
  const details = Array.isArray(data.details) ? data.details : [];
  const detailsHtml = details.length
    ? `<div class="confirm-conflicts">${details.map(item => `
        <div class="confirm-conflict">
          <b>${esc(item.name || '未命名游戏')}</b>
          <span>${esc((item.reasons || []).join(' · ') || '疑似重复')}</span>
        </div>`).join('')}</div>`
    : '';
  return `
    <div class="modal-layer">
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal narrow" role="alertdialog" aria-modal="true">
        <div class="modal-body" style="padding-top:26px">
          <div class="confirm-wrap ${data.danger ? 'is-danger' : ''}">
            <div class="confirm-icon">${icon('alert')}</div>
            <h2 class="modal-title" style="font-size:18px">${esc(data.title || '确认操作')}</h2>
            <p class="confirm-text">${esc(data.text || '')}</p>
            ${detailsHtml}
            <div class="confirm-actions">
              <button class="btn btn-ghost" type="button" data-action="confirm-no">取消</button>
              <button class="btn ${data.danger ? 'btn-danger' : 'btn-primary'}" type="button" data-action="confirm-yes">${esc(data.confirmText || '确认')}</button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

function closeModalDom() {
  const layer = $('#modalRoot .modal-layer');
  if (layer) layer.classList.remove('open');
  state.modalOpen = false;
  document.body.classList.remove('modal-open');
  setTimeout(() => {
    if (!state.modal) $('#modalRoot').innerHTML = '';
  }, 240);
}

function closeModal() {
  if (state.modal && state.modal.type === 'roots-onboarding') {
    useDefaultRootOnboarding();
    return;
  }
  if (state.modal && state.modal.type === 'confirm') {
    resolveConfirm(false);
    return;
  }
  if (state.modal && state.modal.type === 'import') {
    stopImportPolling();
    if (state.importJob?.status === 'running') {
      api('/api/fast-scan/cancel', { method: 'POST', body: {} }).catch(() => {});
    }
  }
  state.modal = null;
  renderModal();
}

function confirmDialog({ title, text, confirmText, danger = false, details = null }) {
  return new Promise(resolve => {
    state.modal = { type: 'confirm', data: { title, text, confirmText, danger, details, resolve } };
    renderModal();
  });
}

function resolveConfirm(value) {
  const modal = state.modal;
  if (!modal || modal.type !== 'confirm') return;
  const resolve = modal.data.resolve;
  state.modal = null;
  renderModal();
  if (resolve) resolve(value);
}

function openCollectionNameModal(mode, id = null) {
  const folder = id ? state.collections.find(f => f.id === id) : null;
  state.modal = {
    type: 'collection-name',
    data: {
      mode,
      id,
      name: mode === 'rename' && folder ? folder.name : '',
      saving: false,
      error: null
    }
  };
  renderModal();
  setTimeout(() => $('#collectionNameInput')?.focus(), 30);
}

function renderCollectionNameModal() {
  const data = state.modal.data;
  const create = data.mode === 'create';
  const disabled = data.saving || !String(data.name || '').trim();
  return `
    <div class="modal-layer${state.modalOpen ? ' open' : ''}">
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal narrow" role="dialog" aria-modal="true" aria-label="${create ? '新建收藏夹' : '重命名收藏夹'}">
        <div class="modal-head">
          <div>
            <div class="modal-eyebrow">COLLECTION</div>
            <h2 class="modal-title">${create ? '新建收藏夹' : '重命名收藏夹'}</h2>
            <div class="modal-sub">收藏夹只影响星见里的归类，不会移动硬盘上的文件。</div>
          </div>
          <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>收藏夹名称</label>
            <input class="input" id="collectionNameInput" data-collection-field="name" maxlength="30" value="${esc(data.name)}" placeholder="例如：待玩 / 已通关 / 系列收藏">
          </div>
          <div class="settings-note">默认可用的「我的收藏」不能删除；普通收藏星标会进入那里。</div>
          ${data.error ? `<div class="entry-empty" style="margin-top:12px">${esc(data.error)}</div>` : ''}
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-primary" id="collectionNameSubmit" type="button" data-action="collection-name-submit" ${disabled ? 'disabled' : ''}>${data.saving ? icon('refresh', 'spin') : icon('check')}${data.saving ? '保存中…' : '保存'}</button>
        </div>
      </div>
    </div>`;
}

function updateCollectionNameSubmit() {
  const data = state.modal && state.modal.data;
  const button = $('#collectionNameSubmit');
  if (!data || !button) return;
  button.disabled = data.saving || !String(data.name || '').trim();
}

async function submitCollectionName() {
  const data = state.modal && state.modal.data;
  if (!data || data.saving) return;
  const name = String(data.name || '').trim();
  if (!name) return;
  data.saving = true;
  data.error = null;
  renderModal();
  try {
    const create = data.mode === 'create';
    const result = await api(create ? '/api/collections' : '/api/collections/' + encodeURIComponent(data.id), {
      method: create ? 'POST' : 'PATCH',
      body: { name }
    });
    state.collections = result.collections.folders;
    state.modal = null;
    if (create && result.collection) {
      state.tab = 'favorites';
      syncSortForPage('favorites');
      state.collectionId = result.collection.id;
      state.pageGameId = null;
    }
    renderModal();
    renderChrome();
    renderView();
    toast(create ? '已新建收藏夹' : '收藏夹已重命名', 'success');
  } catch (err) {
    data.saving = false;
    data.error = err.message;
    renderModal();
  }
}

function openCollectionAddModal(id) {
  const folder = state.collections.find(f => f.id === id);
  if (!folder) return;
  state.modal = {
    type: 'collection-add',
    data: { collectionId: id, query: '', selected: new Set(), saving: false }
  };
  renderModal();
  setTimeout(() => $('#collectionGameSearch')?.focus(), 30);
}

function renderCollectionAddModal() {
  const data = state.modal.data;
  const folder = state.collections.find(f => f.id === data.collectionId);
  if (!folder) return '';
  const existing = new Set(folder.gameIds);
  const query = String(data.query || '').trim().toLowerCase();
  const games = state.games.filter(game => {
    if (existing.has(game.id)) return false;
    if (!query) return true;
    return [game.name, game.originalTitle, game.folderName, (game.tags || []).join(' ')].join(' ').toLowerCase().includes(query);
  });
  const rows = games.length
    ? games.map((game, index) => {
        const checked = data.selected.has(game.id);
        return `<button class="picker-row ${checked ? 'checked' : ''}" type="button" data-action="collection-pick-toggle" data-id="${esc(game.id)}">
          <span class="picker-cover">${coverMarkup(game, index)}</span>
          <span class="picker-info"><strong>${esc(game.name)}</strong><small>${esc(game.originalTitle || game.folderName)}</small></span>
          <span class="picker-check">${checked ? icon('check') : ''}</span>
        </button>`;
      }).join('')
    : `<div class="entry-empty">${query ? '没有匹配的游戏' : '所有游戏都已经在这个收藏夹里了'}</div>`;
  return `
    <div class="modal-layer${state.modalOpen ? ' open' : ''}">
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal wide" role="dialog" aria-modal="true" aria-label="添加游戏到收藏夹">
        <div class="modal-head">
          <div>
            <div class="modal-eyebrow">ADD TO COLLECTION</div>
            <h2 class="modal-title">添加到「${esc(folder.name)}」</h2>
            <div class="modal-sub">只能添加库里已有的游戏；添加不会改变星标收藏。</div>
          </div>
          <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
        </div>
        <div class="modal-body">
          <div class="input-row" style="margin-bottom:12px">
            <input class="input" id="collectionGameSearch" value="${esc(data.query)}" placeholder="搜索游戏名称、原名或标签…">
            <span class="settings-note" id="collectionPickCount" style="margin:0;white-space:nowrap">已选 ${data.selected.size} 部</span>
          </div>
          <div class="picker-list">${rows}</div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-primary" id="collectionAddSubmit" type="button" data-action="collection-add-submit" ${data.saving || !data.selected.size ? 'disabled' : ''}>${data.saving ? icon('refresh', 'spin') : icon('plus')}${data.saving ? '添加中…' : '添加选中的游戏'}</button>
        </div>
      </div>
    </div>`;
}

function toggleCollectionPick(gameId) {
  const data = state.modal && state.modal.type === 'collection-add' ? state.modal.data : null;
  if (!data) return;
  if (data.selected.has(gameId)) data.selected.delete(gameId);
  else data.selected.add(gameId);
  const row = $$('#modalRoot .picker-row').find(el => el.dataset.id === gameId);
  if (row) {
    row.classList.toggle('checked', data.selected.has(gameId));
    const check = row.querySelector('.picker-check');
    if (check) check.innerHTML = data.selected.has(gameId) ? icon('check') : '';
  }
  const count = $('#collectionPickCount');
  if (count) count.textContent = '已选 ' + data.selected.size + ' 部';
  const submit = $('#collectionAddSubmit');
  if (submit) submit.disabled = data.saving || !data.selected.size;
}

async function submitCollectionAdd() {
  const data = state.modal && state.modal.type === 'collection-add' ? state.modal.data : null;
  if (!data || data.saving) return;
  const folder = state.collections.find(f => f.id === data.collectionId);
  const ids = [...data.selected];
  if (!folder || !ids.length) return;
  data.saving = true;
  renderModal();
  try {
    const result = await api('/api/collections/' + encodeURIComponent(folder.id) + '/games', {
      method: 'POST',
      body: { gameIds: ids }
    });
    state.collections = result.collections.folders;
    if (folder.system) {
      for (const id of ids) {
        const game = state.games.find(g => g.id === id);
        if (game) game.favorite = true;
      }
    }
    state.modal = null;
    renderModal();
    renderChrome();
    renderView();
    toast('已添加 ' + ids.length + ' 部游戏', 'success');
  } catch (err) {
    data.saving = false;
    renderModal();
    toast(err.message, 'error');
  }
}

async function removeFromCollection(gameId, collectionId) {
  const folder = state.collections.find(f => f.id === collectionId);
  if (!folder) return;
  try {
    const result = await api('/api/collections/' + encodeURIComponent(collectionId) + '/games/' + encodeURIComponent(gameId), { method: 'DELETE' });
    state.collections = result.collections.folders;
    if (folder.system) {
      const game = state.games.find(g => g.id === gameId);
      if (game) game.favorite = false;
    }
    renderChrome();
    renderView();
    toast('已从「' + folder.name + '」移出', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteCollection(id) {
  const folder = state.collections.find(f => f.id === id);
  if (!folder || folder.system) return;
  const ok = await confirmDialog({
    title: '删除收藏夹「' + folder.name + '」？',
    text: '只删除收藏夹分类，不会删除游戏本身，也不会影响星标收藏。',
    confirmText: '删除收藏夹',
    danger: true
  });
  if (!ok) return;
  try {
    const result = await api('/api/collections/' + encodeURIComponent(id), { method: 'DELETE' });
    state.collections = result.collections.folders;
    if (state.collectionId === id) state.collectionId = null;
    renderChrome();
    renderView();
    toast('收藏夹已删除', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---------------------------------------------------------------------------
// 提示
// ---------------------------------------------------------------------------

function toast(message, type = 'info', duration = 3800) {
  const root = $('#toastRoot');
  if (!root) return;
  while (root.children.length >= 4) root.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.innerHTML = '<i class="dot"></i><span class="msg"></span>';
  $('.msg', el).textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 320);
  }, duration);
}

// ---------------------------------------------------------------------------
// 事件
// ---------------------------------------------------------------------------

function bindEvents() {
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('input', onDocumentInput);
  document.addEventListener('change', onDocumentChange);
  document.addEventListener('focusin', event => {
    if (event.target instanceof HTMLInputElement && event.target.classList.contains('pager-input')) event.target.select();
  });
  document.addEventListener('focusout', event => {
    if (!(event.target instanceof HTMLInputElement) || !event.target.classList.contains('pager-input')) return;
    const input = event.target;
    setTimeout(() => {
      if (!document.contains(input)) return;
      const box = input.closest('.pager-count');
      if (!box || box.classList.contains('is-editing') === false) return;
      box.classList.remove('is-editing');
      input.hidden = true;
    }, 0);
  });
  document.addEventListener('keydown', onDocumentKeydown);
  if (window.chrome?.webview?.addEventListener) {
    window.chrome.webview.addEventListener('message', event => {
      const message = event.data;
      if (!message || message.type !== 'hoshimi-host') return;
      if (message.action === 'toggle-sidebar') {
        toggleUserSidebar();
      }
    });
  }
  document.addEventListener('toggle', event => {
    const details = event.target;
    if (!(details instanceof HTMLDetailsElement)) return;
    const taskId = details.dataset.taskId;
    if (!taskId) return;
    if (details.classList.contains('download-routes')) {
      if (details.open) state.openDownloadRoutes.add(taskId);
      else state.openDownloadRoutes.delete(taskId);
      writeStringSet(TASK_ROUTES_KEY, state.openDownloadRoutes);
    } else if (details.classList.contains('task-log-details')) {
      if (details.open) state.openTaskLogs.add(taskId);
      else state.openTaskLogs.delete(taskId);
      writeStringSet(TASK_LOGS_KEY, state.openTaskLogs);
    }
  }, true);

  document.addEventListener('scroll', event => {
    const list = event.target;
    if (!(list instanceof Element) || !list.classList.contains('download-route-list')) return;
    const taskId = list.closest('.download-routes')?.dataset.taskId;
    if (taskId) state.downloadRouteScrolls.set(taskId, list.scrollTop);
  }, true);
  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerout', onPointerOut, { passive: true });
  document.addEventListener('contextmenu', onContextMenu);
  const main = $('.main');
  if (main) main.addEventListener('scroll', closeMenu, { passive: true });
  window.addEventListener('resize', closeMenu);
  window.addEventListener('blur', closeMenu);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu();
  });
}

function onDocumentClick(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const actionEl = target.closest('[data-action]');
  if (!target.closest('.menu') && actionEl?.dataset.action !== 'sort-menu') closeMenu();

  if (actionEl) {
    const action = actionEl.dataset.action;
    if (!action) {
      const tabEl = target.closest('[data-tab]');
      if (tabEl) setTab(tabEl.dataset.tab);
      return;
    }
    event.preventDefault();
    handleAction(action, actionEl, event).catch(err => toast(err.message || '操作失败', 'error'));
    return;
  }

  const tabEl = target.closest('[data-tab]');
  if (tabEl) {
    setTab(tabEl.dataset.tab);
    return;
  }
  const viewEl = target.closest('[data-view]');
  if (viewEl) {
    setView(viewEl.dataset.view);
    return;
  }
  if (target.closest('.search')) {
    const input = $('#searchInput');
    if (input) input.focus();
  }
}

async function handleAction(action, el, event) {
  switch (action) {
    case 'toggle-theme':
      toggleTheme();
      break;
    case 'scan':
      await startImportPreview({ mode: 'clear', title: '刷新主库（清晰扫描）', fillAfter: true });
      break;
    case 'open-add':
      closeMenu();
      openAcquisitionPage();
      break;
    case 'acq-add-root':
      await addAcqRoot();
      break;
    case 'acq-remove-root':
      await removeAcqRoot(el.dataset.path);
      break;
    case 'acq-browse-local':
      await browseAcqLocal();
      break;
    case 'acq-add-local':
      await addAcqLocal();
      break;
    case 'acq-browse-target':
      await browseAcqTarget();
      break;
    case 'acq-url-add':
      addAcqUrlRow(Number(el.dataset.index));
      break;
    case 'acq-url-mirror':
      toggleAcqMirrors(Number(el.dataset.index));
      break;
    case 'acq-url-remove':
      removeAcqUrlRow(Number(el.dataset.index));
      break;
    case 'acq-browse-scan-dir':
      await browseAcqScanDir();
      break;
    case 'acq-fast-scan-dir':
      await startImportPreview({ mode: 'preview', path: state.acqScanPath, title: '扫描目录（严格）' });
      break;
    case 'acq-fast-scan-library':
      await startImportPreview({ mode: 'clear', title: '刷新主库（清晰扫描）', fillAfter: true });
      break;
    case 'acq-fast-select-all':
      toggleFastScanSelectAll();
      break;
    case 'acq-fast-toggle-low':
      state.fastScanShowLow = !state.fastScanShowLow;
      renderView();
      break;
    case 'acq-fast-import':
      await importFastScanSelection();
      break;
    case 'acq-fast-cancel':
      await cancelFastScan();
      break;
    case 'acq-toggle-task':
      {
        const id = String(el.dataset.id || '');
        if (!id) break;
        const task = state.downloads.find(item => String(item.id) === id);
        if (!task) break;
        const map = state.taskCollapsed instanceof Map ? state.taskCollapsed : new Map();
        map.set(id, !isTaskCollapsed(task));
        state.taskCollapsed = map;
        writeTaskCollapseState();
        updateAcqTaskList();
      }
      break;
    case 'game-page-first':
      state.listPage = 1;
      renderView();
      document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'game-page-last':
      state.listPage = 9999;
      renderView();
      document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'pager-edit':
      startPagerEdit(el);
      break;
    case 'game-page-prev':
      state.listPage = Math.max(1, (Number(state.listPage) || 1) - 1);
      renderView();
      document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'game-page-next':
      state.listPage = (Number(state.listPage) || 1) + 1;
      renderView();
      document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'task-page-first':
      state.acqTaskPage = 1;
      updateAcqTaskList();
      break;
    case 'task-page-last':
      state.acqTaskPage = 9999;
      updateAcqTaskList();
      break;
    case 'task-page-prev':
      state.acqTaskPage = Math.max(1, (Number(state.acqTaskPage) || 1) - 1);
      updateAcqTaskList();
      break;
    case 'task-page-next':
      state.acqTaskPage = (Number(state.acqTaskPage) || 1) + 1;
      updateAcqTaskList();
      break;
    case 'acq-mode':
      state.acqMode = ['local', 'download', 'library'].includes(el.dataset.mode) ? el.dataset.mode : 'local';
      renderView();
      if (state.acqMode === 'download') loadAcquisition();
      break;
    case 'acq-start-download':
      await startAcqRows();
      break;
    case 'acq-refresh-downloads':
      await refreshDownloadTasks();
      break;
    case 'acq-cancel':
      await downloadTaskAction(el.dataset.id, 'cancel');
      break;
    case 'acq-pause':
      await downloadTaskAction(el.dataset.id, 'pause');
      break;
    case 'acq-resume':
      await downloadTaskAction(el.dataset.id, 'resume');
      break;
    case 'acq-retry':
      await downloadTaskAction(el.dataset.id, 'retry');
      break;
    case 'acq-retry-extract':
      await retryExtractWithPassword(el.dataset.id);
      break;
    case 'acq-resolve-overwrite':
      await downloadTaskAction(el.dataset.id, 'resolve', true);
      break;
    case 'acq-resolve-keep':
      await downloadTaskAction(el.dataset.id, 'resolve', false);
      break;
    case 'acq-open-task':
      await openDownloadTask(el.dataset.id);
      break;
    case 'acq-delete-task':
      await deleteDownloadTask(el.dataset.id);
      break;
    case 'toggle-sidebar':
      toggleUserSidebar();
      break;
    case 'open-settings':
      closeMenu();
      openSettings();
      break;
    case 'sort-menu':
      event.stopPropagation();
      openSortMenu(el);
      break;
    case 'set-sort':
      setSortForCurrentPage(el.dataset.sort);
      closeMenu();
      renderChrome();
      renderView();
      break;
    case 'set-sort-direction':
      setSortDirectionForCurrentPage(el.dataset.direction);
      closeMenu();
      renderChrome();
      renderView();
      break;
    case 'set-recent-range':
      await setRecentRange(el.dataset.range);
      break;
    case 'open':
      closeMenu();
      openGame(el.dataset.id);
      break;
    case 'open-page':
      closeMenu();
      openGamePage(el.dataset.id);
      break;
    case 'edit-drawer':
      openDrawer(el.dataset.id);
      break;
    case 'open-cover-editor':
      closeMenu();
      openCoverEditor(el.dataset.id);
      break;
    case 'close-cover-drawer':
      closeCoverDrawerForce();
      break;
    case 'cover-search':
      await searchCoverCandidates(el.dataset.id);
      break;
    case 'cover-activate':
      await activateCoverOption(el.dataset.id, el.dataset.opt);
      break;
    case 'cover-delete':
      await deleteCoverOption(el.dataset.id, el.dataset.opt);
      break;
    case 'page-back':
      closeGamePage();
      break;
    case 'home':
      await goHome();
      break;
    case 'launch':
      closeMenu();
      await launchGame(el.dataset.id);
      break;
    case 'launch-drawer':
      await launchGame(el.dataset.id, { fromDrawer: true });
      break;
    case 'toggle-fav':
      closeMenu();
      await toggleFavorite(el.dataset.id);
      break;
    case 'close-drawer':
      await tryCloseDrawer();
      break;
    case 'save-drawer':
      await saveDrawer();
      break;
    case 'enrich':
      closeMenu();
      await enrichGame(el.dataset.id);
      break;
    case 'enrich-missing':
      closeMenu();
      await enrichGameMissing(el.dataset.id);
      break;
    case 'batch-enrich-missing':
      closeMenu();
      await batchEnrichMissing();
      break;
    case 'redetect':
      closeMenu();
      await redetectGame(el.dataset.id);
      break;
    case 'delete-game':
      closeMenu();
      await deleteGame(el.dataset.id);
      break;
    case 'open-folder': {
      closeMenu();
      try { await api('/api/games/' + el.dataset.id + '/open', { method: 'POST' }); }
      catch (err) { toast(err.message, 'error'); }
      break;
    }
    case 'reveal': {
      closeMenu();
      try { await api('/api/games/' + el.dataset.id + '/reveal', { method: 'POST' }); }
      catch (err) { toast(err.message, 'error'); }
      break;
    }
    case 'pick-entry': {
      const path = el.getAttribute('data-entry') || '';
      state.draft.entry = path;
      $$('#drawerRoot .entry-row').forEach(row => row.classList.toggle('selected', row.getAttribute('data-entry') === path));
      markDirty();
      break;
    }
    case 'set-age-rating': {
      if (!state.draft) break;
      const value = el.getAttribute('data-value') || '';
      state.draft.ageRating = AGE_RATINGS.includes(value) ? value : '';
      $$('#drawerRoot .age-rating-option').forEach((button) => {
        const active = (button.getAttribute('data-value') || '') === state.draft.ageRating;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      markDirty();
      break;
    }
    case 'toggle-admin': {
      state.draft.runAsAdmin = !state.draft.runAsAdmin;
      el.classList.toggle('on', state.draft.runAsAdmin);
      markDirty();
      break;
    }
    case 'browse-entry':
      await browseEntry();
      break;
    case 'cover-modal':
      closeMenu();
      await openCoverModal(el.dataset.id);
      break;
    case 'find-cover':
      closeMenu();
      await findOnlineCover(el.dataset.id);
      break;
    case 'pick-cover':
      await setCover(el.dataset.rel, { rel: true });
      break;
    case 'cover-upload':
      if (state.coverDrawerId) await uploadCoverToLibrary(el.dataset.id || state.coverDrawerId);
      else await uploadCover();
      break;
    case 'cover-reset':
      await resetCover();
      break;
    case 'pick-cover-current':
      break;
    case 'settings-tab':
      if (state.modal && state.modal.type === 'settings') {
        state.modal.data.tab = el.dataset.tab || 'library';
        renderModal();
      }
      break;
    case 'settings-choose-root':
      await chooseRoot();
      break;
    case 'settings-toggle-key':
      state.modal.data.showKey = !state.modal.data.showKey;
      renderModal();
      break;
    case 'settings-clear-key':
      state.modal.data.key = '';
      state.modal.data.hasKey = false;
      state.modal.data.clearKey = true;
      renderModal();
      break;
    case 'settings-toggle-auto':
      state.modal.data.autoEnrich = !state.modal.data.autoEnrich;
      renderModal();
      break;
    case 'settings-reset-cover':
      state.modal.data.coverSearchPrompt = COVER_DEFAULT_PROMPT;
      state.modal.data.coverSources = COVER_DEFAULT_SOURCES.join('\n');
      renderModal();
      break;
    case 'settings-clear-tavily':
      state.modal.data.tavilyKey = '';
      state.modal.data.hasTavilyKey = false;
      state.modal.data.clearTavilyKey = true;
      renderModal();
      break;
    case 'settings-test':
      await testSettings();
      break;
    case 'settings-save':
      await saveSettings();
      break;
    case 'roots-onboarding-pick':
      await pickRootsOnboarding();
      break;
    case 'roots-onboarding-default':
      await useDefaultRootOnboarding();
      break;
    case 'onboarding-save':
      await saveApiOnboarding();
      break;
    case 'onboarding-skip':
      skipApiOnboarding();
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'import-cancel':
      await cancelImportFlow();
      break;
    case 'import-close':
      stopImportPolling();
      closeModal();
      break;
    case 'import-select-all':
      toggleImportSelectAll();
      break;
    case 'import-toggle-low':
      state.importShowLow = !state.importShowLow;
      renderModal();
      break;
    case 'import-confirm':
      await importChosenCandidates();
      break;
    case 'ai-job-close':
      closeAiJobWindow();
      break;
    case 'confirm-yes':
      resolveConfirm(true);
      break;
    case 'confirm-no':
      resolveConfirm(false);
      break;
    case 'add-tab':
      state.modal.data.tab = el.dataset.tab;
      renderModal();
      break;
    case 'add-refresh':
      await loadAddFolders();
      break;
    case 'toggle-folder': {
      const data = state.modal.data;
      const path = el.getAttribute('data-path');
      if (!path) break;
      if (data.selected.has(path)) data.selected.delete(path);
      else data.selected.add(path);
      updateAddSelectionUi();
      break;
    }
    case 'add-select-all': {
      const data = state.modal.data;
      const addable = (data.folders || []).filter(f => !f.indexed);
      if (data.selected.size >= addable.length && addable.length) data.selected.clear();
      else addable.forEach(f => data.selected.add(f.path));
      renderModal();
      break;
    }
    case 'add-browse':
      try {
        const result = await api('/api/dialog/folder', { method: 'POST', body: { title: '选择游戏文件夹', initialDir: state.settings.root } });
        if (result.path) {
          state.modal.data.manual = result.path;
          renderModal();
        }
      } catch (err) { toast(err.message, 'error'); }
      break;
    case 'add-submit':
      await submitAdd();
      break;
    case 'open-collection':
      state.tab = 'favorites';
      syncSortForPage('favorites');
      state.collectionId = el.dataset.id || null;
      state.pageGameId = null;
      renderChrome();
      renderView();
      document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'back-collections':
      state.collectionId = null;
      renderChrome();
      renderView();
      document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'create-collection':
      openCollectionNameModal('create');
      break;
    case 'rename-collection':
      openCollectionNameModal('rename', el.dataset.id);
      break;
    case 'delete-collection':
      await deleteCollection(el.dataset.id);
      break;
    case 'collection-add':
      openCollectionAddModal(el.dataset.id || state.collectionId);
      break;
    case 'collection-pick-toggle':
      toggleCollectionPick(el.dataset.id);
      break;
    case 'collection-add-submit':
      await submitCollectionAdd();
      break;
    case 'collection-name-submit':
      await submitCollectionName();
      break;
    case 'remove-from-collection':
      await removeFromCollection(el.dataset.id, el.dataset.collectionId || state.collectionId);
      break;
    case 'hero-shuffle': {
      const pool = state.games.filter(g => g.folderExists && g.entryExists);
      if (pool.length < 2) break;
      const index = pool.findIndex(g => g.id === state.featuredId);
      const next = pool[(index + 1) % pool.length];
      state.featuredId = next.id;
      const root = $('#heroRoot');
      if (!root) {
        renderView();
        break;
      }
      root.classList.add('is-switching');
      setTimeout(() => {
        const liveRoot = $('#heroRoot');
        if (!liveRoot) return;
        liveRoot.innerHTML = renderHero(next);
        liveRoot.classList.remove('is-switching');
      }, 300);
      startHeroCarousel(getFiltered());
      break;
    }
    case 'clear-search':
      state.query = '';
      const search = $('#searchInput');
      if (search) search.value = '';
      renderChrome();
      renderView();
      break;
    case 'scan-cancel':
      await cancelScan();
      break;
    case 'scan-close':
      clearTimeout(state.scanHideTimer);
      state.scanJob = null;
      renderScanDock();
      renderChrome();
      break;
    case 'boot-retry':
      location.reload();
      break;
    default:
      break;
  }
}

const debouncedRenderView = debounce(() => renderView(), 110);

function onDocumentInput(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  if (target.id === 'searchInput') {
    state.query = target.value;
    debouncedRenderView();
    return;
  }

  if (target.id === 'acqLocalPath') {
    syncAcqLocalAction();
    return;
  }

  if (target.id === 'acqArchivePassword') {
    state.acqPassword = target.value;
    return;
  }

  if (target.dataset.onboardingField) {
    if (state.modal && state.modal.type === 'onboarding') {
      state.modal.data[target.dataset.onboardingField] = target.value;
      if (state.modal.data.error) {
        state.modal.data.error = '';
        const error = $('#modalRoot .onboarding-error');
        if (error) error.remove();
      }
    }
    return;
  }

  if (target.dataset.acqUrlIndex !== undefined) {
    ensureAcqRows();
    const row = state.acqLinkRows[Number(target.dataset.acqUrlIndex)];
    if (row) row.url = target.value;
    return;
  }

  if (target.dataset.acqMirrorIndex !== undefined) {
    ensureAcqRows();
    const row = state.acqLinkRows[Number(target.dataset.acqMirrorIndex)];
    if (row) row.mirrors = target.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    return;
  }

  if (target.closest('#drawerRoot') && target.dataset.field) {
    const field = target.dataset.field;
    if (state.draft) {
      state.draft[field] = target.value;
      markDirty();
      if (field === 'tagsText') {
        const line = $('#drawerRoot .tags-line');
        if (line) {
          const tags = parseTags(target.value);
          line.innerHTML = tags.length
            ? tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')
            : '<span class="section-hint">还没有标签</span>';
        }
      }
    }
    return;
  }

  if (state.modal && state.modal.type === 'settings' && target.dataset.settingsField) {
    const field = target.dataset.settingsField;
    const data = state.modal.data;
    if (field === 'key') {
      data.key = target.value;
      if (target.value) data.clearKey = false;
    } else {
      data[field] = target.value;
    }
    return;
  }

  if (state.modal && state.modal.type === 'add') {
    if (target.id === 'folderSearchInput') {
      state.modal.data.query = target.value;
      filterFolderRows(target.value);
      return;
    }
    if (target.dataset.addField === 'manual') {
      state.modal.data.manual = target.value;
      updateAddButtonState();
      return;
    }
  }

  if (state.modal && state.modal.type === 'collection-name' && target.dataset.collectionField === 'name') {
    state.modal.data.name = target.value;
    updateCollectionNameSubmit();
    return;
  }

  if (state.modal && state.modal.type === 'collection-add' && target.id === 'collectionGameSearch') {
    state.modal.data.query = target.value;
    filterPickerRows(target.value);
    return;
  }
}

function onDocumentChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.dataset.importId) {
    const id = String(target.dataset.importId);
    const selected = state.importSelection instanceof Set ? state.importSelection : new Set();
    if (target.checked) selected.add(id);
    else selected.delete(id);
    state.importSelection = selected;
    const row = target.closest('.import-row');
    if (row) row.classList.toggle('is-selected', target.checked);
    const button = document.querySelector('#importConfirmBtn');
    if (button) {
      button.disabled = !selected.size;
      button.textContent = `导入选中 ${selected.size} 个`;
    }
    const count = document.querySelector('.import-selected-count');
    if (count) count.textContent = `已选 ${selected.size} 个`;
    return;
  }
  if (target.id === 'acqAutoExtract') {
    const add = document.querySelector('#acqAutoAdd');
    if (add && !target.checked) add.checked = false;
    return;
  }
  if (target.id === 'acqAutoAdd' && target.checked) {
    const extract = document.querySelector('#acqAutoExtract');
    if (extract) extract.checked = true;
    return;
  }  if (target.dataset.pagerGo) {
    const kind = target.dataset.pagerGo;
    const max = Math.max(1, Number(target.dataset.pagerTotal || target.max) || 1);
    const raw = Number(target.value);
    const page = Number.isFinite(raw) ? Math.max(1, Math.min(max, Math.round(raw))) : 1;
    target.value = String(page);
    if (kind === 'game-page') {
      state.listPage = page;
      renderView();
      document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (kind === 'task-page') {
      state.acqTaskPage = page;
      updateAcqTaskList();
    }
    return;
  }
  if (target.dataset.scanId) {
    const id = target.dataset.scanId;
    const selected = state.fastScanSelection instanceof Set ? state.fastScanSelection : new Set();
    if (target.checked) selected.add(id);
    else selected.delete(id);
    state.fastScanSelection = selected;
    const row = target.closest('.acq3-review-item');
    if (row) row.classList.toggle('is-selected', target.checked);
    updateFastScanControls();
    return;
  }
  if (target.id === 'acqTargetSelect') {
    syncAcqTargetUi();
  }
}

function filterPickerRows(query) {
  const q = String(query || '').trim().toLowerCase();
  $$('#modalRoot .picker-row').forEach(row => {
    const hay = (row.textContent || '').toLowerCase();
    row.style.display = !q || hay.includes(q) ? '' : 'none';
  });
}

function filterFolderRows(query) {
  const q = String(query || '').trim().toLowerCase();
  $$('#modalRoot .folder-row').forEach(row => {
    const name = row.querySelector('.folder-name')?.textContent?.toLowerCase() || '';
    const path = row.querySelector('.folder-path')?.textContent?.toLowerCase() || '';
    row.style.display = !q || name.includes(q) || path.includes(q) ? '' : 'none';
  });
}

function onDocumentKeydown(event) {
  const target = event.target;
  const typing = target instanceof HTMLElement && (
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable
  );

  if (event.key === 'Enter' && target instanceof HTMLElement && target.classList.contains('pager-input')) {
    event.preventDefault();
    target.blur();
    return;
  }

  if (event.key === 'Escape' && target instanceof HTMLElement && target.id === 'searchInput' && state.query) {
    state.query = '';
    target.value = '';
    renderView();
    return;
  }

  if (event.key === 'Escape') {
    if (state.modal) {
      closeModal();
      event.preventDefault();
      return;
    }
    if (state.drawerId) {
      tryCloseDrawer();
      event.preventDefault();
      return;
    }
    if ($('#menuRoot')?.children.length) closeMenu();
    return;
  }

  if ((event.key === '/' && !typing) || (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey))) {
    event.preventDefault();
    const input = $('#searchInput');
    if (input) { input.focus(); input.select(); }
    return;
  }

  if ((event.key === 'Enter' || event.key === ' ') && !typing) {
    if (target instanceof Element && target.closest('button, a, input, textarea, select')) return;
    const card = target.closest?.('.game-card, .game-row');
    if (card) {
      event.preventDefault();
      openGame(card.dataset.id);
    }
  }
}

function onPointerMove(event) {
  if (window.matchMedia('(pointer: coarse)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const card = event.target instanceof Element ? event.target.closest('.game-card') : null;
  if (!card) return;
  const rect = card.getBoundingClientRect();
  const px = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  const py = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
  card.style.setProperty('--rx', ((0.5 - py) * 3.2).toFixed(2) + 'deg');
  card.style.setProperty('--ry', ((px - 0.5) * 3.2).toFixed(2) + 'deg');
}

function onPointerOut(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const card = target.closest('.game-card');
  if (!card) return;
  const related = event.relatedTarget;
  if (related instanceof Element && card.contains(related)) return;
  card.style.setProperty('--rx', '0deg');
  card.style.setProperty('--ry', '0deg');
}

function onContextMenu(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const card = target.closest('.game-card, .game-row');
  if (!card) return;
  const game = state.games.find(g => g.id === card.dataset.id);
  if (!game) return;
  event.preventDefault();
  closeMenu();
  openContextMenu(game, event);
}

// ---------------------------------------------------------------------------
// 基础切换
// ---------------------------------------------------------------------------

async function goHome() {
  closeMenu();
  if (state.drawerId) closeDrawerForce();
  const alreadyOnAll = state.tab === 'all' && !state.pageGameId;
  if (alreadyOnAll) {
    await refreshState({ silent: true });
    const main = $('.main');
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
    toast('已刷新全部游戏', 'success');
    return;
  }
  if (state.tab === 'acquisition') stopAcqPolling();
  libraryReturnState = null;
  state.tab = 'all';
  syncSortForPage('all');
  state.collectionId = null;
  state.pageGameId = null;
  if (location.hash && location.hash !== '#/' && location.hash !== '#') {
    history.replaceState({}, '', '#/');
  }
  renderChrome();
  renderView();
  const main = $('.main');
  if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
}

function setTab(tab) {
  const wasPage = !!state.pageGameId;
  if (wasPage) libraryReturnState = null;
  if (tab === 'favorites' && state.tab === 'favorites' && state.collectionId) {
    state.collectionId = null;
    state.pageGameId = null;
    renderChrome();
    renderView();
    return;
  }
  if (!TABS[tab] || (state.tab === tab && !wasPage)) return;
  if (tab !== 'acquisition' && !state.downloads.some(task => ['queued', 'probing', 'downloading', 'extracting', 'processing'].includes(task.status))) stopAcqPolling();
  state.tab = tab;
  syncSortForPage(tab);
  state.collectionId = null;
  state.pageGameId = null;
  if (wasPage && location.hash.startsWith('#game/')) history.replaceState({}, '', '#/');
  const main = $('.main');
  if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
  renderChrome();
  renderView();
  if (tab === 'acquisition') loadAcquisition();
}

function setView(view) {
  if (view !== 'grid' && view !== 'list') return;
  if (state.view === view) return;
  state.view = view;
  try { localStorage.setItem('hoshimi:view', view); } catch {}
  renderChrome();
  renderView();
}

async function setRecentRange(range) {
  if (!RECENT_RANGES[range] || range === currentRecentRange()) return;
  const previous = currentRecentRange();
  state.settings = { ...(state.settings || {}), recentPlayFilter: range };
  renderChrome();
  renderView();
  try {
    const result = await api('/api/settings', {
      method: 'POST',
      body: { recentPlayFilter: range }
    });
    state.settings = result.settings || state.settings;
    renderChrome();
  } catch (err) {
    state.settings = { ...(state.settings || {}), recentPlayFilter: previous };
    renderChrome();
    renderView();
    toast(err.message, 'error');
  }
}

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------

let lastUiErrorAt = 0;
function reportUiError(error) {
  console.error('[Hoshimi UI]', error);
  if (!state.booted || Date.now() - lastUiErrorAt < 5000) return;
  lastUiErrorAt = Date.now();
  const message = error && error.message ? error.message : String(error || '未知错误');
  toast('界面操作异常：' + String(message).slice(0, 140), 'error');
}
window.addEventListener('error', event => reportUiError(event.error || event.message));
window.addEventListener('unhandledrejection', event => {
  reportUiError(event.reason);
  event.preventDefault();
});

init();
