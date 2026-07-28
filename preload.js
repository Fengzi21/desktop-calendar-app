const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  setConfig: (partial) => ipcRenderer.invoke('set-config', partial),
  getTodos: () => ipcRenderer.invoke('get-todos'),
  getHolidays: () => ipcRenderer.invoke('get-holidays'),
  setTodos: (data) => ipcRenderer.invoke('set-todos', data),
  chooseBgImage: () => ipcRenderer.invoke('choose-bg-image'),
  closeWindow: () => ipcRenderer.send('close-window'),
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  getAutostart: () => ipcRenderer.invoke('get-autostart'),
  setAutostart: (enabled) => ipcRenderer.invoke('set-autostart', enabled)
})
