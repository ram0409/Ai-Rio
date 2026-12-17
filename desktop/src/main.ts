import {
  app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, Notification, powerMonitor, safeStorage, shell, Tray,
  type IpcMainInvokeEvent,
} from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ForegroundApp } from './foreground-app';
import { Tracker, type IdlePeriod, type Session } from './tracker';

const WEB_URL = (process.env.HEALTHMATE_WEB_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const API_URL = (process.env.HEALTHMATE_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const WEB_ORIGIN = new URL(WEB_URL).origin;

interface Settings {
  token?: string; // encrypted with the OS keychain
  monitoring: boolean;
  appTracking: boolean;
  /** Uploads waiting for the server to be reachable. */
  queue: ({ path: '/screen-time/session'; body: Session } | { path: '/screen-time/idle'; body: IdlePeriod })[];
}

let settings: Settings = { monitoring: false, appTracking: false, queue: [] };
let window: BrowserWindow | null = null;
let tray: Tray | null = null;
let socket: WebSocket | null = null;
let reconnect: NodeJS.Timeout | null = null;
let retryMs = 2000;
let quitting = false;

const file = () => path.join(app.getPath('userData'), 'settings.json');
const save = () => writeFileSync(file(), JSON.stringify(settings));
function load() {
  if (!existsSync(file())) return;
  try {
    settings = { ...settings, ...JSON.parse(readFileSync(file(), 'utf8')) };
  } catch {
    // A corrupt file means starting again with monitoring off.
  }
}

const token = () => (settings.token ? safeStorage.decryptString(Buffer.from(settings.token, 'base64')) : null);

/* ---------- monitoring ---------- */
const foreground = new ForegroundApp();
const tracker = new Tracker(
  (session) => enqueue({ path: '/screen-time/session', body: session }),
  (period) => enqueue({ path: '/screen-time/idle', body: period }),
);
let sampler: NodeJS.Timeout | null = null;
let uploader: NodeJS.Timeout | null = null;

const withoutApps = (session: Session): Session => (settings.appTracking ? session : { ...session, apps: [] });

function enqueue(item: Settings['queue'][number]) {
  settings.queue = [...settings.queue, item].slice(-500);
  save();
  void flush();
}

async function send(path: string, body: unknown): Promise<'sent' | 'retry' | 'drop'> {
  const bearer = token();
  if (!bearer) return 'retry';
  try {
    const response = await fetch(`${API_URL}/api/v1${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return 'sent';
    if (response.status === 401) {
      disconnect(); // the token was revoked
      return 'drop';
    }
    if (response.status === 403) {
      applyMonitoring(false, false); // consent was withdrawn in the account
      return 'drop';
    }
    return response.status >= 500 || response.status === 429 ? 'retry' : 'drop';
  } catch {
    return 'retry';
  }
}

let flushing = false;
async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    while (settings.queue.length) {
      const item = settings.queue[0]!;
      const result = await send(item.path, item.path === '/screen-time/session' ? withoutApps(item.body) : item.body);
      if (result === 'retry') break;
      settings.queue = settings.queue.filter((entry) => entry !== item);
      save();
    }
  } finally {
    flushing = false;
  }
}

async function upload() {
  await flush();
  const current = tracker.snapshot();
  if (current && current.activeSeconds > 0) await send('/screen-time/session', withoutApps(current));
}

function applyMonitoring(monitoring: boolean, appTracking: boolean) {
  settings.monitoring = monitoring;
  settings.appTracking = monitoring && appTracking;
  save();
  if (settings.appTracking) foreground.start();
  else foreground.stop();

  if (monitoring && !sampler) {
    sampler = setInterval(
      () => tracker.tick({ now: new Date(), idleSeconds: powerMonitor.getSystemIdleTime(), app: settings.appTracking ? foreground.current : undefined }),
      5000,
    );
    uploader = setInterval(() => void upload(), 60_000);
  } else if (!monitoring && sampler) {
    clearInterval(sampler);
    if (uploader) clearInterval(uploader);
    sampler = uploader = null;
    tracker.stop();
    if (!token()) settings.queue = [];
    save();
  }
  updateTray();
}

/* ---------- notifications ---------- */
function connectSocket() {
  if (reconnect) clearTimeout(reconnect);
  socket?.close();
  const bearer = token();
  if (!bearer) return;
  const current = new WebSocket(`${API_URL.replace(/^http/, 'ws')}/ws`);
  socket = current;
  current.onopen = () => current.send(JSON.stringify({ type: 'auth', token: bearer }));
  current.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (message.type === 'ready') {
      retryMs = 2000;
      void flush();
    }
    if (message.type !== 'notification' || !message.channels.desktop) return;
    const toast = new Notification({ title: message.notification.title, body: message.notification.message, icon: icon(64) });
    toast.on('click', () => showWindow(message.notification.type === 'eye' ? '/eye-care' : undefined));
    toast.show();
  };
  current.onclose = (event) => {
    if (socket !== current || quitting) return;
    if (event.code === 4003) return disconnect();
    reconnect = setTimeout(connectSocket, retryMs);
    retryMs = Math.min(retryMs * 2, 60_000);
  };
  current.onerror = () => {};
}

function disconnect() {
  delete settings.token;
  settings.queue = [];
  applyMonitoring(false, false);
  const old = socket;
  socket = null;
  old?.close();
}

/* ---------- window and tray ---------- */
/** A round gradient icon drawn in code, so there are no binary assets to ship. */
function icon(size: number) {
  const pixels = Buffer.alloc(size * size * 4);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x + 0.5 - half, y + 0.5 - half) > half - 0.5) continue;
      const t = (x + y) / (2 * size);
      pixels.set([Math.round(255 - 8 * t), Math.round(155 - 70 * t), Math.round(59 + 109 * t), 255], (y * size + x) * 4); // BGRA
    }
  }
  return nativeImage.createFromBitmap(pixels, { width: size, height: size });
}

function showWindow(route?: string) {
  if (!window) createWindow();
  if (route) void window!.loadURL(WEB_URL + route);
  window!.show();
  window!.focus();
}

function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    backgroundColor: '#070b1d',
    autoHideMenuBar: true,
    icon: icon(256),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  const { webContents } = window;
  const permitted = ['media', 'notifications', 'clipboard-sanitized-write'];
  webContents.session.setPermissionRequestHandler((contents, permission, callback) => {
    callback(new URL(contents.getURL()).origin === WEB_ORIGIN && permitted.includes(permission));
  });
  webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== WEB_ORIGIN) event.preventDefault();
  });
  webContents.on('did-fail-load', (_event, code, _description, _url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    const page = `<body style="background:#070b1d;color:#edefff;font:16px system-ui;display:grid;place-items:center;height:95vh">
      <div style="text-align:center"><h2>Can't reach HealthMate</h2><p>Start the web app at ${WEB_URL}, then try again.</p>
      <a style="color:#4aa3ff" href="${WEB_URL}">Try again</a></div></body>`;
    void window?.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
  });
  // Keep running in the tray so reminders still arrive.
  window.on('close', (event) => {
    if (quitting || !settings.token) return;
    event.preventDefault();
    window?.hide();
  });
  window.on('closed', () => (window = null));
  void window.loadURL(WEB_URL);
}

function updateTray() {
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open HealthMate', click: () => showWindow() },
    { label: settings.monitoring ? 'Screen time monitoring: on' : 'Screen time monitoring: off', enabled: false },
    { label: 'Turn monitoring off', visible: settings.monitoring, click: () => applyMonitoring(false, false) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
  tray?.setToolTip(`HealthMate AI${settings.monitoring ? ' (monitoring screen time)' : ''}`);
}

/* ---------- IPC ---------- */
function handle<T>(channel: string, run: (value: T) => unknown) {
  ipcMain.handle(channel, (event: IpcMainInvokeEvent, value: T) => {
    if (new URL(event.senderFrame?.url ?? 'about:blank').origin !== WEB_ORIGIN) throw new Error('Not allowed');
    return run(value);
  });
}

const status = () => ({
  connected: !!settings.token,
  monitoring: settings.monitoring,
  appTracking: settings.appTracking,
  platform: process.platform,
  startAtLogin: app.getLoginItemSettings().openAtLogin,
});

function registerIpc() {
  handle('hm:status', status);
  handle<string>('hm:connect', (value) => {
    if (typeof value !== 'string' || !value.startsWith('hmd_')) throw new Error('Invalid token');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('The system keychain is unavailable');
    settings.token = safeStorage.encryptString(value).toString('base64');
    save();
    connectSocket();
    return status();
  });
  handle('hm:disconnect', disconnect);
  handle<{ monitoring: boolean; appTracking: boolean }>('hm:monitoring', async (value) => {
    const monitoring = !!value?.monitoring;
    const appTracking = monitoring && !!value.appTracking;
    // Turning anything on needs a yes in a native dialog that the web page cannot click for the user.
    if ((monitoring && !settings.monitoring) || (appTracking && !settings.appTracking)) {
      const { response } = await dialog.showMessageBox(window!, {
        type: 'question',
        buttons: ['Cancel', 'Allow'],
        defaultId: 0,
        cancelId: 0,
        title: 'Screen time permission',
        message: appTracking ? 'Allow HealthMate to record screen time and application names?' : 'Allow HealthMate to record screen time?',
        detail: `HealthMate will record when you are active or idle${appTracking ? ' and the name of the application in focus' : ''}. ` +
          'It never records keystrokes, passwords, window titles, messages or screenshots. You can turn this off from the tray at any time.',
      });
      if (response !== 1) return status();
    }
    applyMonitoring(monitoring, appTracking);
    return status();
  });
  handle<boolean>('hm:login-item', (enabled) => {
    app.setLoginItemSettings({ openAtLogin: !!enabled });
    return status();
  });
}

/* ---------- lifecycle ---------- */
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => showWindow());
  app.whenReady().then(() => {
    app.setAppUserModelId('ai.healthmate.desktop');
    load();
    registerIpc();
    tray = new Tray(icon(process.platform === 'darwin' ? 18 : 32));
    tray.on('click', () => showWindow());
    createWindow();
    applyMonitoring(settings.monitoring && !!settings.token, settings.appTracking);
    connectSocket();
    powerMonitor.on('lock-screen', () => tracker.away(new Date()));
    powerMonitor.on('suspend', () => tracker.away(new Date()));
  });
  app.on('before-quit', () => {
    quitting = true;
    tracker.close(); // queued on disk and sent next time if the upload cannot finish
    foreground.stop();
  });
  app.on('window-all-closed', () => {
    if (!settings.token) app.quit();
  });
}
