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
  const sourceList = getTodoList(srcKey)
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
    setTodoList(targetKey, sourceList)
  } else {
    const destList = getTodoList(targetKey)
    destList.splice(targetIdx, 0, moved)
    setTodoLists({ [srcKey]: sourceList, [targetKey]: destList })
  }
  saveTodos()
  renderAll()
}

// 子任务拖拽排序：只允许在同一条待办的子任务列表内部重新排序，不跨待办、不跨天
let subManualDrag = null // { key, idx, subIdx, ghost, offsetX, offsetY }

function clearSubDragOverStyles() {
  document.querySelectorAll('.subtask-item.drag-over-top, .subtask-item.drag-over-bottom').forEach((el) => {
    el.classList.remove('drag-over-top', 'drag-over-bottom')
  })
}

function onSubDragMove(e) {
  if (!subManualDrag) return
  const { ghost, offsetX, offsetY, key, idx } = subManualDrag
  ghost.style.left = (e.clientX - offsetX) + 'px'
  ghost.style.top = (e.clientY - offsetY) + 'px'

  ghost.style.display = 'none'
  const elUnder = document.elementFromPoint(e.clientX, e.clientY)
  ghost.style.display = ''
  clearSubDragOverStyles()

  const subUnder = elUnder && elUnder.closest('.subtask-item')
  if (!subUnder || subUnder.classList.contains('editing')) return
  // 只有落在「同一条待办」的子任务上才显示插入指示线，跨待办/跨天的位置直接忽略
  if (subUnder.dataset.key !== key || subUnder.dataset.idx !== String(idx)) return

  const r = subUnder.getBoundingClientRect()
  const before = (e.clientY - r.top) < r.height / 2
  subUnder.classList.add(before ? 'drag-over-top' : 'drag-over-bottom')
}

function onSubDragEnd(e) {
  document.removeEventListener('pointermove', onSubDragMove)
  if (!subManualDrag) return
  const { key, idx, subIdx, ghost } = subManualDrag
  ghost.remove()
  document.querySelectorAll('.subtask-item.dragging').forEach((el) => el.classList.remove('dragging'))

  ghost.style.display = 'none'
  const elUnder = document.elementFromPoint(e.clientX, e.clientY)
  const subUnder = elUnder && elUnder.closest('.subtask-item')
  clearSubDragOverStyles()
  subManualDrag = null

  if (!subUnder || subUnder.classList.contains('editing')) return
  if (subUnder.dataset.key !== key || subUnder.dataset.idx !== String(idx)) return

  const targetSidx = parseInt(subUnder.dataset.sidx, 10)
  const before = subUnder.classList.contains('drag-over-top')
  moveSubtask(key, idx, subIdx, before ? targetSidx : targetSidx + 1)
}

function moveSubtask(key, idx, srcSidx, destSidx) {
  const list = getTodoList(key)
  const todo = list[idx]
  if (!todo) return
  const subs = (todo.subtasks || []).slice()
  const [moved] = subs.splice(srcSidx, 1)
  if (!moved) return
  let target = destSidx
  if (srcSidx < target) target -= 1
  subs.splice(target, 0, moved)
  list[idx] = { ...todo, subtasks: subs }
  setTodoList(key, list)
  saveTodos()
  renderAll()
}

document.addEventListener('pointerdown', (e) => {
  const handle = e.target.closest('.drag')
  if (!handle) return

  // 子任务的拖拽手柄单独走一套逻辑（组内排序），跟待办本身的拖拽区分开
  const subEl = handle.closest('.subtask-item')
  if (subEl) {
    if (subEl.classList.contains('editing')) return
    e.preventDefault()

    const rect = subEl.getBoundingClientRect()
    const ghost = subEl.cloneNode(true)
    ghost.classList.add('drag-ghost')
    ghost.style.width = rect.width + 'px'
    ghost.style.left = rect.left + 'px'
    ghost.style.top = rect.top + 'px'
    document.body.appendChild(ghost)

    subManualDrag = {
      key: subEl.dataset.key,
      idx: parseInt(subEl.dataset.idx, 10),
      subIdx: parseInt(subEl.dataset.sidx, 10),
      ghost,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top
    }
    subEl.classList.add('dragging')

    document.addEventListener('pointermove', onSubDragMove)
    document.addEventListener('pointerup', onSubDragEnd, { once: true })
    return
  }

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
  const subEl = e.target.closest('.subtask-item')
  if (subEl && !subEl.classList.contains('editing')) {
    e.preventDefault()
    const key = subEl.dataset.key
    const idx = parseInt(subEl.dataset.idx, 10)
    const sidx = parseInt(subEl.dataset.sidx, 10)
    ctxTarget = { key, idx, subIdx: sidx }
    const todo = (todosData[key] || [])[idx]
    const sub = todo && (todo.subtasks || [])[sidx]
    ctxDueDate.value = (sub && sub.dueDate) || ''
    ctxMoveDate.value = key
    document.getElementById('ctxMoveLabel').textContent = '移动到（转为独立待办）'
    document.getElementById('ctxRepeatSelect').value = 'none'
    document.getElementById('ctxRepeatCustomRow').style.display = 'none'
    document.getElementById('ctxRepeatCountRow').style.display = 'none'
    document.getElementById('ctxMoveRow').style.display = 'flex'
    document.getElementById('ctxRepeatSection').style.display = 'none'
    document.getElementById('ctxDeleteBtn').textContent = '删除子任务'
    openCtxMenu(e.clientX, e.clientY)
    return
  }

  const todoEl = e.target.closest('.cal-todo')
  if (!todoEl || todoEl.classList.contains('editing')) return
  e.preventDefault()
  ctxTarget = { key: todoEl.dataset.key, idx: parseInt(todoEl.dataset.idx, 10), subIdx: null }
  ctxMoveDate.value = ctxTarget.key
  document.getElementById('ctxMoveLabel').textContent = '移动到'
  const t = (todosData[ctxTarget.key] || [])[ctxTarget.idx]
  ctxDueDate.value = getEffectiveDueDate(t) || ''
  document.getElementById('ctxRepeatSelect').value = 'none'
  document.getElementById('ctxRepeatCustomRow').style.display = 'none'
  document.getElementById('ctxRepeatCountRow').style.display = 'none'
  document.getElementById('ctxMoveRow').style.display = 'flex'
  document.getElementById('ctxRepeatSection').style.display = 'block'
  document.getElementById('ctxDeleteBtn').textContent = '删除待办'
  openCtxMenu(e.clientX, e.clientY)
}
document.getElementById('calGrid').addEventListener('contextmenu', handleTodoContextMenu)
document.getElementById('zoomTodos').addEventListener('contextmenu', handleTodoContextMenu)

// 右键菜单目标的统一读写：ctxTarget.subIdx 有值时操作的是子任务，否则操作主待办本身。
// 颜色/截止日/删除这几项子任务和主待办通用，靠这两个小函数避免重复写两遍分支判断。
function updateCtxTarget(patch) {
  if (!ctxTarget) return
  const list = getTodoList(ctxTarget.key)
  const todo = list[ctxTarget.idx]
  if (!todo) return
  if (ctxTarget.subIdx != null) {
    const subs = (todo.subtasks || []).slice()
    if (!subs[ctxTarget.subIdx]) return
    subs[ctxTarget.subIdx] = { ...subs[ctxTarget.subIdx], ...patch }
    list[ctxTarget.idx] = { ...todo, subtasks: subs }
  } else {
    list[ctxTarget.idx] = { ...todo, ...patch }
  }
  setTodoList(ctxTarget.key, list)
}
function deleteCtxTarget() {
  if (!ctxTarget) return
  const list = getTodoList(ctxTarget.key)
  const todo = list[ctxTarget.idx]
  if (!todo) return
  if (ctxTarget.subIdx != null) {
    const subs = (todo.subtasks || []).slice()
    subs.splice(ctxTarget.subIdx, 1)
    list[ctxTarget.idx] = { ...todo, subtasks: subs }
  } else {
    list.splice(ctxTarget.idx, 1)
  }
  setTodoList(ctxTarget.key, list)
}

document.addEventListener('click', (e) => {
  if (todoCtxMenu.classList.contains('open') && !todoCtxMenu.contains(e.target)) closeCtxMenu()
})

todoCtxMenu.querySelectorAll('.ctx-color').forEach((el) => {
  el.onclick = () => {
    if (!ctxTarget) return
    updateCtxTarget({ color: el.dataset.color || null })
    saveTodos(); renderAll()
    closeCtxMenu()
  }
})

ctxMoveDate.onchange = () => {
  if (!ctxTarget) { closeCtxMenu(); return }
  const newKey = ctxMoveDate.value
  if (!newKey || newKey === ctxTarget.key) { closeCtxMenu(); return }

  if (ctxTarget.subIdx != null) {
    // 子任务本身不能"挂在"另一天的待办上（那一天不一定有同名待办），
    // 所以移动子任务＝把它从原待办的子任务列表里摘掉，在目标日期新建一条独立待办，
    // 文字/完成状态/颜色/截止日都带过去。
    const sourceList = getTodoList(ctxTarget.key)
    const todo = sourceList[ctxTarget.idx]
    if (!todo) { closeCtxMenu(); return }
    const subs = (todo.subtasks || []).slice()
    const [movedSub] = subs.splice(ctxTarget.subIdx, 1)
    if (!movedSub) { closeCtxMenu(); return }
    sourceList[ctxTarget.idx] = { ...todo, subtasks: subs }

    const destList = getTodoList(newKey)
    destList.push({
      id: genId(),
      text: movedSub.text,
      done: !!movedSub.done,
      ...(movedSub.color ? { color: movedSub.color } : {}),
      ...(movedSub.dueDate ? { dueDate: movedSub.dueDate } : {})
    })
    setTodoLists({ [ctxTarget.key]: sourceList, [newKey]: destList })
  } else {
    const sourceList = getTodoList(ctxTarget.key)
    const [moved] = sourceList.splice(ctxTarget.idx, 1)
    if (!moved) { closeCtxMenu(); return }
    const destList = getTodoList(newKey)
    destList.push(moved)
    setTodoLists({ [ctxTarget.key]: sourceList, [newKey]: destList })
  }

  saveTodos()
  const [ny, nm] = newKey.split('-').map(Number)
  if (ny !== viewDate.getFullYear() || nm - 1 !== viewDate.getMonth()) {
    viewDate = new Date(ny, nm - 1, 1)
  }
  renderAll()
  closeCtxMenu()
}

ctxDueDate.onchange = () => {
  if (!ctxTarget) return
  updateCtxTarget({ dueDate: ctxDueDate.value || null })
  saveTodos(); renderAll()
  closeCtxMenu()
}

ctxClearDueBtn.onclick = () => {
  if (!ctxTarget) return
  updateCtxTarget({ dueDate: null })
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
  if (!ctxTarget || ctxTarget.subIdx != null) return
  const repeatType = document.getElementById('ctxRepeatSelect').value
  if (repeatType === 'none') return

  const list = todosData[ctxTarget.key] || []
  const todo = list[ctxTarget.idx]
  if (!todo) return

  const anchor = dateFromKey(ctxTarget.key)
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
  deleteCtxTarget()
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
  const d = dateFromKey(zoomKey)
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
  document.getElementById('zoomDateMain').textContent = `${d.getMonth() + 1} 月 ${d.getDate()} 日`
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
    const list = getTodoList(zoomKey)
    list.push({ id: genId(), text: zoomAddInput.value.trim(), done: false })
    setTodoList(zoomKey, list)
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

