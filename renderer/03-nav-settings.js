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
  fontScale: 1.2,
  fontFamily: '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
  colorHeader: '#e9eefc',
  colorWeekday: '#c3cdea',
  colorWeekend: '#8fc7ff',
  colorDate: '#ffffff',
  colorLunar: '#aebadd',
  colorFestival: '#ffcf6b',
  colorTerm: '#5ce1e6',
  colorTodo: '#eef1fb',
  borderColor: '#9fbfff',
  borderOpacity: 0.18,
  borderWidth: 1,
  cellGap: 1
}

// 预设主题：只覆盖颜色相关字段，字体大小/边框粗细等排版设置保留用户当前值不受影响
const THEME_PRESETS = [
  { name: '经典蓝', swatch: '#5f8dff', theme: { ...DEFAULT_THEME } },
  {
    name: '暖阳',
    swatch: '#ff9d5c',
    theme: {
      colorHeader: '#fff3e6', colorWeekday: '#f2c9a0', colorWeekend: '#ff9d5c',
      colorDate: '#fff7ef', colorLunar: '#e8c9a3', colorFestival: '#ffcf6b',
      colorTerm: '#a8d15a', colorTodo: '#fff3e6', borderColor: '#ffb37a'
    }
  },
  {
    name: '高对比度',
    swatch: '#ffffff',
    theme: {
      colorHeader: '#ffffff', colorWeekday: '#e6e6e6', colorWeekend: '#ffe066',
      colorDate: '#ffffff', colorLunar: '#d4d4d4', colorFestival: '#ff8a5c',
      colorTerm: '#5cff8f', colorTodo: '#ffffff', borderColor: '#ffffff'
    }
  },
  {
    name: '护眼绿',
    swatch: '#6fcf97',
    theme: {
      colorHeader: '#e8f5ec', colorWeekday: '#a9d6b8', colorWeekend: '#6fcf97',
      colorDate: '#eafaf0', colorLunar: '#b8d4c4', colorFestival: '#e0a85c',
      colorTerm: '#3fae5a', colorTodo: '#e8f5ec', borderColor: '#7fcf9f'
    }
  }
]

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
const fontFamilySelect = document.getElementById('fontFamilySelect')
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
  root.setProperty('--font-family', theme.fontFamily || DEFAULT_THEME.fontFamily)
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
  const ff = theme.fontFamily || DEFAULT_THEME.fontFamily
  if ([...fontFamilySelect.options].some((o) => o.value === ff)) {
    fontFamilySelect.value = ff
  }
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
fontFamilySelect.onchange = (e) => updateTheme({ fontFamily: e.target.value })
colorFieldIds.forEach((id) => {
  document.getElementById(id).oninput = (e) => updateTheme({ [id]: e.target.value })
})
document.getElementById('borderColor').oninput = (e) => updateTheme({ borderColor: e.target.value })
borderOpacitySlider.oninput = (e) => updateTheme({ borderOpacity: parseFloat(e.target.value) })
borderWidthSlider.oninput = (e) => updateTheme({ borderWidth: parseFloat(e.target.value) })
cellGapSlider.oninput = (e) => updateTheme({ cellGap: parseFloat(e.target.value) })

