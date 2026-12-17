/** The only bridge between the web page and the desktop process. */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('healthmate', {
  status: () => ipcRenderer.invoke('hm:status'),
  connect: (token: string) => ipcRenderer.invoke('hm:connect', token),
  disconnect: () => ipcRenderer.invoke('hm:disconnect'),
  setMonitoring: (options: { monitoring: boolean; appTracking: boolean }) => ipcRenderer.invoke('hm:monitoring', options),
  setStartAtLogin: (enabled: boolean) => ipcRenderer.invoke('hm:login-item', enabled),
});
