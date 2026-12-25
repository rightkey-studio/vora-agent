/**
 * What the app wears through the year. A new season is one more entry here.
 *
 * `from` and `to` are month and day, both included, and may run over New Year. `fall` names what comes down on the page
 * (`scene.js`), `outfit` the set of loops Vora plays at her desk (`live2d/packs/desk/<clip>-<outfit>.json`, and `-<outfit>-day.json` for light themes). `greets` are the
 * days on which the new conversation page says the greeting of that id (`greeting.mjs`). The first entry that covers a day
 * decides, so a holiday stands before the season around it.
 */
export const SEASONS = [
  { id: 'christmas', from: 1215, to: 101, fall: 'snow', outfit: 'christmas', greets: [1224, 1225] },
  { id: 'winter', from: 1201, to: 228, fall: 'snow' },
]

const dayOf = date => (date.getMonth() + 1) * 100 + date.getDate()
const within = (day, from, to) => from <= to ? day >= from && day <= to : day >= from || day <= to

/** @returns {object | undefined} The entry for a date in the user's own time zone. */
export const seasonAt = date => SEASONS.find(({ from, to }) => within(dayOf(date), from, to))

/** @returns {string | undefined} The id of the holiday to greet with. */
export const holidayAt = date => SEASONS.find(({ greets }) => greets && within(dayOf(date), ...greets))?.id

/** @returns {Date | null} The last day of the decorations that are up on a date, whichever of them stays longest. */
export function seasonEnd(date) {
  const day = dayOf(date)
  const ends = SEASONS.filter(({ from, to }) => within(day, from, to))
    .map(({ to }) => new Date(date.getFullYear() + (to < day ? 1 : 0), Math.floor(to / 100) - 1, to % 100))
  return ends.length ? new Date(Math.max(...ends)) : null
}
