const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  getConfig: () => ipcRenderer.invoke('get-config'),
  setConfig: (partial) => ipcRenderer.invoke('set-config', partial),
  getTodos: () => ipcRenderer.invoke('get-todos'),
  getHolidays: () => ipcRenderer.invoke('get-holidays'),
  setTodos: (data) => ipcRenderer.invoke('set-todos', data),
  exportTodos: (data) => ipcRenderer.invoke('export-todos', data),
  importTodos: () => ipcRenderer.invoke('import-todos'),
  chooseBgImage: () => ipcRenderer.invoke('choose-bg-image'),
  closeWindow: () => ipcRenderer.send('close-window'),
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  getAutostart: () => ipcRenderer.invoke('get-autostart'),
  setAutostart: (enabled) => ipcRenderer.invoke('set-autostart', enabled)
})
