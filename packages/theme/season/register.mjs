/**
 * Lists the folders of `packs/` in `packs.mjs`, which the app reads: `node packages/theme/season/register.mjs`. Run it after a season
 * was added or changed. It stops at a season that is not complete.
 *
 * packs/<id>/season.json       when it is shown, what falls on the page, what the companion wears, what the user is greeted with
 * packs/<id>/desk/             what Vora's desk has more than on other days, for each of her loops (`dress.mjs`), with the first
 *                              frame by night and by day
 * packs/<id>/companion/        what the small figure wears, one picture each, and `places.json` for those that do not sit where a
 *                              hat does
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import catalog from '../../companion/catalog.json' with { type: 'json' }

const PACKS = join(import.meta.dirname, 'packs')
export const CLIPS = ['type', 'peer', 'push', 'doze', 'chin'], LOOKS = ['night', 'day']
const FIELDS = ['shown', 'fall', 'companion', 'greeting'], FALLS = ['snow']
const json = file => JSON.parse(readFileSync(file, 'utf8'))

function checkSpans(spans, tell) {
  if (!Array.isArray(spans) || !spans.length) return tell('needs at least one span of days')
  for (const span of spans) {
    const [from, to] = span
    const known = span.length === 2 && span.every(day => /^(\d{4}-)?\d\d-\d\d$/u.test(day) && new Date((day.length > 5 ? day : '2028-' + day) + 'T00:00Z').toISOString().endsWith(day + 'T00:00:00.000Z'))
    if (!known || from.length !== to.length || from.length > 5 && from > to) tell('has an impossible span ' + JSON.stringify(span))
  }
}

/** @returns {string[]} Every file the desk of a season needs, relative to its folder. */
export function deskFiles(desk) {
  const files = LOOKS.map(look => look + '.webp')
  for (const clip of CLIPS) {
    files.push(clip + '.json')
    if (!existsSync(join(desk, clip + '.json'))) continue
    const change = json(join(desk, clip + '.json'))
    for (const look of LOOKS) files.push(...[...change[look].add, ...change[look].replace].map(part => part.file))
  }
  return [...new Set(files)].sort()
}

/** @param {string} [packs] Folder of the seasons. @returns {object[]} Them, as the app reads them. */
export function readSeasons(packs = PACKS) {
  const wrong = [], known = json(join(import.meta.dirname, '../../companion/art/hats.json'))
  const seasons = readdirSync(packs, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort().map(id => {
    const tell = problem => { wrong.push(id + ' ' + problem) }
    const at = join(packs, id), season = json(join(at, 'season.json')), desk = join(at, 'desk'), companion = join(at, 'companion')
    for (const key of Object.keys(season)) if (!FIELDS.includes(key)) tell('has an unknown field ' + key)
    if (season.shown) checkSpans(season.shown, tell)
    if (season.fall && !FALLS.includes(season.fall)) tell('lets fall what the page cannot draw: ' + season.fall)
    if (season.greeting) {
      checkSpans(season.greeting.on, tell)
      if (!season.greeting.zh || !season.greeting.en) tell('needs its greeting in both languages')
    }
    if (existsSync(desk)) {
      const needed = deskFiles(desk), found = readdirSync(desk).filter(name => !name.startsWith('.')).sort()
      for (const file of needed) if (!found.includes(file)) tell('misses desk/' + file)
      for (const file of found) if (!needed.includes(file)) tell('has a file nothing uses: desk/' + file)
    }
    if (season.companion) {
      const { name, headTop, wears } = season.companion, places = existsSync(join(companion, 'places.json')) ? json(join(companion, 'places.json')) : {}
      if (!name?.zh || !name.en || !Number.isFinite(headTop) || !wears?.length) tell('needs the name, headTop and wears of the companion')
      for (const item of wears ?? []) {
        if (!existsSync(join(companion, item + '.webp'))) tell(`misses companion/${item}.webp`)
        if (places[item]) for (const { id: outfit } of catalog.outfits) for (const [sheet, frames] of Object.entries(known[outfit])) if (places[item][outfit]?.[sheet]?.length !== frames.length) tell(`does not say where ${item} is in ${outfit}/${sheet}`)
      }
      for (const item of Object.keys(places)) if (!wears?.includes(item)) tell('has a place for what is not worn: ' + item)
    }
    const placed = existsSync(join(companion, 'places.json')) ? json(join(companion, 'places.json')) : {}
    return { id, ...season, ...(season.companion ? { companion: { ...season.companion, wears: season.companion.wears.map(item => ({ id: item, ...(placed[item] ? { placed: true } : {}) })) } } : {}), ...(existsSync(desk) ? { desk: true } : {}) }
  })
  if (wrong.length) throw Error('Seasons that are not complete:\n' + wrong.map(line => '  ' + line).join('\n'))
  return seasons
}

/** @returns {string} The source of `packs.mjs`. */
export const listing = seasons => `// Written by register.mjs from the folders of packs/; do not edit.\nexport const SEASONS = ${JSON.stringify(seasons, null, 2)}\n`

if (import.meta.main) {
  const seasons = readSeasons()
  writeFileSync(join(import.meta.dirname, 'packs.mjs'), listing(seasons))
  console.log(seasons.map(({ id }) => id).join(' '))
}
