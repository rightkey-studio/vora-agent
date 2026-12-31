/**
 * How long ago something changed, as lists write it.
 * @param {{ justNow: string, ago: string[] }} t Shell labels.
 * @param {number} at Milliseconds since the epoch.
 * @param {number} [now]
 * @returns {string} Empty without a usable time.
 */
export function timeAgo(t, at, now = Date.now()) {
  const minutes = Math.floor((now - at) / 60000)
  const date = new Date(at)
  return !Number.isFinite(at) || at <= 0 ? ''
    : minutes < 1 ? t.justNow
    : minutes < 60 ? minutes + t.ago[0]
    : minutes < 1440 ? Math.floor(minutes / 60) + t.ago[1]
    : minutes < 10080 ? Math.floor(minutes / 1440) + t.ago[2]
    : (date.getMonth() + 1) + '/' + date.getDate()
}
