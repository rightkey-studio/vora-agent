/**
 * Make packs/desk from the drawings: `node packages/theme/live2d/pack.mjs`. Needs the live2d-studio checkout beside this repository.
 * packs/side is kept as it is; its web version was made with the official site. The five desk clips are the ones marked final in the studio. They lose their room: only the
 * laptop's base and the folder are cut from it, so she sits on the page. What a season adds to them is made there too
 * (`scripts/studio/season.mjs`) and lies in `../season/packs`. The layers the clips share are kept once.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const night = resolve(import.meta.dirname, '../../../../live2d-studio/.studio-local/handoff/vora-night')
const out = join(import.meta.dirname, 'packs/desk')
// The canvas is 1752 × 2336. Both outlines run along the inside of the drawn line, in canvas pixels from y = 1500.
const TOP = 1500
const BASE = [[330, 383], [385, 393], [532, 426], [648, 450], [985, 516], [1004, 524], [1005, 541], [990, 549], [470, 700], [428, 703], [330, 690]]
const FOLDER = [[680, 713], [700, 701], [777, 671], [772, 660], [905, 606], [955, 605], [1030, 576], [1029, 567], [1160, 524], [1173, 526], [1210, 513], [1240, 512], [1698, 553], [1709, 565], [1707, 638], [1695, 650], [1335, 836], [950, 836], [690, 766], [683, 752], [710, 740], [706, 730], [682, 722]]
// Drawn behind her: the room, the room she leans out of, and the desk that shows once her hand is off it.
const SCENERY = new Set(['room', 'room_lean', 'desk_clear'])
const outline = points => `<polygon points="${points.map(point => point.join()).join(' ')}"/>`
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1752" height="836" fill="#fff">${outline(BASE)}${outline(FOLDER)}</svg>`)

/** Keeps one copy of equal files. @returns {string} Its name in the pack. */
function keep(name, type, bytes) {
  const file = `${name}-${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}.${type}`
  writeFileSync(join(out, file), bytes)
  return file
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const clip of ['type', 'peer', 'push', 'doze', 'chin']) {
  const from = mkdtempSync(join(tmpdir(), 'vora-clip-'))
  execFileSync('unzip', ['-q', join(night, `Vora-${clip}.zip`), 'manifest.json', 'parts/*', '-d', from])
  const manifest = JSON.parse(readFileSync(join(from, 'manifest.json'), 'utf8'))
  // The warm light around her hair and shoulders belongs to the desk lamp, and goes where the lamp goes.
  manifest.parts = await Promise.all(manifest.parts.filter(part => !part.id.startsWith('halo')).map(async part => {
    let image = sharp(join(from, part.file))
    if (SCENERY.has(part.id)) {
      const { width, height } = await image.metadata()
      const top = Math.max(part.y, TOP), size = { width, height: Math.min(part.y + height, TOP + 836) - top }
      const cut = await sharp(mask).extract({ left: part.x, top: top - TOP, ...size }).toBuffer()
      image = sharp(await image.extract({ left: 0, top: top - part.y, ...size }).ensureAlpha().composite([{ input: cut, blend: 'dest-in' }]).png().toBuffer())
      part = { ...part, y: top }
    }
    // Lossless alpha, and colour kept under transparent pixels: hair edges turn dark without it.
    return { ...part, file: keep(part.id, 'webp', await image.webp({ quality: 88, alphaQuality: 100, exact: true, smartSubsample: true }).toBuffer()) }
  }))
  manifest.headKeyforms = keep('head', 'json', readFileSync(join(from, manifest.headKeyforms)))
  writeFileSync(join(out, clip + '.json'), JSON.stringify(manifest))
  rmSync(from, { recursive: true })
}
