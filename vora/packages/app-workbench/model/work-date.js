const DAY = 86_400_000
const formatters = new Map()

export function systemTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

function formatter(timeZone) {
  let value = formatters.get(timeZone)
  if (value === undefined) {
    value = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    formatters.set(timeZone, value)
  }
  return value
}

function minutesOfDay(clock) {
  const [hours, minutes] = clock.split(':').map(Number)
  return hours * 60 + minutes
}

// Wall-clock based: inside a repeated DST hour the work date follows the clock back.
export function workDate(now, { dayStartsAt, timeZone }) {
  const parts = Object.fromEntries(formatter(timeZone).formatToParts(new Date(now)).map((part) => [part.type, part.value]))
  const calendarDate = `${parts.year}-${parts.month}-${parts.day}`
  const minutes = Number(parts.hour) * 60 + Number(parts.minute)
  return minutes < minutesOfDay(dayStartsAt) ? addDays(calendarDate, -1) : calendarDate
}

function epochDay(date) {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY
}

export function addDays(date, days) {
  return new Date((epochDay(date) + days) * DAY).toISOString().slice(0, 10)
}

export function daysBetween(from, to) {
  return epochDay(to) - epochDay(from)
}

// ISO weekdays: 1 is Monday, 7 is Sunday.
function isoWeekday(date) {
  return ((new Date(epochDay(date) * DAY).getUTCDay() + 6) % 7) + 1
}

export function weekdayOnOrBefore(date, weekday) {
  return addDays(date, -((isoWeekday(date) - weekday + 7) % 7))
}

export function weekdayOnOrAfter(date, weekday) {
  return addDays(date, (weekday - isoWeekday(date) + 7) % 7)
}
