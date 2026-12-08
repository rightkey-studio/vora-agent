const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const DAY = 86_400_000

function parts(date) {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)) }
}

function epochDay(date) {
  const { year, month, day } = parts(date)
  return Date.UTC(year, month - 1, day) / DAY
}

export function daysBetween(from, to) {
  return epochDay(to) - epochDay(from)
}

// Work dates are calendar dates (YYYY-MM-DD) decided by the Host; they are
// never shifted through the browser's time zone.
export function dayHeading(date) {
  const { month, day } = parts(date)
  return `${month}月${day}日 ${WEEKDAYS[new Date(epochDay(date) * DAY).getUTCDay()]}`
}

export function monthDay(date) {
  const { month, day } = parts(date)
  return `${month}月${day}日`
}

export function shortDate(date) {
  return `${date.slice(5, 7)}/${date.slice(8, 10)}`
}

export function dashDate(date) {
  return date.slice(5, 10)
}

function localParts(timestamp) {
  const value = new Date(timestamp)
  return { date: `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`, value }
}

export function clock(timestamp) {
  return new Date(timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
}

export function shortTimestampDate(timestamp) {
  return shortDate(localParts(timestamp).date)
}

export function timestampDay(timestamp) {
  return monthDay(localParts(timestamp).date)
}

export function timestampDayClock(timestamp) {
  return `${timestampDay(timestamp)} ${clock(timestamp)}`
}

// Activity times: the clock alone for today, the date in front otherwise.
export function activityTime(timestamp, now = Date.now()) {
  const when = localParts(timestamp)
  return when.date === localParts(now).date ? clock(timestamp) : `${shortDate(when.date)} ${clock(timestamp)}`
}

export function percent(part, total) {
  return total === 0 ? 0 : Math.round((part / total) * 100)
}
