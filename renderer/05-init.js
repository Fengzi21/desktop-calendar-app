// ===================== 初始化 =====================
async function init() {
  renderWeekdays()

  const isMac = window.api.platform === 'darwin'
  const trayWord = isMac ? '菜单栏' : '系统托盘'
  document.getElementById('trayHintText').textContent =
    `关闭窗口后程序会最小化到${trayWord}图标继续在后台运行；单击${trayWord}图标可显示/隐藏，右键点击可弹出菜单，如需彻底退出请选择菜单中的"退出"。`

  try {
    const cfg = await window.api.getConfig()
    applyConfig({ bgOpacity: 0.42, bgImage: null, theme: { ...DEFAULT_THEME }, ...cfg })
  } catch (err) {
    console.error('加载背景/主题配置失败:', err)
  }

  try {
    todosData = await window.api.getTodos()
  } catch (err) {
    console.error('加载待办事项失败:', err)
  }

  try {
    holidaysData = await window.api.getHolidays()
  } catch (err) {
    console.error('加载法定节假日数据失败:', err)
    holidaysData = {}
  }

  renderCalendar()
  setInterval(renderTitleSub, 60000)

  try {
    autostartCheckbox.checked = await window.api.getAutostart()
  } catch (err) {
    console.error('读取开机自启状态失败:', err)
  }
}
init()
