// When a scheduled task is due. A rule says it the way a person does, on the clock of the computer: `time` is the hour
// on the wall wherever the user is, so a rule kept over a journey or the change to summer time still means "at nine".

/**
 * @typedef {object} Rule
 * @property {'once' | 'every' | 'day' | 'work' | 'week' | 'month'} repeat
 * @property {string} [time] - `HH:MM`; all but `every`.
 * @property {string} [date] - `once`: `YYYY-MM-DD`.
 * @property {number[]} [days] - `week`: 1 is Monday, 7 Sunday.
 * @property {number} [monthDay] - `month`: in a shorter month its last day.
 * @property {number} [minutes] - `every`: how long from one to the next.
 * @property {number} [from] - `every`: what they are counted from.
 */

export const REPEATS = Object.freeze(['once', 'every', 'day', 'work', 'week', 'month'])
export const MINUTES_MIN = 5
export const MINUTES_MAX = 7 * 24 * 60
// Longer than any gap between two days of a rule.
const DAYS_AHEAD = 40
const MINUTE = 60_000

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const whole = (value, least, most) => Number.isSafeInteger(value) && value >= least && value <= most

// The fields a rule of each kind has besides `repeat`.
const FIELDS = { once: ['time', 'date'], every: ['minutes', 'from'], day: ['time'], work: ['time'], week: ['time', 'days'], month: ['time', 'monthDay'] }

function isDate(text) {
  const [, year, month, day] = DATE.exec(text) ?? []
  if (!year) return false
  const date = new Date(Number(year), month - 1, day)
  return date.getFullYear() === Number(year) && date.getMonth() === month - 1 && date.getDate() === Number(day)
}

/** @returns {boolean} whether `rule` is one, with nothing in it that its kind does not have. */
export function isRule(rule) {
  if (!rule || typeof rule !== 'object' || !REPEATS.includes(rule.repeat)) return false
  const names = FIELDS[rule.repeat]
  if (Object.keys(rule).some(key => key !== 'repeat' && !names.includes(key)) || names.some(name => !Object.hasOwn(rule, name))) return false
  return names.every(name => ({
    time: () => typeof rule.time === 'string' && TIME.test(rule.time), date: () => typeof rule.date === 'string' && isDate(rule.date),
    days: () => Array.isArray(rule.days) && rule.days.length > 0 && rule.days.every(day => whole(day, 1, 7)) && new Set(rule.days).size === rule.days.length,
    monthDay: () => whole(rule.monthDay, 1, 31), minutes: () => whole(rule.minutes, MINUTES_MIN, MINUTES_MAX), from: () => whole(rule.from, 0, Number.MAX_SAFE_INTEGER),
  })[name]())
}

/** @param {Date} date @returns {number} 1 for Monday to 7 for Sunday. */
export const weekday = date => date.getDay() || 7

function falls(rule, date) {
  switch (rule.repeat) {
    case 'day': return true
    case 'work': return weekday(date) <= 5
    case 'week': return rule.days.includes(weekday(date))
    case 'month': return date.getDate() === Math.min(rule.monthDay, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate())
    default: throw new TypeError(`unknown repeat ${rule.repeat}`)
  }
}

// The time of a rule on the day `offset` days from that of `at`; null when it does not fall on it.
function onDay(rule, at, offset) {
  const day = new Date(at), [hour, minute] = rule.time.split(':').map(Number)
  const date = new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset, hour, minute)
  return falls(rule, date) ? date.getTime() : null
}

function onceAt({ date, time }) {
  const [year, month, day] = date.split('-').map(Number), [hour, minute] = time.split(':').map(Number)
  return new Date(year, month - 1, day, hour, minute).getTime()
}

/**
 * @param {Rule} rule
 * @param {number} after
 * @returns {number | null} the first time after `after`; null when there is none.
 */
export function nextAfter(rule, after) {
  if (rule.repeat === 'once') return onceAt(rule) > after ? onceAt(rule) : null
  if (rule.repeat === 'every') return rule.from + Math.max(1, Math.floor((after - rule.from) / (rule.minutes * MINUTE)) + 1) * rule.minutes * MINUTE
  for (let offset = 0; offset <= DAYS_AHEAD; offset += 1) {
    const at = onDay(rule, after, offset)
    if (at !== null && at > after) return at
  }
  return null
}

/**
 * The newest time that has come, of those from `first` on: what is made up for when several went by.
 * @param {Rule} rule
 * @param {number} first - a time of the rule that has come.
 * @param {number} now
 * @returns {number}
 */
export function latestBy(rule, first, now) {
  if (rule.repeat === 'once') return first
  if (rule.repeat === 'every') return Math.max(first, rule.from + Math.floor((now - rule.from) / (rule.minutes * MINUTE)) * rule.minutes * MINUTE)
  for (let offset = 0; offset <= DAYS_AHEAD; offset += 1) {
    const at = onDay(rule, now, -offset)
    if (at !== null && at <= now) return Math.max(first, at)
  }
  return first
}

const DAY_NAMES = ['一', '二', '三', '四', '五', '六', '日']
const spanOf = minutes => minutes % 1440 === 0 ? `${minutes / 1440} 天` : minutes % 60 === 0 ? `${minutes / 60} 小时` : `${minutes} 分钟`

/** @param {Rule} rule @returns {string} the rule in the words the partners read. */
export function ruleText(rule) {
  switch (rule.repeat) {
    case 'once': return `${rule.date} ${rule.time}，只一次`
    case 'every': return `每隔 ${spanOf(rule.minutes)}`
    case 'day': return `每天 ${rule.time}`
    case 'work': return `工作日 ${rule.time}`
    case 'week': return `每周${rule.days.toSorted((a, b) => a - b).map(day => DAY_NAMES[day - 1]).join('、')} ${rule.time}`
    case 'month': return `每月 ${rule.monthDay} 号 ${rule.time}`
    default: throw new TypeError(`unknown repeat ${rule.repeat}`)
  }
}

/** @param {number} at @returns {string} a moment on the clock of the computer. */
export function momentText(at) {
  const date = new Date(at), two = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}（周${DAY_NAMES[weekday(date) - 1]}）${two(date.getHours())}:${two(date.getMinutes())}`
}
