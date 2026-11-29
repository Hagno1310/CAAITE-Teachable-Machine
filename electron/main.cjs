// Electron shell (ADR-0001). Security baseline NFR-SEC-001/002: isolated, sandboxed renderer,
// no Node in the page, no navigation or popups, no network, only camera/mic permission.
const { app, BrowserWindow, ipcMain, nativeTheme, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// Theme (#19): the page's choice (system / light / dark) drives the title bar and window background. Saved here so the
// next launch opens in it before the page loads.
const THEMES = new Set(['system', 'light', 'dark']);
const themeFile = () => path.join(app.getPath('userData'), 'theme.json');
const canvas = () => (nativeTheme.shouldUseDarkColors ? '#0b0c0e' : '#f5f5f6');
function setTheme(pref) {
  if (!THEMES.has(pref)) return; // untrusted input from the renderer
  nativeTheme.themeSource = pref;
  for (const w of BrowserWindow.getAllWindows()) w.setBackgroundColor(canvas());
  try { fs.writeFileSync(themeFile(), JSON.stringify(pref)); } catch { /* read-only profile: next launch follows the OS */ }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 600,
    backgroundColor: canvas(),
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, preload: path.join(__dirname, 'preload.cjs') },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url); // links in About open in the system browser
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(() => {
  try { setTheme(JSON.parse(fs.readFileSync(themeFile(), 'utf8'))); } catch { /* first run: follow the OS */ }
  ipcMain.on('theme', (_e, pref) => setTheme(pref));
  const ses = session.defaultSession;
  // Camera/microphone, and the File System Access pickers used to save/open .tmc projects (#8).
  const allowed = new Set(['media', 'fileSystem']);
  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(allowed.has(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));
  // Offline by construction: anything that is not a local file/blob/data URL is cancelled.
  ses.webRequest.onBeforeRequest((details, cb) => cb({ cancel: !/^(file|blob|data|devtools):/.test(details.url) }));
  createWindow();
});

app.on('window-all-closed', () => app.quit());
