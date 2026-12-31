#!/usr/bin/env node
/**
 * Render every brand image from the two portraits and the wordmark source.
 *
 * Sources: brand/portrait.webp (hair breaks out of the circle), brand/portrait-round.webp (all inside the circle) and
 * packages/theme/wordmark.js. Outputs: the application icons, the Windows tray icon, the standalone wordmarks, the
 * new-conversation portrait, the round avatar, the default partner's embedded copy of it, and the repository's README
 * icon and link preview (brand/readme; GitHub takes the preview by hand under Settings > Social preview). Rerun after
 * changing a source.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { wordmarkFile } from '../packages/theme/wordmark.js'

const vora = resolve(import.meta.dirname, '..')
const brand = file => join(vora, 'brand', file)
const theme = file => join(vora, 'packages/theme/assets/brand', file)
const GALLERY = join(vora, 'packages/partners/core/partners/avatar-gallery.js')

// macOS icon grid: an 824px plate on a 1024px canvas. macOS 26 puts a grey plate behind icons of any other outline.
const CANVAS = 1024
const PLATE = 824
const RADIUS = 185
// The portrait's square frame, slightly smaller than the plate, keeps an even white margin around the circle.
const FRAME = Math.round(PLATE * .98)
const PORTRAIT_BLUE = '#AFC0DC'

const plate = (offset, size) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <defs><filter id="s" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-opacity="${offset ? .3 : 0}"/></filter></defs>
  <rect x="${offset}" y="${offset}" width="${PLATE}" height="${PLATE}" rx="${RADIUS}" fill="#fff" filter="url(#s)"/></svg>`)

/** Only macOS needs space around the white plate for its icon grid and shadow. */
async function renderIcons() {
  const portrait = await sharp(brand('portrait.webp')).resize(FRAME, FRAME).toBuffer()
  for (const [file, size] of [['icon-1024.png', CANVAS], ['icon-windows.png', PLATE]]) {
    const at = (size - FRAME) / 2
    await sharp(plate((size - PLATE) / 2, size)).composite([{ input: portrait, left: at, top: at }]).png().toFile(brand(file))
  }
}

/** Round portrait without its transparent margin; tiny sizes need every pixel for the face. */
async function roundPortrait(size) {
  const { data, info } = await sharp(brand('portrait-round.webp')).trim({ threshold: 0 }).toBuffer({ resolveWithObject: true })
  if (Math.abs(info.width - info.height) > 4) throw Error(`brand: portrait-round.webp is not a circle (${info.width}x${info.height})`)
  return sharp(data).resize(size, size, { fit: 'fill' }).png().toBuffer()
}

/** Windows tray ICO: PNG-compressed entries, the format Windows Vista and later read. */
async function renderTray() {
  const sizes = [16, 20, 24, 32, 40, 48, 64]
  const images = await Promise.all(sizes.map(roundPortrait))
  const header = Buffer.alloc(6 + 16 * sizes.length)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  let offset = header.length
  sizes.forEach((size, index) => {
    const entry = 6 + 16 * index
    header.writeUInt8(size, entry)
    header.writeUInt8(size, entry + 1)
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(images[index].length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += images[index].length
  })
  writeFileSync(brand('tray-windows.ico'), Buffer.concat([header, ...images]))
}

/** In-app images: the portrait for the heading, the avatar, and the avatar bytes the default partner carries. */
async function renderAppImages() {
  await sharp(brand('portrait.webp')).trim({ threshold: 0 }).resize({ width: 252 }).webp({ quality: 90 }).toFile(theme('vora-agent-portrait.webp'))
  // Partner avatars are square files cropped to a circle by the page, so the corners take the portrait's own blue.
  const avatar = await sharp(await roundPortrait(192)).flatten({ background: PORTRAIT_BLUE }).webp({ quality: 88 }).toBuffer()
  writeFileSync(theme('vora-agent-avatar.webp'), avatar)
  const source = readFileSync(GALLERY, 'utf8')
  const line = /(EVA_PORTRAIT = Object\.freeze\(\{ mediaType: 'image\/webp', data: ')[A-Za-z0-9+/=]+/u
  if (!line.test(source)) throw Error('brand: EVA_PORTRAIT changed shape in avatar-gallery.js')
  writeFileSync(GALLERY, source.replace(line, (_, head) => head + avatar.toString('base64')))
}

/** The repository front page: the icon above the README, and the 1280x640 picture GitHub shows for shared links. */
async function renderRepository() {
  const icon = sharp(brand('icon-1024.png')).extract({ left: 60, top: 60, width: 904, height: 904 })
  await icon.clone().resize(320).webp({ quality: 90 }).toFile(brand('readme/icon.webp'))
  const wordmark = await sharp(Buffer.from(wordmarkFile('light')), { density: 200 }).resize({ width: 560 }).toBuffer()
  await sharp({ create: { width: 1280, height: 640, channels: 3, background: '#F4F6FB' } }).composite([
    { input: await icon.clone().resize(400).toBuffer(), left: 110, top: 120 },
    { input: wordmark, left: 590, top: 278 },
  ]).png({ compressionLevel: 9 }).toFile(brand('readme/social-preview.png'))
}

await renderIcons()
await renderTray()
await renderAppImages()
await renderRepository()
writeFileSync(brand('wordmark.svg'), wordmarkFile('light') + '\n')
writeFileSync(brand('wordmark-dark.svg'), wordmarkFile('dark') + '\n')
console.log('brand assets: rendered the icon, tray, wordmarks, portrait, avatar and repository images')
