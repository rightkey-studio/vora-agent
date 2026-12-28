/**
 * Turns a character pack from Live2D Studio (`Vora-Chibi-v01/hd/assets`) into the art of this package.
 *
 * Usage: node packages/companion/import.mjs <pack>/hd/assets
 *
 * Only what the companion plays is taken. A sheet is 4 × 4 frames, read row by row.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const source = process.argv[2]
if (!source) throw new Error('usage: import.mjs <pack>/hd/assets')
const art = join(import.meta.dirname, 'art')
const CELL = { width: 512, height: 832 }
const CLIPS = ['idle', 'talk', 'smile', 'sad', 'acknowledge', 'question', 'happy']
const OUTFITS = [
  { id: 'tee', from: 'vora-chibi-c', name: { zh: '短袖', en: 'T-shirt' } },
  { id: 'cardigan', from: 'vora-chibi-a', name: { zh: '开衫', en: 'Cardigan' } },
  { id: 'hoodie', from: 'vora-chibi-b', name: { zh: '卫衣', en: 'Hoodie' } },
  { id: 'sweater', from: 'vora-chibi-d', name: { zh: '毛衣', en: 'Sweater' } },
]
// `season` is the entry of packages/theme/season/calendar.mjs an accessory belongs to; `headTop` is where the top of the head is with it on.
const ACCESSORIES = [{ id: 'santa', season: 'christmas', name: { zh: '圣诞帽', en: 'Santa hat' }, headTop: 56 }]

/** The first row of a frame that has more than a stray pixel, over the whole idle loop. */
async function headTop(file) {
  let top = CELL.height
  for (let frame = 0; frame < 16; frame++) {
    const pixels = await sharp(file).extract({ left: frame % 4 * CELL.width, top: Math.floor(frame / 4) * CELL.height, ...CELL }).extractChannel('alpha').raw().toBuffer()
    for (let row = 0; row < top; row++) {
      let solid = 0
      for (let column = 0; column < CELL.width; column++) if (pixels[row * CELL.width + column] > 128) solid++
      if (solid > 8) top = row
    }
  }
  return top
}

rmSync(art, { recursive: true, force: true })
const outfits = []
const hats = {}
for (const { id, from, name } of OUTFITS) {
  const base = join(source, 'sprites', from)
  const manifest = JSON.parse(readFileSync(join(base, 'manifest.json'), 'utf8'))
  mkdirSync(join(art, id), { recursive: true })
  const sheets = CLIPS.map(clip => [clip, `actions/${clip}.png`])
  if (!manifest.frontOnly) {
    for (const { id: direction, file } of manifest.directions) if (direction !== 'center') sheets.push([direction, file])
    sheets.push(['turns', manifest.transitions.file])
  }
  hats[id] = {}
  await Promise.all(sheets.map(async ([sheet, file]) => {
    await sharp(join(base, file)).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(join(art, id, sheet + '.webp'))
    hats[id][sheet] = manifest.santa.poses[file].map(pose => pose.map(value => Math.round(value * 10) / 10))
  }))
  await sharp(join(base, 'preview.png')).resize(192, 192, { fit: 'inside' }).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(join(art, id, 'preview.png'))
  await sharp(join(base, 'actions/idle.png')).extract({ left: 0, top: 0, ...CELL }).resize(CELL.width / 2, CELL.height / 2).webp({ quality: 80, effort: 6 }).toFile(join(art, id, 'poster.webp'))
  outfits.push({ id, name, headTop: await headTop(join(base, 'actions/idle.png')), blink: manifest.blinkFrames,
    ...(manifest.frontOnly ? {} : { turns: manifest.transitions.coordinates }) })
}
await sharp(join(source, 'accessories/vora-chibi/santa.png')).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toFile(join(art, 'santa.webp'))
writeFileSync(join(art, 'hats.json'), JSON.stringify(hats) + '\n')
writeFileSync(join(import.meta.dirname, 'catalog.json'), JSON.stringify({ frame: { ...CELL, ms: 120, foot: [256, 800] }, turnMs: 220, scale: { min: 50, max: 200, step: 5 }, outfits, accessories: ACCESSORIES }, null, 2) + '\n')
