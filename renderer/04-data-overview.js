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
  // 换电脑迁移时相当于恢复全部。重复的任务（同一天 + 相同文字）会被忽略，
  // 避免重复导入或还原备份时产生大量重复条目。
  const todoSignature = (key, t) => key + '||' + String(t && t.text ? t.text : '').trim()
  const seen = new Set()
  for (const key in todosData) {
    (todosData[key] || []).forEach((t) => seen.add(todoSignature(key, t)))
  }

  const merged = { ...todosData }
  let added = 0
  let skipped = 0
  for (const key in res.data) {
    const incoming = Array.isArray(res.data[key]) ? res.data[key] : []
    let list = null
    for (const t of incoming) {
      const sig = todoSignature(key, t)
      if (seen.has(sig)) { skipped += 1; continue }
      seen.add(sig)
      if (!list) list = (merged[key] || []).slice()
      list.push(t)
      added += 1
    }
    if (list) merged[key] = list
  }
  todosData = merged
  saveTodos()
  renderAll()
  importExportHint.textContent = skipped
    ? `导入完成：新增 ${added} 条，忽略重复 ${skipped} 条`
    : `导入完成，新增 ${added} 条待办`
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
let showSubtasksInOverview = false
let overviewSearchQuery = ''

function renderOverview() {
  const todayKey = keyOf(new Date())
  const q = overviewSearchQuery.trim().toLowerCase()
  const parents = []
  for (const key in todosData) {
    (todosData[key] || []).forEach((t, idx) => {
      if (t.done && !showDoneInOverview) return
      if (q && !t.text.toLowerCase().includes(q)) return
      const dueDate = getEffectiveDueDate(t)
      const overdue = !t.done && (dueDate ? dueDate < todayKey : key < todayKey)
      const sortKey = dueDate || key
      const subtasks = t.subtasks || []
      const subDone = subtasks.filter((s) => s.done).length
      parents.push({ key, idx, text: t.text, color: t.color, done: !!t.done, dueDate: dueDate || null, overdue, sortKey, subTotal: subtasks.length, subDone, subtasks })
    })
  }
  parents.sort((a, b) => (a.sortKey > b.sortKey ? -1 : a.sortKey < b.sortKey ? 1 : 0))

  // 构建渲染行：父任务 + 其下（可选）子任务，子任务紧跟父任务并缩进显示
  const rows = []
  for (const p of parents) {
    rows.push({ type: 'parent', ...p })
    if (showSubtasksInOverview) {
      p.subtasks.forEach((s, si) => {
        if (s.done && !showDoneInOverview) return
        if (q && !(s.text || '').toLowerCase().includes(q)) return
        rows.push({
          type: 'sub',
          key: p.key, idx: p.idx, subIdx: si,
          parentText: p.text, parentColor: p.color,
          text: s.text, color: s.color, done: !!s.done,
          dueDate: s.dueDate || null,
          overdue: !s.done && (s.dueDate ? s.dueDate < todayKey : p.key < todayKey)
        })
      })
    }
  }

  if (!rows.length) {
    const emptyMsg = q ? '没有匹配的代办' : (showDoneInOverview ? '还没有任何代办' : '没有未完成的代办 🎉')
    overviewList.innerHTML = `<div class="overview-empty">${emptyMsg}</div>`
    return
  }

  overviewList.innerHTML = rows.map((it) => {
    const colorStyle = it.color ? ` style="color:${it.color}"` : ''
    const dateLabel = it.dueDate
      ? `<span class="overview-date due">截止 ${it.dueDate.slice(5)}</span>`
      : `<span class="overview-date">${it.key.slice(5)}</span>`
    if (it.type === 'sub') {
      return `
        <div class="overview-item overview-sub ${it.overdue ? 'overdue' : ''} ${it.done ? 'done' : ''}" data-key="${it.key}" data-idx="${it.idx}" data-sub-idx="${it.subIdx}">
          ${dateLabel}
          <span class="chk" data-action="toggle"${colorStyle}>${it.done ? '●' : '○'}</span>
          <span class="overview-text"${colorStyle}>${esc(it.text)}</span>
        </div>
      `
    }
    const subBadge = it.subTotal ? `<span class="sub-count">${it.subDone}/${it.subTotal}</span>` : ''
    return `
      <div class="overview-item ${it.overdue ? 'overdue' : ''} ${it.done ? 'done' : ''}" data-key="${it.key}" data-idx="${it.idx}">
        ${dateLabel}
        <span class="chk" data-action="toggle"${colorStyle}>${it.done ? '●' : '○'}</span>
        <span class="overview-text"${colorStyle}>${esc(it.text)}</span>
        ${subBadge}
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
document.getElementById('overviewShowSubtasksCheckbox').onchange = (e) => {
  showSubtasksInOverview = e.target.checked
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
  const subIdx = itemEl.dataset.subIdx != null ? parseInt(itemEl.dataset.subIdx, 10) : null

  if (e.target.closest('[data-action="toggle"]')) {
    const list = getTodoList(key)
    if (subIdx != null) {
      const todo = list[idx]
      const subs = (todo.subtasks || []).slice()
      if (subs[subIdx]) {
        subs[subIdx] = { ...subs[subIdx], done: !subs[subIdx].done }
        list[idx] = syncParentDoneFromSubtasks({ ...todo, subtasks: subs })
      }
    } else {
      list[idx] = toggleTodo(list[idx])
    }
    setTodoList(key, list)
    saveTodos()
    renderAll()
    renderOverview()
    return
  }

  overviewPanel.classList.remove('open')
  viewDate = dateFromKey(key)
  renderCalendar()
  const cellEl = document.querySelector(`.cal-cell[data-key="${key}"]`)
  openZoom(key, cellEl)
})

// 点击面板外部关闭：每个面板配一个对应的触发按钮，点在两者之外就收起
const dismissablePanels = [
  [settingsPanel, settingsBtn],
  [overviewPanel, overviewBtn],
  [ymPicker, document.getElementById('ymBtn')]
]
document.addEventListener('click', (e) => {
  for (const [panel, triggerBtn] of dismissablePanels) {
    if (!panel.contains(e.target) && e.target !== triggerBtn) {
      panel.classList.remove('open')
    }
  }
})

