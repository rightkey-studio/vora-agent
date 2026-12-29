import assert from 'node:assert/strict'
import { test } from 'node:test'
import { THUMBNAIL_WIDTH, fittedDetail, hasThumbnail, pictureDetail } from './detail.mjs'

// Level of detail: a picture node shows a thumbnail while small on screen, the original once large.
test('a picture node shows the smallest copy that looks sharp on screen, the original only past the largest, without flipping near an edge', () => {
  assert.equal(pictureDetail(134, 3840), THUMBNAIL_WIDTH)
  assert.equal(pictureDetail(THUMBNAIL_WIDTH * 1.2, 3840), 1024)
  assert.equal(pictureDetail(1500, 3840), 2048)
  assert.equal(pictureDetail(2560, 3840), 0)
  // Near an edge it keeps what it shows.
  assert.equal(pictureDetail(THUMBNAIL_WIDTH, 3840, THUMBNAIL_WIDTH), THUMBNAIL_WIDTH)
  assert.equal(pictureDetail(THUMBNAIL_WIDTH, 3840, 1024), 1024)
  assert.equal(pictureDetail(THUMBNAIL_WIDTH * 0.7, 3840, 1024), THUMBNAIL_WIDTH)
  assert.equal(pictureDetail(300, 3840, 0), THUMBNAIL_WIDTH)
  // No copy as wide as the picture itself: a 900px picture goes from the thumbnail to its original.
  assert.equal(pictureDetail(1000, 900), 0)
  assert.equal(pictureDetail(1000, 1500), 1024)
  assert.equal(pictureDetail(1300, 1500), 0)
})

// A 4096 copy, and a picture past 40 million pixels never whole.
test('a picture wider than 4096 has a 4096 copy; one past 40 million pixels stops there however far it is zoomed', () => {
  // A 6000×6000 picture (36 million): 4096, then its original.
  assert.equal(pictureDetail(3000, 6000, THUMBNAIL_WIDTH, 6000), 4096)
  assert.equal(pictureDetail(5000, 6000, 4096, 6000), 0)
  // 8K, 6120×10880 (66.6 million): 4096 at any size, never the original.
  assert.equal(pictureDetail(5000, 6120, 4096, 10880), 4096)
  assert.equal(pictureDetail(30000, 6120, 4096, 10880), 4096)
  assert.equal(pictureDetail(30000, 6120, 0, 10880), 4096)
  // Its height unknown, it is treated as before.
  assert.equal(pictureDetail(30000, 6120, 4096), 0)
})

test('a picture shown whole in a frame is signed at least as wide as it shows there', () => {
  // A 1520×1350 CSS stage at 2x: the 9:16 8K shows 759 CSS, 1518 device pixels wide: the 2048 copy.
  assert.equal(fittedDetail(1520, 1350, 6120, 10880, 2), 2048)
  assert.equal(fittedDetail(1520, 1350, 6120, 10880, 1), 1024)
  // A 5K-wide screen at 2x: past 4096, but 8K is never shown whole: 4096.
  assert.equal(fittedDetail(2560, 2560, 6120, 10880, 2), 4096)
  // A 4K square picture on a 2x 1600px stage: past 2048 and under its own size, so the original.
  assert.equal(fittedDetail(1600, 1600, 3840, 3840, 2), 0)
  // Shown smaller than its own size never asks for more than it is.
  assert.equal(fittedDetail(1600, 1600, 900, 900, 2), 0)
  assert.equal(fittedDetail(400, 400, 2000, 2000, 2), 1024)
  // Unknown size: the original, as before.
  assert.equal(fittedDetail(1600, 1600, 0, 0, 2), 0)
})

test('only a still upload or result known to be wider than the thumbnail has one', () => {
  const upload = { kind: 'upload', id: 'u' }
  assert.equal(hasThumbnail({ asset: upload, width: 928, height: 1232 }), true)
  assert.equal(hasThumbnail({ asset: { kind: 'generation', id: 'f', generation_id: 'g' }, width: 2048 }), true)
  assert.equal(hasThumbnail({ asset: upload, width: 400 }), false)
  assert.equal(hasThumbnail({ asset: upload }), false)
  assert.equal(hasThumbnail({ asset: upload, width: 928, gif: true }), false)
  assert.equal(hasThumbnail({ asset: { ...upload, content_type: 'image/gif' }, width: 928 }), false)
  assert.equal(hasThumbnail({ asset: { kind: 'character', id: 'i', character_id: 'c' }, width: 928 }), false)
})
