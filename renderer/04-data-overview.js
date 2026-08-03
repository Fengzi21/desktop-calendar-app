// ===================== 导出 / 导入待办 =====================
const importExportHint = document.getElementById('importExportHint')

document.getElementById('exportTodosBtn').onclick = async () => {
  const res = await window.api.exportTodos(todosData)
  if (res.ok) {
    importExportHint.textContent = `已导出到：${res.filePath}`
  } else if (res.error) {
    importExportHint.textContent = '导出失败：' + res.error
  }
}

document.getElementById('importTodosBtn').onclick = async () => {
  const res = await window.api.importTodos()
  if (!res.ok) {
    if (res.error) importExportHint.textContent = '导入失败：' + res.error
    return
  }
  // 合并策略：按天把导入的条目追加到现有待办后面，不覆盖/不删除任何已有数据，
  // 换电脑迁移时相当于恢复全部；重复导入的话会有重复条目，但不会丢数据。
  const merged = { ...todosData }
  for (const key in res.data) {
    const incoming = Array.isArray(res.data[key]) ? res.data[key] : []
    merged[key] = [...(merged[key] || []), ...incoming]
  }
  todosData = merged
  saveTodos()
  renderAll()
  importExportHint.textContent = '导入完成，已合并到现有代办中'
}

document.getElementById('resetThemeBtn').onclick = () => updateTheme({ ...DEFAULT_THEME })

// 预设主题：渲染色卡列表，点击直接应用（只换颜色，不动字体/边框粗细等排版设置）
const themePresetRow = document.getElementById('themePresetRow')
themePresetRow.innerHTML = THEME_PRESETS.map((p, i) => `
  <span class="theme-preset" data-idx="${i}" title="${esc(p.name)}">
    <span class="theme-preset-swatch" style="background:${p.swatch}"></span>
    <span class="theme-preset-name">${esc(p.name)}</span>
  </span>
`).join('')
themePresetRow.addEventListener('click', (e) => {
  const el = e.target.closest('.theme-preset')
  if (!el) return
  const preset = THEME_PRESETS[parseInt(el.dataset.idx, 10)]
  if (preset) updateTheme(preset.theme)
})

const autostartCheckbox = document.getElementById('autostartCheckbox')
autostartCheckbox.onchange = async (e) => {
  const enabled = await window.api.setAutostart(e.target.checked)
  autostartCheckbox.checked = enabled
}

// ===================== 全部未完成待办总览 =====================
const overviewPanel = document.getElementById('overviewPanel')
const overviewList = document.getElementById('overviewList')
const overviewBtn = document.getElementById('overviewBtn')

let showDoneInOverview = false
let overviewSearchQuery = ''

function renderOverview() {
  const todayKey = keyOf(new Date())
  const q = overviewSearchQuery.trim().toLowerCase()
  const items = []
  for (const key in todosData) {
    (todosData[key] || []).forEach((t, idx) => {
      if (t.done && !showDoneInOverview) return
      if (q && !t.text.toLowerCase().includes(q)) return
      const overdue = !t.done && (t.dueDate ? t.dueDate < todayKey : key < todayKey)
      const sortKey = t.dueDate || key
      items.push({ key, idx, text: t.text, color: t.color, done: !!t.done, dueDate: t.dueDate || null, overdue, sortKey })
    })
  }
  items.sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    return a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0
  })

  if (!items.length) {
    const emptyMsg = q ? '没有匹配的代办' : (showDoneInOverview ? '还没有任何代办' : '没有未完成的代办 🎉')
    overviewList.innerHTML = `<div class="overview-empty">${emptyMsg}</div>`
    return
  }

  overviewList.innerHTML = items.map((it) => {
    const colorStyle = it.color ? ` style="color:${it.color}"` : ''
    const dateLabel = it.dueDate
      ? `<span class="overview-date due">截止 ${it.dueDate.slice(5)}</span>`
      : `<span class="overview-date">${it.key.slice(5)}</span>`
    return `
      <div class="overview-item ${it.overdue ? 'overdue' : ''} ${it.done ? 'done' : ''}" data-key="${it.key}" data-idx="${it.idx}">
        ${dateLabel}
        <span class="chk" data-action="toggle"${colorStyle}>${it.done ? '●' : '○'}</span>
        <span class="overview-text"${colorStyle}>${esc(it.text)}</span>
      </div>
    `
  }).join('')
}

overviewBtn.onclick = () => {
  renderOverview()
  overviewPanel.classList.toggle('open')
}
document.getElementById('overviewCloseBtn').onclick = () => overviewPanel.classList.remove('open')
document.getElementById('overviewShowDoneCheckbox').onchange = (e) => {
  showDoneInOverview = e.target.checked
  renderOverview()
}
document.getElementById('overviewSearchInput').oninput = (e) => {
  overviewSearchQuery = e.target.value
  renderOverview()
}

overviewList.addEventListener('click', (e) => {
  // 阻止冒泡到 document：点击后列表内容会被重新渲染替换掉，原来的
  // e.target 元素会脱离 DOM，如果冒泡到 document 的“点击面板外部关闭”
  // 判断那里，会被误判为“点在了面板外面”，导致面板跟着被关掉。
  e.stopPropagation()

  const itemEl = e.target.closest('.overview-item')
  if (!itemEl) return
  const key = itemEl.dataset.key
  const idx = parseInt(itemEl.dataset.idx, 10)

  if (e.target.closest('[data-action="toggle"]')) {
    const list = (todosData[key] || []).slice()
    list[idx] = { ...list[idx], done: !list[idx].done }
    todosData = { ...todosData, [key]: list }
    saveTodos()
    renderAll()
    renderOverview()
    return
  }

  overviewPanel.classList.remove('open')
  const [yy, mm, dd] = key.split('-').map(Number)
  viewDate = new Date(yy, mm - 1, dd)
  renderCalendar()
  const cellEl = document.querySelector(`.cal-cell[data-key="${key}"]`)
  openZoom(key, cellEl)
})

// 点击面板外部关闭
document.addEventListener('click', (e) => {
  if (!settingsPanel.contains(e.target) && e.target !== settingsBtn) {
    settingsPanel.classList.remove('open')
  }
  if (!overviewPanel.contains(e.target) && e.target !== overviewBtn) {
    overviewPanel.classList.remove('open')
  }
  const ymBtnEl = document.getElementById('ymBtn')
  if (!ymPicker.contains(e.target) && e.target !== ymBtnEl) {
    ymPicker.classList.remove('open')
  }
})

