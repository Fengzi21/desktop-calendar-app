// ===================== 拖拽排序（手动实现，不用原生 HTML5 DnD，更可靠） =====================
let manualDrag = null // { key, idx, ghost, offsetX, offsetY }

function clearDragOverStyles() {
  document.querySelectorAll('.cal-todo.drag-over-top, .cal-todo.drag-over-bottom').forEach((el) => {
    el.classList.remove('drag-over-top', 'drag-over-bottom')
  })
  document.querySelectorAll('.cal-cell.drag-over-cell').forEach((el) => el.classList.remove('drag-over-cell'))
}

function onManualDragMove(e) {
  if (!manualDrag) return
  const { ghost, offsetX, offsetY } = manualDrag
  ghost.style.left = (e.clientX - offsetX) + 'px'
  ghost.style.top = (e.clientY - offsetY) + 'px'

  ghost.style.display = 'none'
  const elUnder = document.elementFromPoint(e.clientX, e.clientY)
  ghost.style.display = ''
  clearDragOverStyles()

  const todoUnder = elUnder && elUnder.closest('.cal-todo')
  if (todoUnder && !todoUnder.classList.contains('editing')) {
    const r = todoUnder.getBoundingClientRect()
    const before = (e.clientY - r.top) < r.height / 2
    todoUnder.classList.add(before ? 'drag-over-top' : 'drag-over-bottom')
    return
  }
  const cellUnder = elUnder && elUnder.closest('.cal-cell')
  if (cellUnder) cellUnder.classList.add('drag-over-cell')
}

function onManualDragEnd(e) {
  document.removeEventListener('pointermove', onManualDragMove)
  if (!manualDrag) return
  const { key: srcKey, idx: srcIdx, ghost } = manualDrag
  ghost.remove()
  document.querySelectorAll('.cal-todo.dragging').forEach((el) => el.classList.remove('dragging'))

  ghost.style.display = 'none'
  const elUnder = document.elementFromPoint(e.clientX, e.clientY)
  const todoUnder = elUnder && elUnder.closest('.cal-todo')
  const cellUnder = elUnder && elUnder.closest('.cal-cell')
  clearDragOverStyles()
  manualDrag = null
  if (!cellUnder) return

  moveTodo(srcKey, srcIdx, cellUnder.dataset.key, todoUnder)
}

function moveTodo(srcKey, srcIdx, targetKey, todoUnderEl) {
  const sourceList = (todosData[srcKey] || []).slice()
  const [moved] = sourceList.splice(srcIdx, 1)
  if (!moved) return

  const sameDay = targetKey === srcKey
  let targetIdx
  if (todoUnderEl && !todoUnderEl.classList.contains('editing')) {
    let idx = parseInt(todoUnderEl.dataset.idx, 10)
    const before = todoUnderEl.classList.contains('drag-over-top')
    if (sameDay && srcIdx < idx) idx -= 1
    targetIdx = before ? idx : idx + 1
  } else {
    targetIdx = sameDay ? sourceList.length : (todosData[targetKey] || []).length
  }

  if (sameDay) {
    sourceList.splice(targetIdx, 0, moved)
    todosData = { ...todosData, [targetKey]: sourceList }
  } else {
    const destList = (todosData[targetKey] || []).slice()
    destList.splice(targetIdx, 0, moved)
    todosData = { ...todosData, [srcKey]: sourceList, [targetKey]: destList }
  }
  saveTodos()
  renderAll()
}

document.addEventListener('pointerdown', (e) => {
  const handle = e.target.closest('.drag')
  if (!handle) return
  const todoEl = handle.closest('.cal-todo')
  if (!todoEl || todoEl.classList.contains('editing')) return
  e.preventDefault()

  const rect = todoEl.getBoundingClientRect()
  const ghost = todoEl.cloneNode(true)
  ghost.classList.add('drag-ghost')
  ghost.style.width = rect.width + 'px'
  ghost.style.left = rect.left + 'px'
  ghost.style.top = rect.top + 'px'
  document.body.appendChild(ghost)

  manualDrag = {
    key: todoEl.dataset.key,
    idx: parseInt(todoEl.dataset.idx, 10),
    ghost,
    offsetX: e.clientX - rect.left,
    offsetY: e.clientY - rect.top
  }
  todoEl.classList.add('dragging')

  document.addEventListener('pointermove', onManualDragMove)
  document.addEventListener('pointerup', onManualDragEnd, { once: true })
})

// ===================== 右键菜单：改颜色 / 移动到其他日期 / 删除 =====================
const todoCtxMenu = document.getElementById('todoCtxMenu')
const ctxMoveDate = document.getElementById('ctxMoveDate')
const ctxDueDate = document.getElementById('ctxDueDate')
const ctxClearDueBtn = document.getElementById('ctxClearDueBtn')

function openCtxMenu(x, y) {
  todoCtxMenu.classList.add('open')
  const w = todoCtxMenu.offsetWidth
  const h = todoCtxMenu.offsetHeight
  todoCtxMenu.style.left = Math.min(x, window.innerWidth - w - 10) + 'px'
  todoCtxMenu.style.top = Math.min(y, window.innerHeight - h - 10) + 'px'
}
function closeCtxMenu() { todoCtxMenu.classList.remove('open'); ctxTarget = null }

function handleTodoContextMenu(e) {
  const todoEl = e.target.closest('.cal-todo')
  if (!todoEl || todoEl.classList.contains('editing')) return
  e.preventDefault()
  ctxTarget = { key: todoEl.dataset.key, idx: parseInt(todoEl.dataset.idx, 10) }
  ctxMoveDate.value = ctxTarget.key
  const t = (todosData[ctxTarget.key] || [])[ctxTarget.idx]
  ctxDueDate.value = (t && t.dueDate) || ''
  document.getElementById('ctxRepeatSelect').value = 'none'
  document.getElementById('ctxRepeatCustomRow').style.display = 'none'
  document.getElementById('ctxRepeatCountRow').style.display = 'none'
  openCtxMenu(e.clientX, e.clientY)
}
document.getElementById('calGrid').addEventListener('contextmenu', handleTodoContextMenu)
document.getElementById('zoomTodos').addEventListener('contextmenu', handleTodoContextMenu)

document.addEventListener('click', (e) => {
  if (todoCtxMenu.classList.contains('open') && !todoCtxMenu.contains(e.target)) closeCtxMenu()
})

todoCtxMenu.querySelectorAll('.ctx-color').forEach((el) => {
  el.onclick = () => {
    if (!ctxTarget) return
    const list = (todosData[ctxTarget.key] || []).slice()
    list[ctxTarget.idx] = { ...list[ctxTarget.idx], color: el.dataset.color || null }
    todosData = { ...todosData, [ctxTarget.key]: list }
    saveTodos(); renderAll()
    closeCtxMenu()
  }
})

ctxMoveDate.onchange = () => {
  if (!ctxTarget) return
  const newKey = ctxMoveDate.value
  if (newKey && newKey !== ctxTarget.key) {
    const sourceList = (todosData[ctxTarget.key] || []).slice()
    const [moved] = sourceList.splice(ctxTarget.idx, 1)
    if (moved) {
      const destList = (todosData[newKey] || []).slice()
      destList.push(moved)
      todosData = { ...todosData, [ctxTarget.key]: sourceList, [newKey]: destList }
      saveTodos()
      const [ny, nm] = newKey.split('-').map(Number)
      if (ny !== viewDate.getFullYear() || nm - 1 !== viewDate.getMonth()) {
        viewDate = new Date(ny, nm - 1, 1)
      }
      renderAll()
    }
  }
  closeCtxMenu()
}

ctxDueDate.onchange = () => {
  if (!ctxTarget) return
  const list = (todosData[ctxTarget.key] || []).slice()
  list[ctxTarget.idx] = { ...list[ctxTarget.idx], dueDate: ctxDueDate.value || null }
  todosData = { ...todosData, [ctxTarget.key]: list }
  saveTodos(); renderAll()
  closeCtxMenu()
}

ctxClearDueBtn.onclick = () => {
  if (!ctxTarget) return
  const list = (todosData[ctxTarget.key] || []).slice()
  list[ctxTarget.idx] = { ...list[ctxTarget.idx], dueDate: null }
  todosData = { ...todosData, [ctxTarget.key]: list }
  ctxDueDate.value = ''
  saveTodos(); renderAll()
  closeCtxMenu()
}

const DEFAULT_REPEAT_COUNT = { daily: 30, weekly: 12, monthly: 12, custom: 20 }
document.getElementById('ctxRepeatSelect').onchange = (e) => {
  const type = e.target.value
  document.getElementById('ctxRepeatCustomRow').style.display = type === 'custom' ? 'flex' : 'none'
  document.getElementById('ctxRepeatCountRow').style.display = type === 'none' ? 'none' : 'flex'
  if (type !== 'none') {
    document.getElementById('ctxRepeatCount').value = DEFAULT_REPEAT_COUNT[type]
  }
}

// 重复待办：不引入"虚拟出现"的复杂模型，而是直接按规则批量生成未来的独立待办条目，
// 每一条生成出来的都是普通待办，完全兼容现有的打勾/删除/编辑/拖拽/改色等所有操作，
// 代价是不会无限延伸到未来，需要的话可以再重复生成一次。
document.getElementById('ctxRepeatGenerateBtn').onclick = () => {
  if (!ctxTarget) return
  const repeatType = document.getElementById('ctxRepeatSelect').value
  if (repeatType === 'none') return

  const list = todosData[ctxTarget.key] || []
  const todo = list[ctxTarget.idx]
  if (!todo) return

  const [ay, am, ad] = ctxTarget.key.split('-').map(Number)
  const anchor = new Date(ay, am - 1, ad)
  const count = Math.max(1, parseInt(document.getElementById('ctxRepeatCount').value, 10) || 1)

  let stepDate
  if (repeatType === 'daily') {
    stepDate = (i) => new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + i)
  } else if (repeatType === 'weekly') {
    stepDate = (i) => new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + i * 7)
  } else if (repeatType === 'custom') {
    const days = Math.max(1, parseInt(document.getElementById('ctxRepeatCustomDays').value, 10) || 1)
    stepDate = (i) => new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + i * days)
  } else {
    stepDate = (i) => new Date(anchor.getFullYear(), anchor.getMonth() + i, anchor.getDate())
  }

  const additions = {}
  for (let i = 1; i <= count; i++) {
    const k = keyOf(stepDate(i))
    const copy = { id: genId(), text: todo.text, done: false }
    if (todo.color) copy.color = todo.color
    additions[k] = [...(additions[k] || []), copy]
  }

  const merged = { ...todosData }
  for (const k in additions) merged[k] = [...(merged[k] || []), ...additions[k]]
  todosData = merged
  saveTodos()
  renderAll()
  closeCtxMenu()
}

document.getElementById('ctxDeleteBtn').onclick = () => {
  if (!ctxTarget) return
  const list = (todosData[ctxTarget.key] || []).slice()
  list.splice(ctxTarget.idx, 1)
  todosData = { ...todosData, [ctxTarget.key]: list }
  saveTodos(); renderAll()
  closeCtxMenu()
}
document.getElementById('ctxCancelBtn').onclick = closeCtxMenu
document.getElementById('ctxCloseBtn').onclick = closeCtxMenu

// ===================== 双击日期格子：放大浮动显示 =====================
const dayZoomOverlay = document.getElementById('dayZoomOverlay')
const zoomTodosEl = document.getElementById('zoomTodos')
const zoomAddInput = document.getElementById('zoomAddInput')

function renderZoomHeader() {
  if (!zoomKey) return
  const [yy, mm, dd] = zoomKey.split('-').map(Number)
  const d = new Date(yy, mm - 1, dd)
  const w = CN_WEEKDAY[d.getDay()]
  const lunar = getLunarFull(d)
  const label = getDayLabel(d)
  const holiday = holidaysData[zoomKey]
  let extra = ''
  if (holiday) {
    extra = ` · ${esc(holiday.name)}假期`
  } else if (label.type === 'festival' || label.type === 'term') {
    extra = ` · ${esc(label.text)}`
  } else {
    const term = getCurrentTermName(d)
    if (term) extra = ` · ${term}`
  }
  document.getElementById('zoomDateMain').textContent = `${mm} 月 ${dd} 日`
  document.getElementById('zoomDateSub').textContent = `星期${w} 农历${lunar}${extra}`
}

function renderZoomTodos() {
  if (!zoomKey) return
  zoomTodosEl.innerHTML = buildTodosHtml(zoomKey)
  wireEditInput(zoomTodosEl)
  wireSubtaskEditInput(zoomTodosEl)
  wireSubtaskAddInputs(zoomTodosEl)
}

function openZoom(key, cellEl) {
  zoomKey = key
  renderZoomHeader()
  renderZoomTodos()
  zoomAddInput.value = ''
  dayZoomOverlay.classList.add('open')

  const card = dayZoomOverlay.querySelector('.day-zoom-card')
  card.style.transition = 'none'
  card.style.transform = 'none'
  card.style.opacity = '1'

  if (cellEl) {
    const from = cellEl.getBoundingClientRect()
    const to = card.getBoundingClientRect()
    const scaleX = from.width / to.width
    const scaleY = from.height / to.height
    const dx = (from.left + from.width / 2) - (to.left + to.width / 2)
    const dy = (from.top + from.height / 2) - (to.top + to.height / 2)
    card.style.transform = `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`
    card.style.opacity = '0.5'
    // 强制回流，确保起始状态生效后再过渡到目标状态
    // eslint-disable-next-line no-unused-expressions
    card.offsetHeight
    card.style.transition = 'transform 0.22s cubic-bezier(.2,.85,.3,1), opacity 0.16s ease'
    requestAnimationFrame(() => {
      card.style.transform = 'translate(0, 0) scale(1, 1)'
      card.style.opacity = '1'
    })
  }
}
function closeZoom() {
  const card = dayZoomOverlay.querySelector('.day-zoom-card')
  card.style.transition = 'transform 0.15s ease-in, opacity 0.15s ease-in'
  card.style.transform = 'scale(0.94)'
  card.style.opacity = '0'
  setTimeout(() => {
    zoomKey = null
    dayZoomOverlay.classList.remove('open')
    card.style.transition = 'none'
    card.style.transform = 'none'
    card.style.opacity = '1'
  }, 150)
}

document.getElementById('calGrid').addEventListener('dblclick', (e) => {
  if (e.target.closest('input') || e.target.closest('.cal-todo') || e.target.closest('.cal-add')) return
  const cellEl = e.target.closest('.cal-cell')
  if (!cellEl) return
  openZoom(cellEl.dataset.key, cellEl)
})

document.getElementById('zoomCloseBtn').onclick = closeZoom
dayZoomOverlay.addEventListener('click', (e) => { if (e.target === dayZoomOverlay) closeZoom() })

// ===================== 全局键盘快捷键 =====================
document.addEventListener('keydown', (e) => {
  const activeIsInput = document.activeElement && (document.activeElement.tagName === 'INPUT')

  if (e.key === 'Escape') {
    // 正在输入框里（编辑待办文字/搜索/改日期等），交给输入框自己的 keydown 处理，这里不重复处理
    if (activeIsInput) return
    if (todoCtxMenu.classList.contains('open')) { closeCtxMenu(); return }
    if (ymPicker.classList.contains('open')) { ymPicker.classList.remove('open'); return }
    if (overviewPanel.classList.contains('open')) { overviewPanel.classList.remove('open'); return }
    if (settingsPanel.classList.contains('open')) { settingsPanel.classList.remove('open'); return }
    if (zoomKey) { closeZoom(); return }
    return
  }

  if (activeIsInput) return // 输入框里正常打字/移动光标，不要拦截方向键等

  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (zoomKey || overviewPanel.classList.contains('open')) return // 放大卡片/总览列表打开时不切月，避免背景状态跟当前视图对不上
    viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + (e.key === 'ArrowLeft' ? -1 : 1), 1)
    renderCalendar()
    return
  }

  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
    e.preventDefault()
    const todayKey = keyOf(new Date())
    viewDate = new Date()
    renderCalendar()
    const cellEl = document.querySelector(`.cal-cell[data-key="${todayKey}"]`)
    openZoom(todayKey, cellEl)
    zoomAddInput.focus()
  }
})

zoomAddInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && zoomAddInput.value.trim() && zoomKey) {
    const list = (todosData[zoomKey] || []).slice()
    list.push({ id: genId(), text: zoomAddInput.value.trim(), done: false })
    todosData = { ...todosData, [zoomKey]: list }
    zoomAddInput.value = ''
    saveTodos()
    renderAll()
  } else if (e.key === 'Escape') {
    zoomAddInput.blur()
  }
})

document.getElementById('prevBtn').onclick = () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1); renderCalendar() }
document.getElementById('nextBtn').onclick = () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1); renderCalendar() }
document.getElementById('todayBtn').onclick = () => { viewDate = new Date(); renderCalendar() }

