/** Upload and download have one glyph each (DESIGN.md §6.10); the icon library offers a dozen. */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = join(import.meta.dirname, '../..')
const STANDARD = new Set(['Upload02Icon', 'Download04Icon'])

test('every client uses the standard upload and download glyphs', () => {
  const others = ['apps', 'packages'].flatMap(folder => readdirSync(join(ROOT, folder), { recursive: true })
    .filter(name => /\.(?:jsx?|tsx?|mjs)$/.test(name) && !/(?:^|\/)node_modules\/|\.test\.mjs$/.test(name))
    .flatMap(name => (readFileSync(join(ROOT, folder, name), 'utf8').match(/\b(?:Upload|Download)\d\dIcon\b/g) ?? [])
      .filter(glyph => !STANDARD.has(glyph))
      .map(glyph => `${folder}/${name}: ${glyph}`)))
  assert.deepEqual([...new Set(others)], [])
})
