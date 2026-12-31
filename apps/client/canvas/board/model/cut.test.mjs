import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allCells, dragBox, fitRatio, gridCells, initialBox, outputType, presetOf, splitLayout } from './cut.mjs'

const picture = { width: 1536, height: 2048 }

test('A crop starts 8% in and a ratio takes the largest centred box', () => {
  assert.deepEqual(initialBox(picture), { x: 123, y: 164, width: 1290, height: 1720 })
  assert.deepEqual(fitRatio('16:9', picture), { x: 0, y: 592, width: 1536, height: 864 })
  assert.deepEqual(fitRatio('1:1', picture), { x: 0, y: 256, width: 1536, height: 1536 })
  assert.deepEqual(fitRatio('original', picture), { x: 0, y: 0, width: 1536, height: 2048 })
  assert.equal(fitRatio('free', picture), null)
})

test('A free box moves each side on its own and stays inside the picture', () => {
  const box = { x: 100, y: 100, width: 500, height: 500 }
  assert.deepEqual(dragBox(box, 'e', 50, 999, 'free', picture), { x: 100, y: 100, width: 550, height: 500 })
  assert.deepEqual(dragBox(box, 'nw', -500, -500, 'free', picture), { x: 0, y: 0, width: 600, height: 600 })
  assert.deepEqual(dragBox(box, 'move', 5000, -5000, 'free', picture), { x: 1036, y: 0, width: 500, height: 500 })
  assert.equal(dragBox(box, 'w', 1000, 0, 'free', picture).width, 32)
})

test('A box held to a ratio keeps the opposite corner and shrinks where it would leave the picture', () => {
  const box = { x: 100, y: 100, width: 400, height: 400 }
  const grown = dragBox(box, 'se', 200, 0, '1:1', picture)
  assert.deepEqual(grown, { x: 100, y: 100, width: 600, height: 600 })
  const wide = dragBox(box, 'se', 5000, 5000, '1:1', picture)
  assert.equal(wide.width, wide.height)
  assert.ok(wide.x + wide.width <= picture.width && wide.y + wide.height <= picture.height)
  const side = dragBox(box, 'e', 100, 0, '1:1', picture)
  assert.equal(side.width, side.height)
  assert.equal(side.y + side.height / 2, 300)
})

test('Grid cells tile the picture in reading order', () => {
  const cells = gridCells({ rows: 3, cols: 3 }, { width: 1000, height: 1000 })
  assert.equal(cells.length, 9)
  assert.deepEqual(cells[0].box, { x: 0, y: 0, width: 333, height: 333 })
  assert.deepEqual(cells[8].box, { x: 667, y: 667, width: 333, height: 333 })
  assert.equal(cells.reduce((sum, cell) => sum + cell.box.width * cell.box.height, 0), 1000 * 1000)
  assert.equal(presetOf({ rows: 3, cols: 3 }).id, 'nine')
  assert.equal(presetOf({ rows: 1, cols: 2 }), null)
})

test('A split keeps each cell in its own row and column, a left-out cell staying empty', () => {
  const grid = { rows: 2, cols: 2 }
  const kept = allCells(grid)
  kept.delete(1)
  const laid = splitLayout(grid, { width: 1000, height: 1000 }, kept, { cellWidth: 200, gap: 20, caption: 30, pad: 30 })
  assert.deepEqual(laid.cells.map(cell => [cell.index, cell.position.x, cell.position.y]), [[0, 30, 30], [2, 30, 280], [3, 250, 280]])
  assert.equal(laid.width, 30 * 2 + 220 + 200)
  // Nothing is kept above the bottom row.
  const bottom = splitLayout(grid, { width: 1000, height: 1000 }, new Set([2, 3]), { cellWidth: 200, gap: 20, caption: 30, pad: 30 })
  assert.equal(bottom.cells[0].position.y, 30)
})

test('Parts keep the type of the picture', () => {
  assert.deepEqual(outputType('image/png'), { type: 'image/png', ext: 'png' })
  assert.equal(outputType('image/jpeg').quality, .9)
  assert.equal(outputType('image/avif').type, 'image/png')
})
