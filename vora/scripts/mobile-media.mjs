/**
 * Make the pictures, the clip and the code of the Vora 移动端 page (apps/client/remote/media) from the sibling website checkout: `node scripts/mobile-media.mjs`.
 * Needs ffmpeg. The code is the website's own and leads to PAGE in apps/client/remote/labels.mjs.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const site = resolve(import.meta.dirname, '../../../vora-frontend/src'), out = resolve(import.meta.dirname, '../apps/client/remote/media')
const webp = (file, width, name) => sharp(file).resize({ width }).webp({ quality: 82 }).toFile(join(out, name + '.webp'))
mkdirSync(out, { recursive: true })
for (const name of ['museum', 'autumn', 'street', 'rain']) await webp(join(site, `assets/login/portrait-${name}.jpg`), 260, name)
// Five seconds of Vora at her desk, and the frame they begin with.
const room = mkdtempSync(join(tmpdir(), 'vora-mobile-media-')), first = join(room, 'first.png'), clip = join(out, 'desk.mp4')
try {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '3', '-t', '5', '-i', join(site, 'agent-site/assets/vora-desk.mp4'), '-an', '-vf', 'scale=420:-2', '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', clip])
  execFileSync('ffmpeg', ['-v', 'error', '-i', clip, '-frames:v', '1', first])
  await webp(first, 420, 'desk')
} finally { rmSync(room, { recursive: true }) }
copyFileSync(join(site, 'agent-site/assets/qr.svg'), join(out, 'qr.svg'))
