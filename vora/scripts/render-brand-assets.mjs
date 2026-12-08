#!/usr/bin/env node
/**
 * Render every Desktop shell brand asset from the two sources in vora/brand/.
 *
 * Upstream ships these files in apps/desktop; they are registered in
 * vora/UPSTREAM_CHANGES.md (id icons) and overwritten here, so an upstream
 * merge that touches them resolves by rerunning this script.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const BRAND = join(ROOT, 'vora', 'brand')
const DESKTOP = join(ROOT, 'apps', 'desktop')
const icon = readFileSync(join(BRAND, 'icon-1024.png'))
const wordmarkSource = readFileSync(join(BRAND, 'wordmark.svg'), 'utf8')
const WORDMARK_VIEWBOX = { x: 16, y: 30, width: 1248, height: 195 }

const wordmarkBody = wordmarkSource.slice(wordmarkSource.indexOf('>', wordmarkSource.indexOf('<svg')) + 1, wordmarkSource.lastIndexOf('</svg>'))
const wordmarkPaths = (fill) => wordmarkBody.replaceAll('currentColor', fill)

/** macOS keeps the padded rounded plate; Windows and the tray use the plate edge to edge. */
async function renderIcons() {
  await sharp(icon).png().toFile(join(DESKTOP, 'resources', 'icon-macos.png'))
  await sharp(icon).resize(1104, 1104).png().toFile(join(DESKTOP, 'resources', 'icon.png'))
  const { info } = await sharp(icon).trim({ threshold: 0 }).toBuffer({ resolveWithObject: true })
  const plate = await sharp(icon).extract({
    left: -info.trimOffsetLeft, top: -info.trimOffsetTop, width: info.width, height: info.height,
  }).resize(1024, 1024).png().toBuffer()
  await sharp(plate).toFile(join(DESKTOP, 'resources', 'icon-windows.png'))
  return plate
}

/** Windows tray ICO: PNG-compressed entries, the format Windows Vista+ reads. */
async function renderTray(plate) {
  const sizes = [16, 20, 24, 32, 40, 48, 64]
  const images = await Promise.all(sizes.map(size => sharp(plate).resize(size, size).png().toBuffer()))
  const header = Buffer.alloc(6 + 16 * sizes.length)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  let offset = header.length
  sizes.forEach((size, index) => {
    const entry = 6 + 16 * index
    header.writeUInt8(size % 256, entry)
    header.writeUInt8(size % 256, entry + 1)
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(images[index].length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += images[index].length
  })
  writeFileSync(join(DESKTOP, 'resources', 'tray-windows.ico'), Buffer.concat([header, ...images]))
}

/** Welcome page lockup: 472x40, wordmark centred, text colour follows the colour scheme. */
function renderWelcomeWordmark() {
  const width = WORDMARK_VIEWBOX.height * 472 / 40
  const x = WORDMARK_VIEWBOX.x - (width - WORDMARK_VIEWBOX.width) / 2
  writeFileSync(join(DESKTOP, 'renderer', 'assets', 'welcome-brand.svg'), `<svg width="472" height="40" viewBox="${x.toFixed(1)} ${WORDMARK_VIEWBOX.y} ${width.toFixed(1)} ${WORDMARK_VIEWBOX.height}" fill="none" xmlns="http://www.w3.org/2000/svg">
<style>
  :root { --vora-wordmark: #0f1115; }
  @media (prefers-color-scheme: dark) { :root { --vora-wordmark: #f9fafb; } }
</style>
${wordmarkPaths('var(--vora-wordmark)')}
</svg>
`)
}

/** NSIS installer header (600x196 and 2x) for both themes: icon above the wordmark. */
async function renderInstallerHeaders() {
  for (const [suffix, text] of [['', '#0f1115'], ['-dark', '#f9fafb']]) {
    for (const scale of [1, 2]) {
      const width = 600 * scale
      const height = 196 * scale
      const iconSize = 112 * scale
      const markHeight = 24 * scale
      const markWidth = Math.round(markHeight * WORDMARK_VIEWBOX.width / WORDMARK_VIEWBOX.height)
      const mark = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${markWidth}" height="${markHeight}" viewBox="${WORDMARK_VIEWBOX.x} ${WORDMARK_VIEWBOX.y} ${WORDMARK_VIEWBOX.width} ${WORDMARK_VIEWBOX.height}">${wordmarkPaths(text)}</svg>`)
      const name = `brand${suffix}${scale === 2 ? '-2x' : ''}.png`
      await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([
          { input: await sharp(icon).resize(iconSize, iconSize).png().toBuffer(), left: (width - iconSize) / 2, top: 14 * scale },
          { input: await sharp(mark).png().toBuffer(), left: Math.round((width - markWidth) / 2), top: height - markHeight - 22 * scale },
        ])
        .png().toFile(join(DESKTOP, 'installer', 'assets', name))
    }
  }
  const sidebar = 164
  await sharp({ create: { width: sidebar, height: 314, channels: 4, background: '#eef2fb' } })
    .composite([{ input: await sharp(icon).resize(112, 112).png().toBuffer(), left: 26, top: 40 }])
    .png().toFile(join(DESKTOP, 'installer', 'assets', 'uninstaller-sidebar.png'))
}

const plate = await renderIcons()
await renderTray(plate)
renderWelcomeWordmark()
await renderInstallerHeaders()
console.log('brand assets: rendered apps/desktop resources, installer headers, and welcome wordmark')
