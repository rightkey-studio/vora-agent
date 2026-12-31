/** Cutting a picture on the board: the crop box and its ratios, the grid, where the parts go, and reading them out of the file. Boxes are in the picture's own pixels. */

export const CROP_RATIOS = ['free', 'original', '1:1', '4:3', '3:4', '16:9', '9:16', '21:9']
/** The grids with a name of their own. Others have up to `PICKER_SIZE` rows and columns. */
export const SPLIT_PRESETS = [{ id: 'four', rows: 2, cols: 2 }, { id: 'nine', rows: 3, cols: 3 }, { id: 'sixteen', rows: 4, cols: 4 }]
export const PICKER_SIZE = 6
// The smallest side of a crop box, in the picture's pixels. A small picture may go down to a quarter of its side.
const MIN_SIDE = 32
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

/** @returns {number | null} Width over height; null for a free box. */
export function ratioValue(ratio, picture) {
  if (ratio === 'free' || !ratio) return null
  if (ratio === 'original') return picture.width / picture.height
  const [w, h] = ratio.split(':').map(Number)
  return w > 0 && h > 0 ? w / h : null
}

/** Where a crop starts: a little inside the picture, so that all of the frame can be seen. */
export function initialBox(picture) {
  const dx = Math.round(picture.width * .08)
  const dy = Math.round(picture.height * .08)
  return { x: dx, y: dy, width: picture.width - dx * 2, height: picture.height - dy * 2 }
}

/** The largest box of a ratio inside the picture, in its middle; null for a free one. */
export function fitRatio(ratio, picture) {
  const r = ratioValue(ratio, picture)
  if (!r) return null
  const [width, height] = r > picture.width / picture.height ? [picture.width, picture.width / r] : [picture.height * r, picture.height]
  return roundBox({ x: (picture.width - width) / 2, y: (picture.height - height) / 2, width, height })
}

export const roundBox = box => ({ x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) })

/**
 * A box after one of its handles, or all of it, was dragged. A box held to a ratio keeps the opposite corner still, or the middle
 * of the opposite side, and shrinks as a whole where it would leave the picture.
 * @param {'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'move'} handle
 */
export function dragBox(box, handle, dx, dy, ratio, picture) {
  const W = picture.width
  const H = picture.height
  if (handle === 'move') return roundBox({ ...box, x: clamp(box.x + dx, 0, W - box.width), y: clamp(box.y + dy, 0, H - box.height) })
  const min = Math.min(MIN_SIDE, Math.round(Math.min(W, H) / 4))
  let left = box.x
  let top = box.y
  let right = box.x + box.width
  let bottom = box.y + box.height
  if (handle.includes('w')) left = clamp(left + dx, 0, right - min)
  if (handle.includes('e')) right = clamp(right + dx, left + min, W)
  if (handle.includes('n')) top = clamp(top + dy, 0, bottom - min)
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + min, H)
  const r = ratioValue(ratio, picture)
  if (!r) return roundBox({ x: left, y: top, width: right - left, height: bottom - top })
  let width = right - left
  let height = bottom - top
  if (handle === 'e' || handle === 'w') height = width / r
  else if (handle === 'n' || handle === 's') width = height * r
  else if (width / height > r) height = width / r
  else width = height * r
  const ax = handle.includes('w') ? right : handle.includes('e') ? left : box.x + box.width / 2
  const ay = handle.includes('n') ? bottom : handle.includes('s') ? top : box.y + box.height / 2
  const maxW = handle.includes('w') ? ax : handle.includes('e') ? W - ax : 2 * Math.min(ax, W - ax)
  const maxH = handle.includes('n') ? ay : handle.includes('s') ? H - ay : 2 * Math.min(ay, H - ay)
  const k = Math.min(1, maxW / width, maxH / height)
  width *= k
  height *= k
  return roundBox({
    x: handle.includes('w') ? ax - width : handle.includes('e') ? ax : ax - width / 2,
    y: handle.includes('n') ? ay - height : handle.includes('s') ? ay : ay - height / 2,
    width, height,
  })
}

/** The cells of a grid in reading order. They are whole pixels and cover the picture without a gap. */
export function gridCells(grid, picture) {
  const xs = Array.from({ length: grid.cols + 1 }, (_, index) => Math.round(picture.width * index / grid.cols))
  const ys = Array.from({ length: grid.rows + 1 }, (_, index) => Math.round(picture.height * index / grid.rows))
  return Array.from({ length: grid.rows * grid.cols }, (_, index) => {
    const row = Math.floor(index / grid.cols)
    const col = index % grid.cols
    return { index, row, col, box: { x: xs[col], y: ys[row], width: xs[col + 1] - xs[col], height: ys[row + 1] - ys[row] } }
  })
}
export const allCells = grid => new Set(Array.from({ length: grid.rows * grid.cols }, (_, index) => index))
export const presetOf = grid => SPLIT_PRESETS.find(preset => preset.rows === grid.rows && preset.cols === grid.cols) || null

/**
 * The kept cells as nodes of one group, each in its own row and column; the place of one left out stays empty.
 * @param {Set<number>} kept
 * @param {{ cellWidth: number, gap?: number, caption?: number, pad?: number }} sizes `caption`: the line above a node; `pad`: the group's own margin.
 * @returns {{ width: number, height: number, cells: object[] }} Positions are inside the group.
 */
export function splitLayout(grid, picture, kept, { cellWidth, gap = 24, caption = 28, pad = 32 } = {}) {
  const cells = gridCells(grid, picture).filter(cell => kept.has(cell.index))
  const rowHeight = Math.round(cellWidth * (picture.height / grid.rows) / (picture.width / grid.cols))
  const rows = cells.map(cell => cell.row)
  const cols = cells.map(cell => cell.col)
  const firstRow = Math.min(...rows)
  const firstCol = Math.min(...cols)
  const step = { x: cellWidth + gap, y: caption + rowHeight + gap }
  const width = pad * 2 + (Math.max(...cols) - firstCol) * step.x + cellWidth
  const height = pad * 2 + (Math.max(...rows) - firstRow) * step.y + caption + rowHeight
  return {
    width, height,
    cells: cells.map(cell => ({ ...cell, position: { x: pad + (cell.col - firstCol) * step.x, y: pad + (cell.row - firstRow) * step.y } })),
  }
}

/** How a part is written: as the picture's own type where a browser can write it, else as PNG. A higher quality would make the parts larger than the picture. */
export function outputType(type) {
  if (type === 'image/jpeg') return { type, quality: .9, ext: 'jpg' }
  if (type === 'image/webp') return { type, quality: .9, ext: 'webp' }
  return { type: 'image/png', ext: 'png' }
}

/**
 * Cuts boxes out of a picture.
 * @param {string} src
 * @param {{ x: number, y: number, width: number, height: number }[]} boxes
 * @returns {Promise<{ blobs: Blob[], ext: string }>} One file a box, in their order.
 */
export async function cutPicture(src, boxes) {
  const response = await fetch(src)
  if (!response.ok) throw new Error('unreadable')
  const file = await response.blob()
  const { ext, ...options } = outputType(file.type)
  const blobs = []
  for (const { x, y, width, height } of boxes) {
    const bitmap = await createImageBitmap(file, x, y, width, height)
    try {
      const canvas = new OffscreenCanvas(width, height)
      canvas.getContext('2d').drawImage(bitmap, 0, 0)
      blobs.push(await canvas.convertToBlob(options))
    } finally { bitmap.close() }
  }
  return { blobs, ext }
}
