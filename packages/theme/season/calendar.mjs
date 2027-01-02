/**
 * What the app wears through the year. A season is a folder of `packs/`; `register.mjs` lists them in `packs.mjs`. Nothing in the
 * app knows a season by name.
 *
 * A day is `12-15`, every year, or `2027-01-30`, once: the moon moves its holidays. Both ends of a span are included, and one
 * without a year may run over New Year.
 */
import { SEASONS } from './packs.mjs'

export { SEASONS }

const two = number => String(number).padStart(2, '0')
const dayOf = date => two(date.getMonth() + 1) + '-' + two(date.getDate())
const local = text => { const [day, month, year] = text.split('-').reverse().map(Number); return new Date(year, month - 1, day) }

/** @returns {[Date, Date] | null} The first and last day of the span a date lies in. */
function covering(date, spans) {
  const day = dayOf(date), year = date.getFullYear(), full = year + '-' + day
  for (const [from, to] of spans ?? []) {
    if (from.length > 5) { if (full >= from && full <= to) return [local(from), local(to)] } else {
      const turns = from > to
      if (turns ? day >= from || day <= to : day >= from && day <= to) return [local(`${year - (turns && day <= to ? 1 : 0)}-${from}`), local(`${year + (turns && day >= from ? 1 : 0)}-${to}`)]
    }
  }
  return null
}
const running = (date, spansOf) => SEASONS.map(season => ({ season, span: covering(date, spansOf(season)) })).filter(({ span }) => span)

/** @returns {object | undefined} The season for a date in the user's own time zone. The shortest one stands before the one around it. */
export const seasonAt = date => running(date, season => season.shown).sort(({ span: a }, { span: b }) => (a[1] - a[0]) - (b[1] - b[0]))[0]?.season

/** @returns {{ zh: string, en: string } | undefined} What the new conversation page says that day instead of the time of day. */
export const holidayAt = date => running(date, season => season.greeting?.on)[0]?.season.greeting

/** @returns {Date | null} The last day of the decorations that are up on a date, whichever of them stays longest. */
export function seasonEnd(date) {
  const ends = running(date, season => season.shown).map(({ span }) => span[1])
  return ends.length ? new Date(Math.max(...ends)) : null
}
