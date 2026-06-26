import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getServerPort: () => ipcRenderer.invoke('get-server-port'),
  getPlatform: () => ipcRenderer.invoke('get-platform'),
  toggleOverlay: () => ipcRenderer.invoke('toggle-overlay'),
  setOverlayOpacity: (o: number) => ipcRenderer.invoke('set-overlay-opacity', o),
  captureScreen: () => ipcRenderer.invoke('capture-screen'),

  // Window dragging (fallback — title bar uses -webkit-app-region:drag natively)
  moveWindow: (dx: number, dy: number) => ipcRenderer.send('move-window', dx, dy),
});
