const { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage, screen } = require('electron')
const path = require('path')
const fs = require('fs')

// 单实例锁：防止开机自启+手动启动导致重复运行
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      if (!win.isVisible()) win.show()
      win.focus()
    }
  })
}

const userDataDir = app.getPath('userData')
const configFile = path.join(userDataDir, 'calendar-config.json')
const todosFile = path.join(userDataDir, 'calendar-todos.json')
// 法定节假日数据：随应用一起分发，用户可以直接编辑这个文件来维护（不放在 userData 里）
const holidaysFile = path.join(__dirname, 'data', 'holidays.json')
const { HolidayUtil } = require(path.join(__dirname, 'vendor', 'lunar.js'))

function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'))
  } catch (e) {
    // 正式文件读取/解析失败时，尝试用上一次的备份文件恢复，避免直接清空数据
    try { return JSON.parse(fs.readFileSync(file + '.bak', 'utf-8')) } catch (e2) { return fallback }
  }
}

// 原子写入：先写到临时文件，成功后再 rename 覆盖正式文件；
// 正式文件如果已存在，顺手保留一份 .bak，防止写入失败/程序崩溃导致数据损坏丢失。
function writeJSON(file, data) {
  const tmpFile = file + '.tmp'
  const bakFile = file + '.bak'
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(data))
    if (fs.existsSync(file)) {
      try { fs.copyFileSync(file, bakFile) } catch (e) { /* 备份失败不影响主流程 */ }
    }
    fs.renameSync(tmpFile, file)
  } catch (e) {
    console.error('写入文件失败:', file, e)
  }
}

// 把按年份分组的 { "2026": { "2026-01-01": {...} } } 结构展开成 { "2026-01-01": {...} } 方便直接按日期查
// 优先级：lunar-javascript 库自带的官方节假日数据做兜底，手动维护的 holidays.json 覆盖它（以你自己填的为准）
function loadHolidays() {
  const raw = readJSON(holidaysFile, {})
  const flat = {}

  try {
    const now = new Date().getFullYear()
    // lunar-javascript 的官方节假日数据大约从 2004 年开始，这里把库支持的完整区间都预先算好，
    // 而不是只算「今年前后一年」，避免翻看往年历史日期时看不到"休"标注。
    const minYear = 2004
    const maxYear = Math.max(now + 2, ...Object.keys(raw).map(Number).filter((y) => !isNaN(y)))
    const years = []
    for (let y = minYear; y <= maxYear; y++) years.push(y)
    for (const y of years) {
      for (let m = 1; m <= 12; m++) {
        const daysInMonth = new Date(y, m, 0).getDate()
        for (let d = 1; d <= daysInMonth; d++) {
          const h = HolidayUtil.getHoliday(y, m, d)
          if (h && !h.isWork()) {
            const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
            flat[key] = { holiday: true, name: h.getName() }
          }
        }
      }
    }
  } catch (e) {
    console.error('加载节假日库兜底数据失败:', e)
  }

  for (const y in raw) {
    Object.assign(flat, raw[y])
  }
  return flat
}

let win
let tray = null
let isQuitting = false

const iconPath = path.join(__dirname, 'assets', 'icon.png')
const trayIconPath = path.join(__dirname, 'assets', 'tray-icon.png')

function defaultTheme() {
  return {
    fontScale: 1.2,
    fontFamily: '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
    colorHeader: '#ffffff',
    colorWeekday: '#ffffff',
    colorWeekend: '#8fc7ff',
    colorDate: '#d7d70f',
    colorLunar: '#00ffff',
    colorFestival: '#ffcf6b',
    colorTerm: '#5ce1e6',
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
  let { width = 900, height = 650, x, y } = config

  // 保存的窗口位置可能来自另一块显示器/另一个分辨率，如果现在完全不在任何屏幕范围内，
  // 就丢弃 x/y，让 Electron 用默认方式居中显示，避免窗口开到屏幕外找不到。
  if (typeof x === 'number' && typeof y === 'number') {
    const fitsAnyDisplay = screen.getAllDisplays().some((d) => {
      const b = d.bounds
      return x + width > b.x && x < b.x + b.width && y + height > b.y && y < b.y + b.height
    })
    if (!fitsAnyDisplay) { x = undefined; y = undefined }
  } else {
    x = undefined; y = undefined
  }

  // 开机自启动时携带 --autostart 参数，此时先隐藏窗口，只留托盘图标
  const startHidden = process.argv.includes('--autostart')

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
    show: !startHidden,
    backgroundColor: '#00000000',
    icon: iconPath,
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

  // 点击关闭按钮/关闭窗口时，仅隐藏到系统托盘，不退出进程
  win.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault()
      win.hide()
    }
  })

  if (process.platform === 'darwin') {
    win.on('hide', () => { app.dock.hide() })
    win.on('show', () => { app.dock.show() })
    if (startHidden) app.dock.hide()
  }
}

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    {
      label: '显示日历',
      click: () => { win.show(); win.focus() }
    },
    { type: 'separator' },
    {
      label: '开机自启动',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => setAutostart(item.checked)
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => { isQuitting = true; app.quit() }
    }
  ])
}

function createTray() {
  const image = nativeImage.createFromPath(trayIconPath)
  tray = new Tray(image.isEmpty() ? nativeImage.createFromPath(iconPath) : image)
  tray.setToolTip('桌面日历')

  // 左键：切换显示/隐藏；右键：弹出菜单（不用 setContextMenu，避免 macOS 上左键也触发菜单）
  tray.on('click', () => {
    if (win.isVisible()) { win.hide() } else { win.show(); win.focus() }
  })
  tray.on('right-click', () => {
    tray.popUpContextMenu(buildTrayMenu())
  })
}

function setAutostart(enabled) {
  if (process.platform === 'darwin') {
    // macOS: openAsHidden 让系统登录启动时不激活/弹出窗口（配合 --autostart 参数隐藏创建）
    app.setLoginItemSettings({
      openAtLogin: enabled,
      openAsHidden: true,
      args: ['--autostart']
    })
  } else {
    // 打包后的 exe 直接自启；开发模式下自启的是 electron.exe，仅用于联调
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: process.execPath,
      args: app.isPackaged ? ['--autostart'] : [path.join(__dirname), '--autostart']
    })
  }
  return app.getLoginItemSettings().openAtLogin
}

app.whenReady().then(() => {
  createWindow()
  createTray()
})

app.on('before-quit', () => { isQuitting = true })

app.on('activate', () => {
  if (win) { win.show(); win.focus() }
})

app.on('window-all-closed', () => {
  // 关闭窗口不再退出程序（后台运行于托盘），仅在明确退出时才会走到这里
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
ipcMain.handle('get-holidays', () => loadHolidays())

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

// 导出待办：把当前 todosData 写到用户选的文件里，方便备份/换电脑迁移
ipcMain.handle('export-todos', async (e, data) => {
  const today = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const defaultName = `桌面日历待办备份-${today.getFullYear()}${pad(today.getMonth() + 1)}${pad(today.getDate())}.json`
  const res = await dialog.showSaveDialog(win, {
    defaultPath: defaultName,
    filters: [{ name: 'JSON', extensions: ['json'] }]
  })
  if (res.canceled || !res.filePath) return { ok: false }
  try {
    fs.writeFileSync(res.filePath, JSON.stringify(data, null, 2))
    return { ok: true, filePath: res.filePath }
  } catch (err) {
    return { ok: false, error: String(err) }
  }
})

// 导入待办：读用户选的 JSON 文件，简单校验一下结构再交给渲染进程决定怎么合并
ipcMain.handle('import-todos', async () => {
  const res = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }]
  })
  if (res.canceled || !res.filePaths[0]) return { ok: false }
  try {
    const raw = fs.readFileSync(res.filePaths[0], 'utf-8')
    const data = JSON.parse(raw)
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      return { ok: false, error: '文件格式不对（需要是待办备份 JSON）' }
    }
    return { ok: true, data }
  } catch (err) {
    return { ok: false, error: '读取或解析文件失败：' + String(err) }
  }
})

ipcMain.on('close-window', () => { win.close() })
ipcMain.on('minimize-window', () => { win.minimize() })

ipcMain.handle('get-autostart', () => app.getLoginItemSettings().openAtLogin)
ipcMain.handle('set-autostart', (e, enabled) => setAutostart(enabled))
