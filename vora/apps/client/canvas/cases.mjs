/** 精选: how a published work becomes tiles, how a wall of them is laid out, and what 做同款 starts from. */

const SLOT = /\{\{([^{}]*)\}\}/gu

/** @returns {{ text: string, slot: boolean }[]} A prompt in order; a slot is meant to be replaced by one's own words. */
export const promptParts = prompt => prompt.split(SLOT).map((text, index) => ({ text, slot: index % 2 === 1 })).filter(part => part.text)
/** @returns {string} The prompt as it is read, copied and sent. */
export const plainPrompt = prompt => prompt.replace(SLOT, '$1')

const ratioOf = ({ width, height }) => width && height ? width / height : null

/** @returns {import('./library.mjs').Tile[]} Every file of a work in order, each with the prompt it was made from. */
export const caseFiles = (item, lang) => item.works.flatMap(work => work.files.map(({ asset, ...size }) => ({
  key: 'case:' + asset.file, item, prompt: work.prompt[lang], name: item.title[lang], type: item.kind, asset, ratio: ratioOf(size),
  source: { case_id: item.id, file_id: asset.file, ...(asset.video && { media_type: 'video' }) },
})))

/** @returns {import('./library.mjs').Tile} The work as one card: its cover, in the part and shape the author chose. */
export function caseTile(item, lang) {
  const files = caseFiles(item, lang), cover = files.find(tile => tile.asset.file === item.cover), { crop } = item
  return { ...cover, ratio: (cover.ratio ?? 1) * (crop ? crop.w / crop.h : 1), files: files.length,
    // `object-view-box` insets: top, right, bottom, left.
    view: crop && `inset(${[crop.y, 1 - crop.x - crop.w, 1 - crop.y - crop.h, crop.x].map(part => +(Math.max(0, part) * 100).toFixed(3) + '%').join(' ')})` }
}

/**
 * Tiles in columns of one width, each put under the column that ends highest, so reading on moves none already placed.
 * @param {{ ratio: number }[]} tiles
 * @param {number} count Columns.
 * @returns {object[][]}
 */
export function columnsOf(tiles, count) {
  const columns = Array.from({ length: count }, () => ({ height: 0, tiles: [] }))
  for (const tile of tiles) {
    const column = columns.reduce((lowest, next) => next.height < lowest.height - .001 ? next : lowest)
    column.tiles.push(tile)
    column.height += 1 / tile.ratio
  }
  return columns.map(column => column.tiles)
}

/**
 * The draft of 新建画布 with a work taken along: its prompt to change and its picture as a reference.
 * Words the user typed stay, above the prompt; a prompt an earlier 做同款 left untouched is replaced with its picture.
 * @param {object} draft
 * @param {import('./library.mjs').Tile} tile From `caseFiles`.
 */
export function remake(draft, tile) {
  const prompt = plainPrompt(tile.prompt)
  const untouched = draft.taken && draft.text === draft.taken.text ? draft.taken.key : null
  const before = untouched || !draft.text.trim() ? '' : draft.text.trimEnd() + (prompt && '\n\n')
  const kept = draft.references.filter(item => item.key !== untouched && item.key !== tile.key)
  const text = before + prompt
  // The first part to replace is selected, so typing puts one's own words there.
  const slot = promptParts(tile.prompt).findIndex(part => part.slot)
  const start = slot < 0 ? text.length : before.length + promptParts(tile.prompt).slice(0, slot).reduce((sum, part) => sum + part.text.length, 0)
  return { ...draft, text, references: [...kept, tile], select: { start, end: slot < 0 ? start : start + promptParts(tile.prompt)[slot].text.length },
    taken: before ? null : { text, key: tile.key } }
}
