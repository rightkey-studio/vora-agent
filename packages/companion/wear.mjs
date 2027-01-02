/**
 * What the small figure wears in a season: pictures of `packages/theme/season/packs/<season>/companion`, drawn over her in order.
 * One without places of its own sits where a hat does (`art/hats.json`).
 */
import { SEASONS } from '../theme/season/packs.mjs'

/** @returns {{ name: { zh: string, en: string }, headTop: number, wears: object[] } | null} */
export const wearOf = season => SEASONS.find(({ id }) => id === season)?.companion ?? null

/**
 * @param {string | null} season
 * @param {(file: string) => Promise<Blob>} load Reads a file by its address in the app.
 * @param {object} hats `art/hats.json`.
 * @returns {Promise<{ file: string, places: Record<string, Record<string, number[][]>> }[]>} `places` has, for the clothes, the sheet and the
 *   frame, the centre, size and angle of the picture.
 */
export async function readWear(season, load, hats) {
  const home = `seasons/${season}/companion/`, wears = wearOf(season)?.wears ?? []
  const places = wears.some(({ placed }) => placed) ? JSON.parse(await (await load(home + 'places.json')).text()) : {}
  return wears.map(({ id, placed }) => ({ file: `${home}${id}.webp`, places: placed ? places[id] : hats }))
}
