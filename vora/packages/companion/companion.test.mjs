import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import catalog from './catalog.json' with { type: 'json' }

const art = join(import.meta.dirname, 'art')
const CLIPS = ['idle', 'talk', 'smile', 'sad', 'acknowledge', 'question', 'happy']

test('every outfit has its clips, its picture for the menu and its place for a hat', () => {
  const hats = JSON.parse(readFileSync(join(art, 'hats.json'), 'utf8'))
  for (const { id, turns } of catalog.outfits) {
    for (const clip of CLIPS) assert(existsSync(join(art, id, clip + '.webp')), `${id}/${clip}`)
    if (turns) assert(existsSync(join(art, id, 'turns.webp')), `${id}/turns`)
    for (const file of ['preview.png', 'poster.webp']) assert(existsSync(join(art, id, file)), `${id}/${file}`)
    assert(hats[id], `${id} in hats.json`)
  }
  for (const { id } of catalog.accessories) assert(existsSync(join(art, id + '.webp')), id)
})
