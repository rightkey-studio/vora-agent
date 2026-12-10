import * as React from 'react'
import { Dialog } from 'radix-ui'
import { DayPicker, DayButton } from 'react-day-picker'
import { zhCN } from 'react-day-picker/locale'
import { Icon } from './icons.js'
import { NutritionDetails, BodyDetails } from './nutrition-view.js'
import { TrainingDetails } from './training-view.js'
import { CSS } from './styles.js'

const h = React.createElement
const CHANNEL = '/dsh-health'
const CSS_ID = '@dsh-plugins/dsh-health/client.css'
const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
export const inject = []

function pad(value) { return String(value).padStart(2, '0') }
function isoDate(date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` }
function dateAt(value) { const [year, month, day] = value.split('-').map(Number); return new Date(year, month - 1, day) }
function shiftDate(value, days) { const date = dateAt(value); date.setDate(date.getDate() + days); return isoDate(date) }
function monthKey(date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}` }
function shiftMonth(key, offset) { const [year, month] = key.split('-').map(Number); return monthKey(new Date(year, month - 1 + offset, 1)) }
export function calendarRange(key) {
  const first = dateAt(`${key}-01`)
  const from = shiftDate(isoDate(first), -first.getDay())
  return { from: from < '1900-01-01' ? '1900-01-01' : from, to: shiftDate(from, 41) > '2199-12-31' ? '2199-12-31' : shiftDate(from, 41) }
}
const lunarFormatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' })
export function lunarLabel(date) {
  const parts = lunarFormatter.formatToParts(date)
  const day = Number(parts.find(part => part.type === 'day')?.value)
  if (day === 1) return parts.find(part => part.type === 'month')?.value || ''
  if (day === 10) return '初十'
  if (day === 20) return '二十'
  if (day === 30) return '三十'
  return `${day < 10 ? '初' : day < 20 ? '十' : '廿'}${'一二三四五六七八九'[(day - 1) % 10]}`
}
function monthLabel(key) { const [year, month] = key.split('-'); return `${year}年${Number(month)}月` }
function dayLabel(value) { const date = dateAt(value); return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[(date.getDay() + 6) % 7]}` }
function finiteNumber(value) { if (value === undefined || value === null || value === '') return null; const number = Number(value); return Number.isFinite(number) ? number : null }
function clampRatio(value) { const n = finiteNumber(value); return n === null ? null : Math.max(0, Math.min(1, n)) }
function array(value) { return Array.isArray(value) ? value : [] }
function button(label, onClick, extra = {}) { return h('button', { type: 'button', onClick, ...extra }, label) }

function NavIcon() {
  return h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    h('path', { d: 'M3 12h4l2-5 4 10 2-5h6' }), h('path', { d: 'M12 21c-5-3-9-6-9-11a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 5-4 8-9 11Z' }))
}

export function trainingMetric(training, scale) {
  if (!training) return null
  const planned = finiteNumber(training.plannedSets)
  const completed = finiteNumber(training.completedSets)
  const unknown = training.unknownSets || completed === null
  if (!(planned > 0) && !(completed > 0) && !training.sessionCount) return null
  if (training.status === 'rest' && !(completed > 0)) return null
  if (planned > 0) return {
    label: `${completed ?? '—'}${training.unknownSets ? '+' : ''}/${planned}组`,
    ratio: completed === null ? null : clampRatio(completed / planned),
    description: `训练：已完成${unknown ? '已知 ' : ''}${completed ?? '未知'}组，计划 ${planned} 组${training.unknownSets ? '，另有组数未记' : ''}`,
    planned: true,
  }
  return {
    label: unknown && !completed ? '组数未记' : `${completed}${unknown ? '+' : ''}组`,
    ratio: completed === null || !(scale > 0) ? null : clampRatio(completed / scale),
    description: `训练容量：${unknown ? '已知 ' : ''}${completed ?? '未知'}组${training.unknownSets ? '，另有组数未记' : ''}；条长按当前可见日期最多 ${scale} 组比较，不代表目标完成率`,
    planned: false,
  }
}

function nutritionProgress(nutrition) {
  if (!nutrition) return null
  const provided = finiteNumber(nutrition.progress)
  if (Object.hasOwn(nutrition, 'progress')) return provided === null ? null : clampRatio(provided > 1 ? provided / 100 : provided)
  const known = nutrition.known || nutrition.actual || {}
  const targets = nutrition.targets || {}
  const ratios = ['protein_g', 'carbohydrate_g'].map(key => {
    const target = finiteNumber(targets[key]?.value ?? targets[key])
    const actual = finiteNumber(known[key])
    return target && target > 0 && actual !== null ? clampRatio(actual / target) : null
  }).filter(value => value !== null)
  return ratios.length ? ratios.reduce((sum, value) => sum + value, 0) / ratios.length : null
}

const CalendarData = React.createContext({ days: new Map(), maxSets: 0 })
function CalendarDay(props) {
  const date = isoDate(props.day.date)
  const { days, maxSets } = React.useContext(CalendarData)
  const day = days.get(date)
  const training = day?.training, nutrition = day?.nutrition
  const t = trainingMetric(training, maxSets), n = nutritionProgress(nutrition)
  const rest = training?.status === 'rest'
  const body = day?.body?.hasMeasurement || day?.body?.measurementCount > 0
  const lunar = lunarLabel(props.day.date)
  return h(DayButton, { ...props, className: 'dshp-health-day', 'data-date': date, 'data-today': props.modifiers.today, 'data-outside': props.modifiers.outside, 'data-selected': props.modifiers.selected,
    'aria-label': `${props['aria-label']}，农历${lunar}${rest ? '，休息日' : ''}${t ? `，${t.description}` : ''}${body ? '，有身体测量' : ''}` },
    h('span', { className: 'dshp-health-date-line' }, h('span', { className: 'dshp-health-lunar' }, lunar), h('span', { className: 'dshp-health-day-number' }, props.day.date.getDate() === 1 ? `${props.day.date.getMonth() + 1}月1日` : props.day.date.getDate())),
        rest ? h('span', { className: 'dshp-health-day-rest' }, '休息') : null,
        !t && !rest && training?.status === 'skipped' ? h('span', { className: 'dshp-health-day-state' }, '未练') : null,
        training?.inferredCount ? h('span', { className: 'dshp-health-day-state' }, '训练待审') : null,
        t ? h('span', { className: 'dshp-health-day-meter dshp-health-training-meter', title: t.description, role: t.planned && t.ratio !== null ? 'progressbar' : 'img', 'aria-label': t.description, ...(t.planned && t.ratio !== null ? { 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(t.ratio * 100) } : {}) },
          h('span', null, '训练'), h('i', { 'aria-hidden': true }, h('b', { style: { width: `${(t.ratio ?? 0) * 100}%` } })), h('small', null, t.label)) : null,
        n !== null ? h('span', { className: 'dshp-health-day-meter', title: nutrition?.status === 'incomplete' ? '已知摄入进度，另有营养未计' : '已记录摄入进度' }, h('span', null, '饮食'), h('i', null, h('b', { style: { width: `${n * 100}%` } }))) : null,
        n === null && nutrition?.intakeCount ? h('span', { className: 'dshp-health-day-state' }, '已记饮食') : null,
        nutrition?.inferredCount ? h('span', { className: 'dshp-health-day-state' }, '饮食待审') : nutrition?.pendingPlanCount ? h('span', { className: 'dshp-health-day-state' }, '待核餐食') : null,
        body ? h('span', { className: 'dshp-health-body-dot', title: '有身体测量' }) : null,
        nutrition?.status === 'incomplete' ? h('span', { className: 'dshp-health-unknown', title: '已知摄入之外，还有未知或主动未计的营养' }, '∼') : null)
}

function CalendarMonth({ month, days, selectedDate, onOpen, onMonth, retry, loading, error }) {
  const calendarData = React.useMemo(() => ({ days: new Map(array(days).map(day => [day.date, day])), maxSets: Math.max(0, ...array(days).map(day => finiteNumber(day.training?.completedSets) ?? 0)) }), [days])
  return h('section', { className: 'dshp-health-month', 'data-health-month': month, 'aria-label': `${monthLabel(month)}日历`, 'aria-busy': loading },
    h(CalendarData.Provider, { value: calendarData }, h(DayPicker, {
      mode: 'single', required: true, month: dateAt(`${month}-01`), onMonthChange: date => onMonth(monthKey(date)),
      selected: selectedDate ? dateAt(selectedDate) : undefined, onSelect: (date, _day, _modifiers, event) => { if (date) onOpen(isoDate(date), event) },
      locale: zhCN, weekStartsOn: 0, showOutsideDays: true, fixedWeeks: true, hideNavigation: true,
      startMonth: dateAt('1900-01-01'), endMonth: dateAt('2199-12-01'), disabled: [{ before: dateAt('1900-01-01') }, { after: dateAt('2199-12-31') }],
      components: { DayButton: CalendarDay }, className: 'dshp-health-calendar', classNames: { month_caption: 'dshp-health-sr-only' },
      formatters: { formatWeekdayName: date => ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()] },
    })),
    error ? h('div', { className: 'dshp-health-month-error', role: 'alert' }, '记录加载失败。', button('重试', retry)) : null,
    loading ? h('p', { className: 'dshp-health-loading', role: 'status' }, '正在读取记录…') : null)
}

function DayDialog({ container, date, detail, loading, error, onClose, onDate, onReload, openedByKeyboard, onRestoreFocus }) {
  // A pointer open focuses the panel, which never draws a ring; Radix would focus 前一天, which Chromium
  // rings on the next key press (KB-198). A keyboard open keeps Radix's first control.
  return h(Dialog.Root, { modal: false, open: Boolean(date), onOpenChange: open => { if (!open) onClose() } },
    h(Dialog.Portal, { container },
      date ? h('div', { className: 'dshp-health-dialog-overlay', 'aria-hidden': true }) : null,
      h(Dialog.Content, { className: 'dshp-health-dialog', 'aria-describedby': undefined, onInteractOutside: event => event.preventDefault(), onOpenAutoFocus: event => { if (openedByKeyboard) return; event.preventDefault(); event.currentTarget.focus({ preventScroll: true }) }, onCloseAutoFocus: event => { event.preventDefault(); onRestoreFocus() } },
        h(Dialog.Title, { className: 'dshp-health-sr-only' }, '训练与饮食详情'),
        h('div', { className: 'dshp-health-dialog-header' },
          h('div', { className: 'dshp-health-day-navigation' }, button(h(Icon, { name: 'left' }), () => onDate(shiftDate(date, -1)), { 'aria-label': '前一天' }), h('time', { dateTime: date }, date ? `${date.slice(0, 4)}年${dayLabel(date)}` : ''), button(h(Icon, { name: 'right' }), () => onDate(shiftDate(date, 1)), { 'aria-label': '后一天' })),
          button(h(Icon, { name: 'close' }), onClose, { className: 'dshp-health-close', 'aria-label': '关闭日期详情' })),
        h('div', { className: 'dshp-health-dialog-scroll' },
          loading ? h('p', { role: 'status', className: 'dshp-health-loading' }, '正在读取…') : error && !detail ? h('div', { role: 'alert', className: 'dshp-health-error' }, error, button('重试', onReload)) :
            h(React.Fragment, null,
              error ? h('div', { role: 'alert', className: 'dshp-health-error' }, '暂未同步最新记录：', error, button('重试', onReload)) : null,
              h('div', { className: 'dshp-health-detail-columns' },
                h('section', { className: 'dshp-health-detail-panel', 'aria-label': '训练详情' }, h(TrainingDetails, { training: detail?.training })),
                h('section', { className: 'dshp-health-detail-panel', 'aria-label': '饮食详情' }, h(NutritionDetails, { meals: detail?.meals }))),
              h(BodyDetails, { body: detail?.body }))))))
}

function HealthApp({ active, call, watchChanges }) {
  const [visibleMonth, setVisibleMonth] = React.useState(() => monthKey(new Date()))
  const [monthData, setMonthData] = React.useState({ month: '', days: [], loading: true, error: '' })
  const [reload, setReload] = React.useState(0)
  const [selectedDate, setSelectedDate] = React.useState(null)
  const [detail, setDetail] = React.useState(null)
  const [dayLoading, setDayLoading] = React.useState(false)
  const [dayError, setDayError] = React.useState('')
  const surface = React.useRef(null)
  const calendar = React.useRef(null)
  const openedDate = React.useRef(null)
  const openedByKeyboard = React.useRef(false)
  React.useEffect(() => {
    if (!active) return
    setMonthData(previous => previous.month === visibleMonth ? previous : { month: visibleMonth, days: [], loading: true, error: '' })
    return watchChanges({
      readVersion: signal => call('changes/version', {}, signal).then(value => value.cursor),
      refresh: async signal => {
        const [range, day] = await Promise.all([
          call('calendar/range', calendarRange(visibleMonth), signal),
          selectedDate ? call('day/get', { date: selectedDate }, signal) : null,
        ])
        signal.throwIfAborted()
        setMonthData({ month: visibleMonth, days: array(range?.days), loading: false, error: '' })
        if (selectedDate) { setDetail(day); setDayLoading(false); setDayError('') }
      },
      onError: error => {
        setMonthData(previous => ({ ...previous, loading: false, error: error.message || '加载失败' }))
        if (selectedDate) { setDayError(error.message || '记录读取失败'); setDayLoading(false) }
      },
    })
  }, [active, visibleMonth, selectedDate, reload, call, watchChanges])
  function changeMonth(key) {
    if (key >= '1900-01' && key <= '2199-12') setVisibleMonth(key)
  }
  function openDate(date) {
    if (!date || date < '1900-01-01' || date > '2199-12-31') return
    changeMonth(date.slice(0, 7))
    openedDate.current = date
    setSelectedDate(date); setDetail(null); setDayLoading(true); setDayError('')
  }
  function closeDate() { setSelectedDate(null) }
  // Chromium marks focus as focus-visible after any key press and a scripted focus inherits it, so the
  // day takes focus back with a ring only when the dialog was opened from the keyboard (a click of detail 0).
  function restoreFocus() { calendar.current?.querySelector(`[data-date="${openedDate.current}"]`)?.focus({ preventScroll: true, focusVisible: openedByKeyboard.current }) }
  return h('main', { ref: surface, className: 'dshp-health', 'data-dshp-health': true, 'data-dshp-ui-effect': 'glass', 'aria-label': '健身饮食' },
    h('header', { className: 'dshp-health-toolbar', 'data-window-drag': true, 'data-vora-band': true, inert: selectedDate ? '' : undefined }, h('h1', { 'data-vora-band-title': true }, '健身饮食'),
      h('div', { className: 'dshp-health-month-nav' }, h('h2', { className: 'dshp-health-month-label', 'aria-live': 'polite' }, monthLabel(visibleMonth)),
        button(h(Icon, { name: 'left' }), () => changeMonth(shiftMonth(visibleMonth, -1)), { 'aria-label': '上一月', disabled: visibleMonth === '1900-01' }),
        button('今天', () => { changeMonth(monthKey(new Date())); setReload(value => value + 1) }, { className: 'dshp-health-today' }),
        button(h(Icon, { name: 'right' }), () => changeMonth(shiftMonth(visibleMonth, 1)), { 'aria-label': '下一月', disabled: visibleMonth === '2199-12' }))),
    h('div', { className: 'dshp-health-calendar-surface', 'data-vora-stage-panel': true, inert: selectedDate ? '' : undefined, ref: calendar }, h(CalendarMonth, { month: visibleMonth, days: monthData.month === visibleMonth ? monthData.days : [], loading: monthData.month !== visibleMonth || monthData.loading, error: monthData.month === visibleMonth ? monthData.error : '', retry: () => setReload(value => value + 1), selectedDate, onOpen: (date, event) => { openedByKeyboard.current = event.detail === 0; openDate(date) }, onMonth: changeMonth })),
    h(DayDialog, { container: surface.current, date: active ? selectedDate : null, detail, loading: dayLoading, error: dayError, onClose: closeDate, onDate: openDate, onReload: () => setReload(value => value + 1), openedByKeyboard: openedByKeyboard.current, onRestoreFocus: () => { if (active) restoreFocus() } }))
}

export function apply(ctx) {
  ctx.inject(['assistantApps', 'connection'], scope => {
    const call = async (endpoint, payload, signal = AbortSignal.timeout(20000)) => {
      const response = await scope.connection.rpc.call(CHANNEL, endpoint, payload, signal)
      if (response?.ok === true) return response.value
      const error = new Error(response?.error?.message || `${endpoint} 请求失败`)
      error.code = response?.error?.details?.domainCode || response?.error?.code
      throw error
    }
    scope.effect(() => {
      const style = document.createElement('style')
      style.dataset.pluginCss = CSS_ID
      style.textContent = CSS
      document.head.appendChild(style)
      return () => style.remove()
    })
    scope.effect(() => scope.assistantApps.register({ id: 'dsh-health', label: '健身饮食', order: 30, icon: NavIcon, component: props => h(HealthApp, { ...props, call, watchChanges: scope.assistantApps.watchChanges }), companionConversation: true }))
  })
}
