/**
 * Make the packs in packs/ from the drawings: `node packages/theme/live2d/pack.mjs`. Needs the live2d-studio and vora-frontend
 * checkouts beside this repository. The three desk clips lose their room: only the laptop's base and the folder are cut from it,
 * so she sits on the page, and the layers they share are kept once.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const siblings = resolve(import.meta.dirname, '../../../../..')
const night = join(siblings, 'live2d-studio/.studio-local/handoff/vora-night')
const out = join(import.meta.dirname, 'packs')
// The canvas is 1752 × 2336. Both outlines run along the inside of the drawn line, in canvas pixels from y = 1500.
const TOP = 1500
const BASE = [[330, 383], [385, 393], [532, 426], [648, 450], [985, 516], [1004, 524], [1005, 541], [990, 549], [470, 700], [428, 703], [330, 690]]
const FOLDER = [[680, 713], [700, 701], [777, 671], [772, 660], [905, 606], [955, 605], [1030, 576], [1029, 567], [1160, 524], [1173, 526], [1210, 513], [1240, 512], [1698, 553], [1709, 565], [1707, 638], [1695, 650], [1335, 836], [950, 836], [690, 766], [683, 752], [710, 740], [706, 730], [682, 722]]
const outline = points => `<polygon points="${points.map(point => point.join()).join(' ')}"/>`
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1752" height="836" fill="#fff">${outline(BASE)}${outline(FOLDER)}</svg>`)

/** Keeps one copy of equal files. @returns {string} Its name in the desk pack. */
function keep(name, type, bytes) {
  const file = `${name}-${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}.${type}`
  writeFileSync(join(out, 'desk', file), bytes)
  return file
}

rmSync(out, { recursive: true, force: true })
mkdirSync(join(out, 'desk'), { recursive: true })
cpSync(join(siblings, 'vora-frontend/docs/agent-site-ui/live2d/cup-pair-web'), join(out, 'side'), { recursive: true })
for (const clip of ['type', 'doze', 'chin']) {
  const from = mkdtempSync(join(tmpdir(), 'vora-clip-'))
  execFileSync('unzip', ['-q', join(night, `Vora-${clip}.zip`), 'manifest.json', 'parts/*', '-d', from])
  const manifest = JSON.parse(readFileSync(join(from, 'manifest.json'), 'utf8'))
  // The warm light around her hair belongs to the desk lamp.
  manifest.parts = await Promise.all(manifest.parts.filter(part => part.id !== 'halo').map(async part => {
    let image = sharp(join(from, part.file))
    if (part.id === 'room') {
      image = sharp(await image.extract({ left: 0, top: TOP, width: 1752, height: 836 }).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer())
      part = { ...part, x: 0, y: TOP }
    }
    // Lossless alpha, and colour kept under transparent pixels: hair edges turn dark without it.
    return { ...part, file: keep(part.id, 'webp', await image.webp({ quality: 88, alphaQuality: 100, exact: true, smartSubsample: true }).toBuffer()) }
  }))
  manifest.headKeyforms = keep('head', 'json', readFileSync(join(from, manifest.headKeyforms)))
  writeFileSync(join(out, 'desk', clip + '.json'), JSON.stringify(manifest))
  rmSync(from, { recursive: true })
}
