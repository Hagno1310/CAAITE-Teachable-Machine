// Electron shell (ADR-0001). Security baseline NFR-SEC-001/002: isolated, sandboxed renderer,
// no Node in the page, no navigation or popups, no network, only camera/mic permission.
const { app, BrowserWindow, session, shell } = require('electron');
const path = require('node:path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 600,
    backgroundColor: '#0b0c0e',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true },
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
