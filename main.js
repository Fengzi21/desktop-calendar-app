const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const fs = require('fs')

const userDataDir = app.getPath('userData')
const configFile = path.join(userDataDir, 'calendar-config.json')
const todosFile = path.join(userDataDir, 'calendar-todos.json')

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf-8')) } catch (e) { return fallback }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data))
}

let win

function defaultTheme() {
  return {
    fontScale: 1.1,
    colorHeader: '#ffffff',
    colorWeekday: '#ffffff',
    colorWeekend: '#8fc7ff',
    colorDate: '#d7d70f',
    colorLunar: '#00ffff',
    colorFestival: '#ffcf6b',
    colorTerm: '#8fe3d0',
    colorTodo: '#ffffff',
    borderColor: '#9fbfff',
    borderOpacity: 0.18,
    borderWidth: 1,
    cellGap: 1
  }
}

function ensureDefaultConfig() {
  if (!fs.existsSync(configFile)) {
    writeJSON(configFile, {
      bgOpacity: 0.42,
      bgImage: path.join(__dirname, 'assets', 'default-bg.jpg'),
      theme: defaultTheme()
    })
  }
}

function createWindow() {
  ensureDefaultConfig()
  const config = readJSON(configFile, {})
  const { width = 900, height = 650, x, y } = config

  win = new BrowserWindow({
    width,
    height,
    x,
    y,
    minWidth: 480,
    minHeight: 380,
    frame: false,
    transparent: true,
    hasShadow: true,
    resizable: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  win.loadFile('index.html')

  const persistBounds = () => {
    const bounds = win.getBounds()
    const cfg = readJSON(configFile, {})
    writeJSON(configFile, { ...cfg, ...bounds })
  }
  win.on('moved', persistBounds)
  win.on('resized', persistBounds)
}

app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// ---- IPC ----
ipcMain.handle('get-config', () => readJSON(configFile, {
  bgOpacity: 0.42,
  bgImage: path.join(__dirname, 'assets', 'default-bg.jpg'),
  theme: defaultTheme()
}))

ipcMain.handle('set-config', (e, partial) => {
  const cfg = readJSON(configFile, {})
  const next = { ...cfg, ...partial }
  writeJSON(configFile, next)
  return next
})

ipcMain.handle('get-todos', () => readJSON(todosFile, {}))

ipcMain.handle('set-todos', (e, data) => {
  writeJSON(todosFile, data)
  return true
})

ipcMain.handle('choose-bg-image', async () => {
  const res = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
  })
  if (res.canceled || !res.filePaths[0]) return null
  return res.filePaths[0]
})

ipcMain.on('close-window', () => { win.close() })
ipcMain.on('minimize-window', () => { win.minimize() })
