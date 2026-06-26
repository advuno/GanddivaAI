import {
  app, BrowserWindow, Tray, Menu, globalShortcut,
  ipcMain, screen, session, desktopCapturer, nativeImage,
} from 'electron';
import path from 'path';
import { spawn, ChildProcess } from 'child_process';
import { fileURLToPath } from 'url';
import { applyStealthMode, enforceStealthOnWindow } from './stealth';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = process.env.NODE_ENV !== 'production';
const SERVER_PORT = 3737;

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let serverProcess: ChildProcess | null = null;
let isWindowVisible = true;

// ── Hide from dock / app switcher ────────────────────────────────────────────
if (process.platform === 'darwin') app.dock?.hide();
app.setName('System Services');

// ── Start local server ───────────────────────────────────────────────────────
function startServer() {
  const serverRoot = path.join(__dirname, '../../server');
  serverProcess = spawn(
    isDev ? 'npm' : 'node',
    isDev ? ['run', 'dev'] : [path.join(serverRoot, 'dist/index.js')],
    {
      cwd: serverRoot,
      env: { ...process.env },
      stdio: 'ignore',
      detached: false,
      // shell:true required on Windows — npm is a .cmd script, not a binary
      shell: process.platform === 'win32',
    }
  );
  serverProcess.on('error', (e) => console.error('Server error:', e));
}

async function waitForServer(maxTries = 30) {
  for (let i = 0; i < maxTries; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${SERVER_PORT}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
}

// ── Toggle visibility ────────────────────────────────────────────────────────
// Using hide/show instead of opacity trick — works correctly on all platforms.
// On Linux the opacity=0 approach can still block mouse events, hide/show is reliable.
function toggleWindowVisibility() {
  if (!mainWindow) return;
  if (isWindowVisible) {
    mainWindow.hide();
    isWindowVisible = false;
  } else {
    mainWindow.show();
    mainWindow.focus();
    isWindowVisible = true;
  }
}

// ── Create main window ───────────────────────────────────────────────────────
function createMainWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const WIN_W = 380;
  const WIN_H = 620;

  mainWindow = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    x: width - WIN_W - 20,
    y: Math.floor((height - WIN_H) / 2),
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    resizable: true,
    focusable: true,
    show: false,
    // 'toolbar' on Linux keeps it out of taskbar and works better than 'dock'
    type: process.platform === 'linux' ? 'toolbar' : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Workspace + z-order
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setAlwaysOnTop(true, 'screen-saver');

  // CRITICAL FIX for Linux:
  // Do NOT call setIgnoreMouseEvents(true) — on Linux, forward:true is ignored
  // and the window becomes permanently click-through (no mouseenter ever fires).
  // Instead we rely purely on CSS pointer-events:none on transparent areas.
  // The panel itself has pointer-events:auto so it receives all mouse events.
  mainWindow.setIgnoreMouseEvents(false);

  // Stealth: re-apply on every show/focus/restore
  enforceStealthOnWindow(mainWindow);

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    isWindowVisible = true;
    applyStealthMode(mainWindow!);
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

// ── System tray ──────────────────────────────────────────────────────────────
function createTray() {
  const icon = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAY0lEQVR4nGNgGAXDBTAiC/z//5/h////DIyMjAxMTEwMYPr/fwYGBgYGBkZGRgYmRiADyIYJMDExAeUYGRmgcowgGsgGqWFkZASpYWJiAqthBOrBAKgaGA3igzCQP7xdMwoAAD6OI0GqswYnAAAAAElFTkSuQmCC'
  );
  tray = new Tray(icon);
  tray.setToolTip('GandivaAI');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show/Hide (Ctrl+Shift+G)', click: toggleWindowVisibility },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
  tray.on('click', toggleWindowVisibility);
}

// ── IPC handlers ─────────────────────────────────────────────────────────────
function setupIPC() {
  ipcMain.handle('get-server-port', () => SERVER_PORT);
  ipcMain.handle('get-platform', () => process.platform);

  ipcMain.handle('toggle-overlay', () => toggleWindowVisibility());

  ipcMain.handle('set-overlay-opacity', (_e, opacity: number) => {
    mainWindow?.setOpacity(Math.max(0.1, Math.min(1, opacity)));
  });

  // Window dragging — fallback for non-webkit-app-region environments
  ipcMain.on('move-window', (_e, dx: number, dy: number) => {
    if (mainWindow) {
      const [x, y] = mainWindow.getPosition();
      mainWindow.setPosition(x + dx, y + dy);
    }
  });

  // Screen capture for OCR / coding question detection
  ipcMain.handle('list-screens', async () => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 320, height: 180 },
      });
      return sources.map((s) => ({
        id: s.id,
        name: s.name,
        thumbnail: s.thumbnail.toDataURL(),
      }));
    } catch { return []; }
  });

  ipcMain.handle('capture-screen', async (_e, sourceId?: string) => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 1920, height: 1080 },
      });
      const source = sourceId
        ? sources.find((s) => s.id === sourceId) ?? sources[0]
        : sources[0];
      return source?.thumbnail.toDataURL() ?? null;
    } catch { return null; }
  });

  // Auto-grant media permissions (mic, screen capture)
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => {
    cb(['media', 'microphone', 'display-capture', 'screen-wake-lock'].includes(perm));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => {
    return ['media', 'microphone', 'display-capture'].includes(perm);
  });
}

// ── Global shortcuts ─────────────────────────────────────────────────────────
function setupShortcuts() {
  globalShortcut.register('CommandOrControl+Shift+G', toggleWindowVisibility);
}

// ── App lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(async () => {
  startServer();
  setupIPC();
  await waitForServer();
  createMainWindow();
  createTray();
  setupShortcuts();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    serverProcess?.kill();
    app.quit();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  serverProcess?.kill();
});
