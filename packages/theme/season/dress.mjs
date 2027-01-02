/**
 * Puts a season on one of Vora's desk loops. A season holds only what it has more than the everyday loop: layers with the place
 * they go to, layers that take the picture of one that is there, and how the new ones move. Her own drawings stay where they are.
 */

/**
 * @param {object} manifest The everyday loop; changed in place.
 * @param {object} keyforms Its head keyforms; changed in place.
 * @param {object} change `packs/<id>/desk/<clip>.json`.
 * @param {'night' | 'day'} look The office by night or by day.
 * @param {(file: string) => string} address Where a file of the season is.
 */
export function dress(manifest, keyforms, { curves, layers, swaps, ...looks }, look, address) {
  const { add, replace, remove } = looks[look], { idle } = manifest.layout
  const own = part => ({ ...part, file: address(part.file) })
  const parts = manifest.parts.filter(({ id }) => !remove.includes(id)).map(part => { const next = replace.find(({ id }) => id === part.id); return next ? { ...part, ...own(next) } : part })
  for (const { after, ...part } of add) {
    const at = parts.findIndex(({ id }) => id === after)
    if (at < 0) throw new Error(`${part.id} goes after ${after}, which is not there`)
    parts.splice(at + 1, 0, own(part))
  }
  manifest.parts = parts.map((part, z) => ({ ...part, z }))
  Object.assign(idle.curves, curves)
  Object.assign(idle.layers, layers)
  keyforms.swaps.push(...swaps)
}
