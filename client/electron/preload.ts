import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getServerPort: () => ipcRenderer.invoke('get-server-port'),
  getPlatform:   () => ipcRenderer.invoke('get-platform'),
  toggleOverlay: () => ipcRenderer.invoke('toggle-overlay'),
  setOverlayOpacity: (o: number) => ipcRenderer.invoke('set-overlay-opacity', o),
  listScreens:   () => ipcRenderer.invoke('list-screens'),
  captureScreen: (sourceId?: string) => ipcRenderer.invoke('capture-screen', sourceId),
  moveWindow: (dx: number, dy: number) => ipcRenderer.send('move-window', dx, dy),
});
