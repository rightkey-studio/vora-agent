import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { createSmallPictures } from './small-pictures.mjs'

const shrink = createSmallPictures(resolve(import.meta.dirname, '../..'))

test('a picture of any kind becomes a small still copy, upright and in its proportions, and a broken one is refused without holding up the next', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'vora-small-pictures-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const image = sharp({ create: { width: 2000, height: 1000, channels: 4, background: { r: 200, g: 30, b: 30, alpha: .5 } } })
  const size = async path => { const { data, mediaType } = await shrink({ path, edge: 960 }); const { width, height, hasAlpha, exif } = await sharp(data).metadata(); assert.equal(mediaType, 'image/webp'); assert.equal(exif, undefined); return [width, height, hasAlpha] }
  for (const type of ['png', 'webp', 'jpeg', 'gif']) {
    const path = join(folder, 'a.' + type)
    await image.clone().toFormat(type).toFile(path)
    assert.deepEqual((await size(path)).slice(0, 2), [960, 480], type)
  }
  assert.equal((await size(join(folder, 'a.png')))[2], true)
  const turned = join(folder, 'turned.jpg'), little = join(folder, 'little.png'), broken = join(folder, 'broken.png')
  await image.clone().jpeg().withMetadata({ orientation: 6 }).toFile(turned)
  await sharp({ create: { width: 30, height: 20, channels: 3, background: 'red' } }).png().toFile(little)
  writeFileSync(broken, 'not a picture')
  const refused = assert.rejects(shrink({ path: broken, edge: 960 }))
  assert.deepEqual((await size(turned)).slice(0, 2), [480, 960])
  assert.deepEqual((await size(little)).slice(0, 2), [30, 20])
  await refused
})
