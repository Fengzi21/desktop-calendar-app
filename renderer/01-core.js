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

// keyOf 的反操作：把 "YYYY-MM-DD" 转回 Date 对象
function dateFromKey(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// 取所有「未勾选」子任务中最晚的截止日（没有则返回 null）。
// 已勾选的子任务视为已完成，其截止日不再影响父任务的截止日。
function getLatestSubDueDate(todo) {
  let latest = null
  const subs = (todo && todo.subtasks) || []
  for (const s of subs) {
    if (s && !s.done && s.dueDate && (!latest || s.dueDate > latest)) latest = s.dueDate
  }
  return latest
}

// 计算一条待办的「有效截止日」：手动截止日与未勾选子任务中最晚的截止日，取较晚者。
// 这样手动设置的截止日优先，但子任务设置更晚的截止日时父任务会自动推进；
// 勾选子任务后该子任务退出计算，父任务会回落到剩余截止日中较晚的那个。
function getEffectiveDueDate(todo) {
  const manual = todo && todo.dueDate
  const latest = getLatestSubDueDate(todo)
  if (manual && latest) return manual > latest ? manual : latest
  return manual || latest
}

// 有子任务时，父任务的完成状态由子任务派生：所有子任务都勾选才勾选。
// 返回派生后的新对象；无子任务时原样返回。同时清除子任务快照（子任务已单独变化）。
function syncParentDoneFromSubtasks(todo) {
  const subs = todo.subtasks || []
  if (!subs.length) return todo
  const allDone = subs.every((s) => !!s.done)
  const next = { ...todo }
  delete next.subDoneSnapshot
  if (next.done === allDone) return next
  next.done = allDone
  return next
}

// 翻转一条待办的完成状态：
// 勾选时记录子任务快照并把所有子任务勾选；
// 取消勾选时先按快照恢复子任务，再按子任务重新派生父任务状态。返回新的 todo 对象。
function toggleTodo(todo) {
  const nextDone = !todo.done
  const subs = (todo.subtasks || []).slice()
  const next = { ...todo, done: nextDone }
  if (nextDone) {
    if (subs.length) {
      next.subDoneSnapshot = subs.map((s) => !!s.done)
      next.subtasks = subs.map((s) => ({ ...s, done: true }))
    }
    return next
  }
  if (todo.subDoneSnapshot) {
    next.subtasks = subs.map((s, i) => ({ ...s, done: !!todo.subDoneSnapshot[i] }))
    delete next.subDoneSnapshot
  }
  return syncParentDoneFromSubtasks(next)
}

// 待办数据的统一读写：取某天的列表（返回一份可安全修改的拷贝），
// 以及把某天（或多天，用于跨天移动）的列表写回 todosData。
// 这两个小函数替代了原本在增删改/拖拽/右键菜单等十几处重复的
// "取列表拷贝 / 写回 todosData" 样板代码。
function getTodoList(key) {
  return (todosData[key] || []).slice()
}
function setTodoList(key, list) {
  todosData = { ...todosData, [key]: list }
}
function setTodoLists(map) {
  todosData = { ...todosData, ...map }
}

function debounce(fn, wait) {
  let timer = null
  return function (...args) {
    clearTimeout(timer)
    timer = setTimeout(() => fn.apply(this, args), wait)
  }
}

// 给新建的待办生成一个轻量唯一 id，用来标记"子任务展开状态"这类跟数组下标无关的 UI 状态，
// 避免删除/拖拽排序导致下标错位后，展开状态记错到别的待办上。
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

const saveTodos = debounce(() => {
  window.api.setTodos(todosData)
}, 300)

// ===================== 待办数据的通用操作 =====================
// 下面几个函数把「取列表 / 改某条待办 / 改子任务 / 写回 / 保存刷新」这些
// 散落在各处的样板代码收拢起来，减少重复、方便后续维护。

// 写操作后的统一收尾：保存到磁盘并刷新界面。
function saveAndRender() {
  saveTodos()
  renderAll()
}

// 新增一条待办到指定日期。
function addTodo(key, text) {
  const list = getTodoList(key)
  list.push({ id: genId(), text: String(text).trim(), done: false })
  setTodoList(key, list)
}

// 修改某条待办：fn 接收该待办的副本并返回新的待办（返回 null 表示放弃修改）。
function updateTodo(key, idx, fn) {
  const list = getTodoList(key)
  const todo = list[idx]
  if (!todo) return
  const next = fn({ ...todo })
  if (next == null) return
  list[idx] = next
  setTodoList(key, list)
}

// 修改某条待办的子任务：fn 接收子任务副本数组并返回新的子任务数组。
// syncParentDone 为 true 时，改完后按子任务重新派生父任务的完成状态。
function updateSubtasks(key, idx, fn, syncParentDone = false) {
  updateTodo(key, idx, (todo) => {
    const subs = fn((todo.subtasks || []).slice())
    if (subs == null) return null
    const next = { ...todo, subtasks: subs }
    return syncParentDone ? syncParentDoneFromSubtasks(next) : next
  })
}

// 删除某条待办。
function removeTodo(key, idx) {
  const list = getTodoList(key)
  list.splice(idx, 1)
  setTodoList(key, list)
}

let viewDate = new Date()
let todosData = {}
let holidaysData = {}
let addingKey = null
let editingItem = null // { key, idx } | null
let editingSubItem = null // { key, idx, sidx } | null，正在编辑的子任务
let expandedTodos = new Set() // 存 "key:idx" 字符串，记录哪些待办的子任务列表是展开的
let addingSubtaskFor = null // { key, idx } | null，记录当前哪条待办正在显示"添加子任务"输入框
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

function buildSubtasksHtml(key, idx, subtasks) {
  const todayKey = keyOf(new Date())
  return subtasks.map((s, sidx) => {
    const isEditingSub = editingSubItem && editingSubItem.key === key && editingSubItem.idx === idx && editingSubItem.sidx === sidx
    if (isEditingSub) {
      return `
        <div class="subtask-item editing" data-key="${key}" data-idx="${idx}" data-sidx="${sidx}">
          <input class="cal-input sub-edit-input" data-key="${key}" data-idx="${idx}" data-sidx="${sidx}" value="${esc(s.text)}" autofocus />
        </div>
      `
    }
    const overdue = !s.done && s.dueDate && s.dueDate < todayKey
    const dueTag = s.dueDate ? `<span class="due-tag">${s.dueDate.slice(5)} 截止</span>` : ''
    return `
      <div class="subtask-item ${s.done ? 'done' : ''} ${overdue ? 'overdue' : ''}" data-key="${key}" data-idx="${idx}" data-sidx="${sidx}">
        <span class="drag sub-drag" title="拖动排序">⋮⋮</span>
        <span class="chk" data-action="sub-toggle">${s.done ? '●' : '○'}</span>
        <span class="txt" data-action="sub-edit">${esc(s.text)}</span>
        ${dueTag}
        <span class="del" data-action="sub-delete">×</span>
      </div>
    `
  }).join('')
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
    // 有设置截止日的，以截止日判断是否过期；没设置的，退回用所在格子的日期兜底判断。
    // 截止日跟随子任务中最晚的日期（getEffectiveDueDate），手动设置的优先。
    const dueDate = getEffectiveDueDate(t)
    const overdue = !t.done && (dueDate ? dueDate < todayKey : isPastDay)
    const dueTag = dueDate ? `<span class="due-tag">${dueDate.slice(5)} 截止</span>` : ''

    const subtasks = t.subtasks || []
    const subDoneCount = subtasks.filter((s) => s.done).length
    const subCountBadge = subtasks.length ? `<span class="sub-count">${subDoneCount}/${subtasks.length}</span>` : ''
    const expandKey = t.id || `${key}:${idx}`
    const isExpanded = expandedTodos.has(expandKey)
    const isAddingSub = !!(addingSubtaskFor && addingSubtaskFor.key === key && addingSubtaskFor.idx === idx)
    const subtaskAddArea = isAddingSub
      ? `<input class="cal-input subtask-add-input" data-key="${key}" data-idx="${idx}" placeholder="添加子任务，回车确认" autofocus>`
      : `<span class="subtask-add-link" data-action="add-subtask" data-key="${key}" data-idx="${idx}">＋ 添加子任务</span>`
    const subtasksBlock = isExpanded ? `
      <div class="subtask-list">
        ${buildSubtasksHtml(key, idx, subtasks)}
        ${subtaskAddArea}
      </div>
    ` : ''

    return `
      <div class="cal-todo ${t.done ? 'done' : ''} ${overdue ? 'overdue' : ''}" data-key="${key}" data-idx="${idx}">
        <span class="drag" title="拖动排序">⋮⋮</span>
        <span class="expand-toggle ${isExpanded ? 'open' : ''} ${subtasks.length ? 'has-subtasks' : ''}" data-action="expand" title="子任务">▸</span>
        <span class="chk" data-action="toggle"${colorStyle}>${t.done ? '●' : '○'}</span>
        <span class="txt" data-action="edit"${colorStyle}>${esc(t.text)}</span>
        ${dueTag}
        ${subCountBadge}
        <span class="del" data-action="delete">×</span>
      </div>
      ${subtasksBlock}
    `
  }).join('')

  if (addingKey === key) {
    html += `<input class="cal-input new-todo-input" data-key="${key}" autofocus />`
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
    const input = grid.querySelector(`input.new-todo-input[data-key="${addingKey}"]`)
    if (input) {
      input.focus()
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.value.trim()) {
          addTodo(addingKey, e.target.value)
          addingKey = null
          saveAndRender()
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
  if (editingSubItem && !zoomKey) {
    wireSubtaskEditInput(grid)
  }
  if (addingSubtaskFor && !zoomKey) {
    wireSubtaskAddInputs(grid)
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
    if (val) updateTodo(key, idx, (todo) => ({ ...todo, text: val }))
    editingItem = null
    saveAndRender()
  }
  editInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { commit() }
    else if (e.key === 'Escape') { editingItem = null; renderAll() }
  })
  editInput.addEventListener('blur', commit)
}

function wireSubtaskEditInput(container) {
  if (!editingSubItem) return
  const editInput = container.querySelector('.sub-edit-input')
  if (!editInput) return
  editInput.focus()
  editInput.select()
  const commit = () => {
    const { key, idx, sidx } = editingSubItem
    const val = editInput.value.trim()
    if (val) updateSubtasks(key, idx, (subs) => { subs[sidx] = { ...subs[sidx], text: val }; return subs })
    editingSubItem = null
    saveAndRender()
  }
  editInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { commit() }
    else if (e.key === 'Escape') { editingSubItem = null; renderAll() }
  })
  editInput.addEventListener('blur', commit)
}

// 新增子任务的输入框：同一时刻全局只会有一个 addingSubtaskFor 处于激活状态
// （点击别处的"+"或"添加子任务"链接都会先清空它），所以这里可以放心直接 focus，
// 不会跟别的输入框抢焦点。
function wireSubtaskAddInputs(container) {
  if (!addingSubtaskFor) return
  const input = container.querySelector('.subtask-add-input')
  if (!input) return
  input.focus()
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      const key = input.dataset.key
      const idx = parseInt(input.dataset.idx, 10)
      updateSubtasks(key, idx, (subs) => { subs.push({ text: e.target.value.trim(), done: false }); return subs }, true)
      addingSubtaskFor = null // 加完就收起输入框，不再常驻显示
      saveAndRender()
    } else if (e.key === 'Escape') {
      addingSubtaskFor = null
      renderAll()
    }
  })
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
  if (addEl) { addingKey = addEl.dataset.key; addingSubtaskFor = null; renderAll(); return }

  const addSubEl = e.target.closest('[data-action="add-subtask"]')
  if (addSubEl) {
    addingSubtaskFor = { key: addSubEl.dataset.key, idx: parseInt(addSubEl.dataset.idx, 10) }
    addingKey = null
    renderAll()
    return
  }

  // 子任务的点击（打勾/编辑/删除）单独处理，子任务条目跟主待办是平级的兄弟节点，
  // 不在 .cal-todo 里面，所以要放在下面 .cal-todo 判断之前先拦一道。
  const subEl = e.target.closest('.subtask-item')
  if (subEl) {
    const key = subEl.dataset.key
    const idx = parseInt(subEl.dataset.idx, 10)
    const sidx = parseInt(subEl.dataset.sidx, 10)
    const action = e.target.dataset.action
    if (action === 'sub-toggle') {
      updateSubtasks(key, idx, (subs) => { subs[sidx] = { ...subs[sidx], done: !subs[sidx].done }; return subs }, true)
      saveAndRender()
    } else if (action === 'sub-delete') {
      updateSubtasks(key, idx, (subs) => { subs.splice(sidx, 1); return subs })
      saveAndRender()
    } else if (action === 'sub-edit') {
      editingSubItem = { key, idx, sidx }
      renderAll()
    }
    return
  }

  const todoEl = e.target.closest('.cal-todo')
  if (todoEl) {
    const key = todoEl.dataset.key
    const idx = parseInt(todoEl.dataset.idx, 10)
    const action = e.target.dataset.action
    if (action === 'toggle') {
      updateTodo(key, idx, toggleTodo)
      saveAndRender()
    } else if (action === 'delete') {
      removeTodo(key, idx)
      saveAndRender()
    } else if (action === 'edit') {
      editingItem = { key, idx }
      renderAll()
    } else if (action === 'expand') {
      const todo = (todosData[key] || [])[idx]
      const expandKey = (todo && todo.id) || `${key}:${idx}`
      if (expandedTodos.has(expandKey)) expandedTodos.delete(expandKey)
      else expandedTodos.add(expandKey)
      renderAll()
    }
  }
}
document.getElementById('calGrid').addEventListener('click', handleTodoAreaClick)
document.getElementById('zoomTodos').addEventListener('click', handleTodoAreaClick)

