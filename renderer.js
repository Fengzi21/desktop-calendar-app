window.addEventListener('error', (e) => { console.error('[渲染进程错误]', e.error || e.message) })
window.addEventListener('unhandledrejection', (e) => { console.error('[未处理的 Promise 错误]', e.reason) })

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function keyOf(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function debounce(fn, wait) {
  let timer = null
  return function (...args) {
    clearTimeout(timer)
    timer = setTimeout(() => fn.apply(this, args), wait)
  }
}

const saveTodos = debounce(() => {
  window.api.setTodos(todosData)
}, 300)

let viewDate = new Date()
let todosData = {}
let holidaysData = {}
let addingKey = null
let editingItem = null // { key, idx } | null
let zoomKey = null // 当前放大显示的日期 key，null 表示未打开
let ctxTarget = null // 右键菜单当前作用的 { key, idx }

// ===================== 农历 / 节气 / 节日（基于 lunar-javascript 库，见 vendor/lunar.js） =====================
const CN_WEEKDAY = ['日', '一', '二', '三', '四', '五', '六']

// 只挑选常用/重要的节日展示，避免小格子里被冷门纪念日刷屏
const FESTIVAL_WHITELIST = new Set([
  '元旦节', '情人节', '妇女节', '植树节', '愚人节', '劳动节', '青年节', '母亲节',
  '儿童节', '父亲节', '建党节', '建军节', '教师节', '国庆节', '万圣节', '感恩节',
  '平安夜', '圣诞节',
  '春节', '元宵节', '龙头节', '端午节', '七夕节', '中秋节', '重阳节', '腊八节', '除夕'
])

function pickFestival(names) {
  for (const n of names) { if (FESTIVAL_WHITELIST.has(n)) return n }
  return null
}

function getLunarFull(date) {
  const lunar = Solar.fromDate(date).getLunar()
  const monthName = (lunar.getMonth() < 0 ? '闰' : '') + lunar.getMonthInChinese() + '月'
  return `${monthName}${lunar.getDayInChinese()}`
}

// 某天所处的「当前节气」（不要求正好是节气交替那天，用于常显，比如「大暑」期间每天都显示）
const validTermNameRe = /^[\u4e00-\u9fa5]+$/
function getCurrentTermName(date) {
  const lunar = Solar.fromDate(date).getLunar()
  const table = lunar.getJieQiTable()
  const t = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const entries = []
  for (const key in table) {
    if (!validTermNameRe.test(key)) continue // 过滤掉库内部用的英文边界key（如 DONG_ZHI）
    const s = table[key]
    entries.push({ time: new Date(s.getYear(), s.getMonth() - 1, s.getDay()).getTime(), name: key })
  }
  entries.sort((a, b) => a.time - b.time)
  let current = null
  for (const item of entries) {
    if (item.time <= t) current = item
    else break
  }
  return current ? current.name : null
}

function getDayLabel(date) {
  const solar = Solar.fromDate(date)
  const lunar = solar.getLunar()

  const fest = pickFestival(solar.getFestivals()) || pickFestival(lunar.getFestivals())
  if (fest) return { text: fest, type: 'festival' }

  const jq = lunar.getJieQi()
  if (jq) return { text: jq, type: 'term' }

  const monthName = (lunar.getMonth() < 0 ? '闰' : '') + lunar.getMonthInChinese() + '月'
  const text = lunar.getDay() === 1 ? monthName : lunar.getDayInChinese()
  return { text, type: 'plain' }
}

function renderTitleSub() {
  const today = new Date()
  const y = today.getFullYear(), m = today.getMonth() + 1, d = today.getDate()
  const w = CN_WEEKDAY[today.getDay()]
  const lunar = getLunarFull(today)
  const label = getDayLabel(today)
  const holiday = holidaysData[keyOf(today)]
  let extra = ''
  if (holiday) {
    extra = ` <span class="hl-holiday">· ${esc(holiday.name)}假期</span>`
  } else if (label.type === 'festival' || label.type === 'term') {
    extra = ` <span class="hl">· ${esc(label.text)}</span>`
  } else {
    const term = getCurrentTermName(today)
    if (term) extra = ` <span class="hl-term">· ${esc(term)}</span>`
  }
  document.getElementById('titleSub').innerHTML =
    `${y} 年 ${m} 月 ${d} 日 星期${w} 农历${esc(lunar)}${extra}`
}

function buildTodosHtml(key) {
  const todos = todosData[key] || []
  const todayKey = keyOf(new Date())
  const isPastDay = key < todayKey
  let html = todos.map((t, idx) => {
    const isEditing = editingItem && editingItem.key === key && editingItem.idx === idx
    if (isEditing) {
      return `
        <div class="cal-todo editing" data-key="${key}" data-idx="${idx}">
          <input class="cal-input cal-edit-input" data-key="${key}" data-idx="${idx}" value="${esc(t.text)}" autofocus />
        </div>
      `
    }
    const colorStyle = t.color ? ` style="color:${t.color}"` : ''
    // 有设置截止日的，以截止日判断是否过期；没设置的，退回用所在格子的日期兜底判断
    const overdue = !t.done && (t.dueDate ? t.dueDate < todayKey : isPastDay)
    const dueTag = t.dueDate ? `<span class="due-tag">${t.dueDate.slice(5)} 截止</span>` : ''
    return `
      <div class="cal-todo ${t.done ? 'done' : ''} ${overdue ? 'overdue' : ''}" data-key="${key}" data-idx="${idx}">
        <span class="drag" title="拖动排序">⋮⋮</span>
        <span class="chk" data-action="toggle"${colorStyle}>${t.done ? '●' : '○'}</span>
        <span class="txt" data-action="edit"${colorStyle}>${esc(t.text)}</span>
        ${dueTag}
        <span class="del" data-action="delete">×</span>
      </div>
    `
  }).join('')

  if (addingKey === key) {
    html += `<input class="cal-input" data-key="${key}" autofocus />`
  }
  return html
}

function renderWeekdays() {
  const days = ['日', '一', '二', '三', '四', '五', '六']
  const html = days.map((d, i) => `<span class="${i === 0 || i === 6 ? 'weekend' : ''}">${d}</span>`).join('')
  document.getElementById('weekdaysRow').innerHTML = html
}

function renderCalendar() {
  const today = new Date()
  const y = viewDate.getFullYear()
  const m = viewDate.getMonth()
  document.getElementById('titleMain').textContent = `${y} 年 ${m + 1} 月`
  renderTitleSub()

  const firstDay = new Date(y, m, 1)
  const startOffset = firstDay.getDay()
  const gridStart = new Date(y, m, 1 - startOffset)

  const grid = document.getElementById('calGrid')
  let html = ''
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart)
    d.setDate(gridStart.getDate() + i)
    const key = keyOf(d)
    const isToday = keyOf(today) === key
    const isOtherMonth = d.getMonth() !== m
    const label = getDayLabel(d)
    const labelClass = label.type === 'festival' ? 'festival' : (label.type === 'term' ? 'term' : '')
    const isHoliday = !!holidaysData[key]
    const todosHtml = buildTodosHtml(key)

    html += `
      <div class="cal-cell ${isToday ? 'today' : ''} ${isOtherMonth ? 'other-month' : ''} ${isHoliday ? 'holiday' : ''}" data-key="${key}">
        ${isHoliday ? '<span class="holiday-badge">休</span>' : ''}
        <div class="cal-date">
          <span class="num">${d.getDate()}</span>
          <span class="lunar ${labelClass}">${esc(label.text)}</span>
          <span class="spacer"></span>
          <span class="cal-add" data-action="add" data-key="${key}">＋</span>
        </div>
        <div class="cal-todos">${todosHtml}</div>
      </div>
    `
  }
  grid.innerHTML = html

  if (addingKey) {
    const input = grid.querySelector(`input[data-key="${addingKey}"]`)
    if (input) {
      input.focus()
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.value.trim()) {
          const list = (todosData[addingKey] || []).slice()
          list.push({ text: e.target.value.trim(), done: false })
          todosData = { ...todosData, [addingKey]: list }
          addingKey = null
          saveTodos()
          renderAll()
        } else if (e.key === 'Escape') {
          addingKey = null
          renderAll()
        }
      })
      input.addEventListener('blur', () => { addingKey = null; renderAll() })
    }
  }

  // 放大卡片打开时，编辑操作只应该发生在放大卡片里；
  // 如果小格子这边也去 focus 一次同一个输入框，会跟放大卡片抢焦点，
  // 互相触发 blur -> 自动提交 -> 立刻退出编辑，导致「点了没反应」。
  if (editingItem && !zoomKey) {
    wireEditInput(grid)
  }

  if (zoomKey) renderZoomTodos()
}

function wireEditInput(container) {
  if (!editingItem) return
  const editInput = container.querySelector('.cal-edit-input')
  if (!editInput) return
  editInput.focus()
  editInput.select()
  const commit = () => {
    const { key, idx } = editingItem
    const val = editInput.value.trim()
    const list = (todosData[key] || []).slice()
    if (val) list[idx] = { ...list[idx], text: val }
    todosData = { ...todosData, [key]: list }
    editingItem = null
    saveTodos()
    renderAll()
  }
  editInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { commit() }
    else if (e.key === 'Escape') { editingItem = null; renderAll() }
  })
  editInput.addEventListener('blur', commit)
}

// renderAll：同时刷新小格子和（如果打开的话）放大浮层，避免两处数据不同步
function renderAll() {
  renderCalendar()
  if (overviewPanel.classList.contains('open')) {
    renderOverview()
  }
}

// 统一的待办点击处理：同时适配小格子和放大浮层里的待办（结构一致）
function handleTodoAreaClick(e) {
  const addEl = e.target.closest('[data-action="add"]')
  if (addEl) { addingKey = addEl.dataset.key; renderAll(); return }

  const todoEl = e.target.closest('.cal-todo')
  if (todoEl) {
    const key = todoEl.dataset.key
    const idx = parseInt(todoEl.dataset.idx, 10)
    const action = e.target.dataset.action
    const list = (todosData[key] || []).slice()
    if (action === 'toggle') {
      list[idx] = { ...list[idx], done: !list[idx].done }
      todosData = { ...todosData, [key]: list }
      saveTodos(); renderAll()
    } else if (action === 'delete') {
      list.splice(idx, 1)
      todosData = { ...todosData, [key]: list }
      saveTodos(); renderAll()
    } else if (action === 'edit') {
      editingItem = { key, idx }
      renderAll()
    }
  }
}
document.getElementById('calGrid').addEventListener('click', handleTodoAreaClick)
document.getElementById('zoomTodos').addEventListener('click', handleTodoAreaClick)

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

document.getElementById('ctxDeleteBtn').onclick = () => {
  if (!ctxTarget) return
  const list = (todosData[ctxTarget.key] || []).slice()
  list.splice(ctxTarget.idx, 1)
  todosData = { ...todosData, [ctxTarget.key]: list }
  saveTodos(); renderAll()
  closeCtxMenu()
}
document.getElementById('ctxCancelBtn').onclick = closeCtxMenu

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
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && zoomKey && document.activeElement.tagName !== 'INPUT') closeZoom()
})

zoomAddInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && zoomAddInput.value.trim() && zoomKey) {
    const list = (todosData[zoomKey] || []).slice()
    list.push({ text: zoomAddInput.value.trim(), done: false })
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

// ===================== 年月选择器 =====================
const ymPicker = document.getElementById('ymPicker')
const ymYearLabel = document.getElementById('ymYearLabel')
const ymMonthGrid = document.getElementById('ymMonthGrid')
let ymPickerYear = viewDate.getFullYear()

function renderYmPicker() {
  ymYearLabel.textContent = `${ymPickerYear} 年`
  const curYear = viewDate.getFullYear()
  const curMonth = viewDate.getMonth()
  ymMonthGrid.innerHTML = Array.from({ length: 12 }, (_, i) => {
    const active = ymPickerYear === curYear && i === curMonth
    return `<span class="ym-month ${active ? 'active' : ''}" data-month="${i}">${i + 1} 月</span>`
  }).join('')
}

document.getElementById('ymBtn').onclick = () => {
  ymPickerYear = viewDate.getFullYear()
  renderYmPicker()
  ymPicker.classList.toggle('open')
}
document.getElementById('ymPrevYear').onclick = () => { ymPickerYear -= 1; renderYmPicker() }
document.getElementById('ymNextYear').onclick = () => { ymPickerYear += 1; renderYmPicker() }
ymMonthGrid.addEventListener('click', (e) => {
  const el = e.target.closest('.ym-month')
  if (!el) return
  viewDate = new Date(ymPickerYear, parseInt(el.dataset.month, 10), 1)
  renderCalendar()
  ymPicker.classList.remove('open')
})
document.getElementById('closeBtn').onclick = () => { window.api.closeWindow() }

// ===================== 默认值 =====================
const DEFAULT_THEME = {
  fontScale: 1,
  colorHeader: '#e9eefc',
  colorWeekday: '#c3cdea',
  colorWeekend: '#8fc7ff',
  colorDate: '#ffffff',
  colorLunar: '#aebadd',
  colorFestival: '#ffcf6b',
  colorTerm: '#32cd32',
  colorTodo: '#eef1fb',
  borderColor: '#9fbfff',
  borderOpacity: 0.18,
  borderWidth: 1,
  cellGap: 1
}

function hexToRgba(hex, alpha) {
  const h = hex.replace('#', '')
  const r = parseInt(h.substring(0, 2), 16)
  const g = parseInt(h.substring(2, 4), 16)
  const b = parseInt(h.substring(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

// ===================== 设置面板 =====================
const settingsBtn = document.getElementById('settingsBtn')
const settingsPanel = document.getElementById('settingsPanel')
const bgImageEl = document.getElementById('bgImage')
const bgOverlayEl = document.getElementById('bgOverlay')
const opacitySlider = document.getElementById('opacitySlider')
const opacityVal = document.getElementById('opacityVal')
const fontScaleSlider = document.getElementById('fontScaleSlider')
const fontScaleVal = document.getElementById('fontScaleVal')
const borderOpacitySlider = document.getElementById('borderOpacitySlider')
const borderOpacityVal = document.getElementById('borderOpacityVal')
const borderWidthSlider = document.getElementById('borderWidthSlider')
const borderWidthVal = document.getElementById('borderWidthVal')
const cellGapSlider = document.getElementById('cellGapSlider')
const cellGapVal = document.getElementById('cellGapVal')

const colorFieldIds = ['colorHeader','colorWeekday','colorWeekend','colorDate','colorLunar','colorFestival','colorTerm','colorTodo']

let currentConfig = { bgOpacity: 0.42, bgImage: null, theme: { ...DEFAULT_THEME } }

function applyTheme(theme) {
  const root = document.documentElement.style
  root.setProperty('--font-scale', theme.fontScale)
  root.setProperty('--color-header', theme.colorHeader)
  root.setProperty('--color-weekday', theme.colorWeekday)
  root.setProperty('--color-weekend', theme.colorWeekend)
  root.setProperty('--color-date', theme.colorDate)
  root.setProperty('--color-lunar', theme.colorLunar)
  root.setProperty('--color-festival', theme.colorFestival)
  root.setProperty('--color-term', theme.colorTerm)
  root.setProperty('--color-todo', theme.colorTodo)
  root.setProperty('--border-color', hexToRgba(theme.borderColor, theme.borderOpacity))
  root.setProperty('--border-width', theme.borderWidth + 'px')
  root.setProperty('--cell-gap', theme.cellGap + 'px')

  fontScaleSlider.value = theme.fontScale
  fontScaleVal.textContent = theme.fontScale.toFixed(2) + 'x'
  colorFieldIds.forEach((id) => { document.getElementById(id).value = theme[id] })
  document.getElementById('borderColor').value = theme.borderColor
  borderOpacitySlider.value = theme.borderOpacity
  borderOpacityVal.textContent = Math.round(theme.borderOpacity * 100) + '%'
  borderWidthSlider.value = theme.borderWidth
  borderWidthVal.textContent = theme.borderWidth + 'px'
  cellGapSlider.value = theme.cellGap
  cellGapVal.textContent = theme.cellGap + 'px'
}

function applyConfig(cfg) {
  currentConfig = { ...cfg, theme: { ...DEFAULT_THEME, ...(cfg.theme || {}) } }
  bgOverlayEl.style.opacity = currentConfig.bgOpacity
  opacitySlider.value = currentConfig.bgOpacity
  opacityVal.textContent = Math.round(currentConfig.bgOpacity * 100) + '%'
  if (currentConfig.bgImage) {
    bgImageEl.style.backgroundImage = `url("file://${currentConfig.bgImage}")`
  } else {
    bgImageEl.style.backgroundImage = 'none'
  }
  applyTheme(currentConfig.theme)
}

const persistTheme = debounce((theme) => { window.api.setConfig({ theme }) }, 250)

function updateTheme(partial) {
  const nextTheme = { ...currentConfig.theme, ...partial }
  currentConfig = { ...currentConfig, theme: nextTheme }
  applyTheme(nextTheme)
  persistTheme(nextTheme)
}

settingsBtn.onclick = () => { settingsPanel.classList.toggle('open') }

document.getElementById('chooseBgBtn').onclick = async () => {
  const filePath = await window.api.chooseBgImage()
  if (filePath) {
    const next = await window.api.setConfig({ bgImage: filePath })
    applyConfig(next)
  }
}
document.getElementById('clearBgBtn').onclick = async () => {
  const next = await window.api.setConfig({ bgImage: null })
  applyConfig(next)
}
const saveBgOpacity = debounce((val) => { window.api.setConfig({ bgOpacity: val }) }, 300)
opacitySlider.oninput = (e) => {
  const val = parseFloat(e.target.value)
  bgOverlayEl.style.opacity = val
  opacityVal.textContent = Math.round(val * 100) + '%'
  saveBgOpacity(val)
}

fontScaleSlider.oninput = (e) => updateTheme({ fontScale: parseFloat(e.target.value) })
colorFieldIds.forEach((id) => {
  document.getElementById(id).oninput = (e) => updateTheme({ [id]: e.target.value })
})
document.getElementById('borderColor').oninput = (e) => updateTheme({ borderColor: e.target.value })
borderOpacitySlider.oninput = (e) => updateTheme({ borderOpacity: parseFloat(e.target.value) })
borderWidthSlider.oninput = (e) => updateTheme({ borderWidth: parseFloat(e.target.value) })
cellGapSlider.oninput = (e) => updateTheme({ cellGap: parseFloat(e.target.value) })

document.getElementById('resetThemeBtn').onclick = () => updateTheme({ ...DEFAULT_THEME })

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

function renderOverview() {
  const todayKey = keyOf(new Date())
  const items = []
  for (const key in todosData) {
    (todosData[key] || []).forEach((t, idx) => {
      if (t.done && !showDoneInOverview) return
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
    overviewList.innerHTML = `<div class="overview-empty">${showDoneInOverview ? '还没有任何代办' : '没有未完成的代办 🎉'}</div>`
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

// ===================== 初始化 =====================
async function init() {
  renderWeekdays()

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
