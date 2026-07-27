// ===================== 农历算法(1900-2100 通用算法) =====================
const lunarInfo = [
0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,
0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,
0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,
0x06566,0x0d4a0,0x0ea50,0x06e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,
0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,
0x06ca0,0x0b550,0x15355,0x04da0,0x0a5d0,0x14573,0x052d0,0x0a9a8,0x0e950,0x06aa0,
0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,
0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b5a0,0x195a6,
0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,
0x04af5,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x055c0,0x0ab60,0x096d5,0x092e0,
0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,
0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,
0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,
0x05aa0,0x076a3,0x096d0,0x04afb,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,
0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0,
0x14b63,0x09370,0x049f8,0x04970,0x064b0,0x168a6,0x0ea50,0x06b20,0x1a6c4,0x0aae0,
0x0a2e0,0x0d2e3,0x0c960,0x0d557,0x0d4a0,0x0da50,0x05d55,0x056a0,0x0a6d0,0x055d4,
0x052d0,0x0a9b8,0x0a950,0x0b4a0,0x0b6a6,0x0ad50,0x055a0,0x0aba4,0x0a5b0,0x052b0,
0x0b273,0x06930,0x07337,0x06aa0,0x0ad50,0x14b55,0x04b60,0x0a570,0x054e4,0x0d160,
0x0e968,0x0d520,0x0daa0,0x16aa6,0x056d0,0x04ae0,0x0a9d4,0x0a2d0,0x0d150,0x0f252,
0x0d520
]

function lYearDays(y) {
  let sum = 348
  for (let i = 0x8000; i > 0x8; i >>= 1) sum += (lunarInfo[y - 1900] & i) ? 1 : 0
  return sum + leapDays(y)
}
function leapMonth(y) { return lunarInfo[y - 1900] & 0xf }
function leapDays(y) { return leapMonth(y) ? ((lunarInfo[y - 1900] & 0x10000) ? 30 : 29) : 0 }
function monthDays(y, m) { return (lunarInfo[y - 1900] & (0x10000 >> m)) ? 30 : 29 }

function solar2lunar(y, m, d) {
  const baseDate = Date.UTC(1900, 0, 31)
  const objDate = Date.UTC(y, m - 1, d)
  let offset = Math.floor((objDate - baseDate) / 86400000)
  let lunarYear = 1900
  let daysOfYear = 0
  for (; lunarYear < 2101 && offset > 0; lunarYear++) {
    daysOfYear = lYearDays(lunarYear)
    offset -= daysOfYear
  }
  if (offset < 0) { offset += daysOfYear; lunarYear-- }
  const leap = leapMonth(lunarYear)
  let isLeap = false
  let lunarMonth = 1
  let daysOfMonth = 0
  for (; lunarMonth < 13 && offset > 0; lunarMonth++) {
    if (leap > 0 && lunarMonth === leap + 1 && !isLeap) {
      lunarMonth--
      isLeap = true
      daysOfMonth = leapDays(lunarYear)
    } else {
      daysOfMonth = monthDays(lunarYear, lunarMonth)
    }
    if (isLeap && lunarMonth === leap + 1) isLeap = false
    offset -= daysOfMonth
  }
  if (offset === 0 && leap > 0 && lunarMonth === leap + 1) {
    if (isLeap) { isLeap = false } else { isLeap = true; lunarMonth-- }
  }
  if (offset < 0) { offset += daysOfMonth; lunarMonth-- }
  const lunarDay = offset + 1
  return { lYear: lunarYear, lMonth: lunarMonth, lDay: lunarDay, isLeap }
}

const lunarDayNames = ['初一','初二','初三','初四','初五','初六','初七','初八','初九','初十',
  '十一','十二','十三','十四','十五','十六','十七','十八','十九','二十',
  '廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十']
const lunarMonthNames = ['正月','二月','三月','四月','五月','六月','七月','八月','九月','十月','冬月','腊月']

const lunarFestival = {
  '1-1': '春节', '1-15': '元宵节', '2-2': '龙抬头', '5-5': '端午节',
  '7-7': '七夕', '7-15': '中元节', '8-15': '中秋节', '9-9': '重阳节', '12-8': '腊八节'
}
const solarFestival = {
  '1-1': '元旦', '2-14': '情人节', '3-8': '妇女节', '3-12': '植树节', '4-1': '愚人节',
  '5-1': '劳动节', '5-4': '青年节', '6-1': '儿童节', '7-1': '建党节', '8-1': '建军节',
  '9-10': '教师节', '10-1': '国庆节', '12-25': '圣诞节'
}

const termNames = ['小寒','大寒','立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满',
  '芒种','夏至','小暑','大暑','立秋','处暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至']
const termOffsets = [0,21208,42467,63836,85337,107014,128867,150921,173149,195551,218072,240693,
  263343,285989,308563,331033,353350,375494,397447,419210,440795,462224,483532,504758]

function getTermDate(y, n) {
  const baseUtc = Date.UTC(1900, 0, 6, 2, 5)
  const t = baseUtc + (31556925974.7 * (y - 1900) + termOffsets[n]) * 60000
  const bj = new Date(t + 8 * 3600 * 1000)
  return { m: bj.getUTCMonth() + 1, d: bj.getUTCDate() }
}

const termCache = {}
function getTermMapForYear(y) {
  if (termCache[y]) return termCache[y]
  const map = {}
  for (let n = 0; n < 24; n++) {
    const { m, d } = getTermDate(y, n)
    map[`${m}-${d}`] = termNames[n]
  }
  termCache[y] = map
  return map
}

function getDayLabel(date) {
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate()
  const solarKey = `${m}-${d}`
  if (solarFestival[solarKey]) return { text: solarFestival[solarKey], type: 'festival' }

  const { lYear, lMonth, lDay, isLeap } = solar2lunar(y, m, d)
  const lunarKey = `${lMonth}-${lDay}`
  if (!isLeap && lunarFestival[lunarKey]) return { text: lunarFestival[lunarKey], type: 'festival' }
  if (!isLeap && lMonth === 12) {
    const dim = monthDays(lYear, 12)
    if (lDay === dim) return { text: '除夕', type: 'festival' }
  }

  const termMap = getTermMapForYear(y)
  if (termMap[solarKey]) return { text: termMap[solarKey], type: 'term' }

  const monthLabel = (isLeap ? '闰' : '') + lunarMonthNames[lMonth - 1]
  const text = lDay === 1 ? monthLabel : lunarDayNames[lDay - 1]
  return { text, type: 'plain' }
}

// ===================== 状态 =====================
let viewDate = new Date()
let todosData = {}
let addingKey = null
let editingItem = null // { key, idx } | null
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const pad = (n) => String(n).padStart(2, '0')
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
}

async function saveTodos() {
  await window.api.setTodos(todosData)
}

function renderWeekdays() {
  const row = document.getElementById('weekdaysRow')
  row.innerHTML = WEEKDAYS.map((w, i) => `<div class="${i >= 5 ? 'weekend' : ''}">${w}</div>`).join('')
}

const CN_WEEKDAY = ['日', '一', '二', '三', '四', '五', '六']

function getLunarFull(date) {
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate()
  const { lMonth, lDay, isLeap } = solar2lunar(y, m, d)
  const monthName = (isLeap ? '闰' : '') + lunarMonthNames[lMonth - 1]
  const dayName = lunarDayNames[lDay - 1]
  return `${monthName}${dayName}`
}

function renderTitleSub() {
  const today = new Date()
  const y = today.getFullYear(), m = today.getMonth() + 1, d = today.getDate()
  const w = CN_WEEKDAY[today.getDay()]
  const lunar = getLunarFull(today)
  const label = getDayLabel(today)
  let extra = ''
  if (label.type === 'festival' || label.type === 'term') {
    extra = ` <span class="hl">· ${esc(label.text)}</span>`
  }
  document.getElementById('titleSub').innerHTML =
    `${y}年${m}月${d}日 星期${w} 农历${esc(lunar)}${extra}`
}

function renderCalendar() {
  const today = new Date()
  const y = viewDate.getFullYear()
  const m = viewDate.getMonth()
  document.getElementById('titleMain').textContent = `${y}年${m + 1}月`
  renderTitleSub()

  const firstDay = new Date(y, m, 1)
  const startOffset = (firstDay.getDay() + 6) % 7
  const gridStart = new Date(y, m, 1 - startOffset)

  const grid = document.getElementById('calGrid')
  let html = ''
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart)
    d.setDate(gridStart.getDate() + i)
    const key = keyOf(d)
    const isToday = keyOf(today) === key
    const isOtherMonth = d.getMonth() !== m
    const todos = todosData[key] || []
    const label = getDayLabel(d)
    const labelClass = label.type === 'festival' ? 'festival' : (label.type === 'term' ? 'term' : '')

    let todosHtml = todos.map((t, idx) => {
      const isEditing = editingItem && editingItem.key === key && editingItem.idx === idx
      if (isEditing) {
        return `
          <div class="cal-todo editing" data-key="${key}" data-idx="${idx}">
            <input class="cal-input cal-edit-input" data-key="${key}" data-idx="${idx}" value="${esc(t.text)}" autofocus />
          </div>
        `
      }
      return `
        <div class="cal-todo ${t.done ? 'done' : ''}" data-key="${key}" data-idx="${idx}">
          <span class="chk" data-action="toggle">${t.done ? '●' : '○'}</span>
          <span class="txt" data-action="edit">${esc(t.text)}</span>
          <span class="del" data-action="delete">×</span>
        </div>
      `
    }).join('')

    if (addingKey === key) {
      todosHtml += `<input class="cal-input" data-key="${key}" autofocus />`
    }

    html += `
      <div class="cal-cell ${isToday ? 'today' : ''} ${isOtherMonth ? 'other-month' : ''}" data-key="${key}">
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
          renderCalendar()
        } else if (e.key === 'Escape') {
          addingKey = null
          renderCalendar()
        }
      })
      input.addEventListener('blur', () => { addingKey = null; renderCalendar() })
    }
  }

  if (editingItem) {
    const editInput = grid.querySelector('.cal-edit-input')
    if (editInput) {
      editInput.focus()
      editInput.select()
      const commit = () => {
        const { key, idx } = editingItem
        const val = editInput.value.trim()
        const list = (todosData[key] || []).slice()
        if (val) {
          list[idx] = { ...list[idx], text: val }
        }
        todosData = { ...todosData, [key]: list }
        editingItem = null
        saveTodos()
        renderCalendar()
      }
      editInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { commit() }
        else if (e.key === 'Escape') { editingItem = null; renderCalendar() }
      })
      editInput.addEventListener('blur', commit)
    }
  }
}

document.getElementById('calGrid').addEventListener('click', (e) => {
  const addEl = e.target.closest('[data-action="add"]')
  if (addEl) { addingKey = addEl.dataset.key; renderCalendar(); return }

  const todoEl = e.target.closest('.cal-todo')
  if (todoEl) {
    const key = todoEl.dataset.key
    const idx = parseInt(todoEl.dataset.idx, 10)
    const action = e.target.dataset.action
    const list = (todosData[key] || []).slice()
    if (action === 'toggle') {
      list[idx] = { ...list[idx], done: !list[idx].done }
      todosData = { ...todosData, [key]: list }
      saveTodos(); renderCalendar()
    } else if (action === 'delete') {
      list.splice(idx, 1)
      todosData = { ...todosData, [key]: list }
      saveTodos(); renderCalendar()
    } else if (action === 'edit') {
      editingItem = { key, idx }
      renderCalendar()
    }
  }
})

document.getElementById('prevBtn').onclick = () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1); renderCalendar() }
document.getElementById('nextBtn').onclick = () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1); renderCalendar() }
document.getElementById('todayBtn').onclick = () => { viewDate = new Date(); renderCalendar() }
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
  colorTerm: '#8fe3d0',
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

async function updateTheme(partial) {
  const nextTheme = { ...currentConfig.theme, ...partial }
  const next = await window.api.setConfig({ theme: nextTheme })
  applyConfig(next)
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
opacitySlider.oninput = async (e) => {
  const val = parseFloat(e.target.value)
  bgOverlayEl.style.opacity = val
  opacityVal.textContent = Math.round(val * 100) + '%'
  await window.api.setConfig({ bgOpacity: val })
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

// 点击面板外部关闭
document.addEventListener('click', (e) => {
  if (!settingsPanel.contains(e.target) && e.target !== settingsBtn) {
    settingsPanel.classList.remove('open')
  }
})

// ===================== 初始化 =====================
async function init() {
  renderWeekdays()
  const cfg = await window.api.getConfig()
  applyConfig({ bgOpacity: 0.42, bgImage: null, theme: { ...DEFAULT_THEME }, ...cfg })
  todosData = await window.api.getTodos()
  renderCalendar()
  setInterval(renderTitleSub, 60000)
  autostartCheckbox.checked = await window.api.getAutostart()
}
init()
