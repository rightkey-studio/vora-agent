// A moment as the model reads it in a timeline: month-day hour:minute, in this machine's zone.
export function stamp(ms) {
  const date = new Date(ms)
  const pad = value => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
