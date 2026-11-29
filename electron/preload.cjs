// Sandboxed preload (NFR-SEC-002): exposes exactly one call, so the page can tell the shell its theme (#19).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ctmNative', {
  setTheme: (pref) => ipcRenderer.send('theme', pref),
});
