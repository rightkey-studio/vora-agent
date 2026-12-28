/** Upload and download have one glyph each, play and pause are solid (DESIGN.md §6.10); the icon library offers others. */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = join(import.meta.dirname, '../..')
const STANDARD = new Set(['Upload02Icon', 'Download04Icon'])

/** @returns {string[]} Where the clients name a glyph that `found` matches, as `file: glyph`. */
const uses = found => [...new Set(['apps', 'packages'].flatMap(folder => readdirSync(join(ROOT, folder), { recursive: true })
  .map(name => `${folder}/${name.replaceAll('\\', '/')}`)
  .filter(name => /\.(?:jsx?|tsx?|mjs)$/.test(name) && !/\/node_modules\/|\.test\.mjs$/.test(name))
  .flatMap(name => (readFileSync(join(ROOT, name), 'utf8').match(found) ?? []).map(glyph => `${name}: ${glyph}`))))]

test('every client uses the standard upload and download glyphs', () => {
  assert.deepEqual(uses(/\b(?:Upload|Download)\d\dIcon\b/g).filter(use => !STANDARD.has(use.split(': ')[1])), [])
})

test('the outlined play and pause are drawn nowhere', () => {
  assert.deepEqual(uses(/\b(?:Play|Pause)(?:Circle)?(?:\d\d)?Icon\b/g).filter(use => !use.startsWith('packages/icons/solid.mjs')), [])
})
