#!/usr/bin/env node
/**
 * Vora Agent changelog gate for releases.
 *
 *   node vora/scripts/changelog.mjs check   every entry is valid and the newest one is release.json's version
 *   node vora/scripts/changelog.mjs notes   prints that entry as Markdown for the GitHub release notes
 *
 * Entries live in vora/packages/dsh-hub/changelog/; format: its README.md. A version may have one highlight clip,
 * changelog/media/<version>.mp4 or .webp, which the update card plays.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MAX_CHANGES, MAX_MEDIA_BYTES, MEDIA_TYPES } from '../apps/desktop/update-manifest.mjs'
import { CHANGELOG_DIR, readChangelog } from '../packages/dsh-hub/dsh/changelog.js'

const VORA = join(dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(readFileSync(join(VORA, 'release.json'), 'utf8'))

/** The entry for release.json's version, which must also be the newest entry. */
export function releaseEntry() {
  const entries = readChangelog()
  const entry = entries.find(item => item.version === version)
  if (!entry) throw Error(`changelog: no entry for ${version}; add vora/packages/dsh-hub/changelog/${version}.md`)
  if (entries[0] !== entry) throw Error(`changelog: ${entries[0].version}.md is newer than the release version ${version}`)
  return entry
}

/** The newest entries the update manifest carries; entries in the format before 0.1.8 are left out. */
export function releaseChanges() {
  releaseEntry()
  return readChangelog().filter(entry => entry.format === 2).slice(0, MAX_CHANGES)
    .map(({ version, date, time, summary, sections }) => ({ version, date, time, summary, sections }))
}

/**
 * The release version's highlight clip.
 * @param {string} [directory] Where the clips are kept.
 * @returns {{ path: string, extension: string, type: string, size: number } | null}
 */
export function releaseMedia(directory = join(CHANGELOG_DIR, 'media')) {
  const found = Object.entries(MEDIA_TYPES).map(([extension, type]) => ({ path: join(directory, `${version}.${extension}`), extension, type }))
    .filter(clip => existsSync(clip.path))
  if (found.length > 1) throw Error(`changelog: ${version} has ${found.length} highlight clips; keep one`)
  if (found.length === 0) return null
  const { size } = statSync(found[0].path)
  if (size === 0 || size > MAX_MEDIA_BYTES) throw Error(`changelog: the highlight clip of ${version} must be 1–${MAX_MEDIA_BYTES} bytes, not ${size}`)
  return { ...found[0], size }
}

/** Release notes body: the title as a heading, then the entry's text. */
export function releaseNotes(entry = releaseEntry()) {
  if (entry.format === 1) return `### ${entry.title}\n\n${entry.body}\n`
  return `${entry.summary}\n\n` + entry.sections
    .map(section => `### ${section.emoji} ${section.title}\n\n${section.detail}\n\n${section.authors.map(name => '@' + name).join(' ')}\n`).join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command] = process.argv.slice(2)
  if (command === 'check') console.log(`changelog: ${releaseEntry().version} ok, ${releaseMedia() ? 'with' : 'without'} a highlight clip`)
  else if (command === 'notes') process.stdout.write(releaseNotes())
  else throw Error('usage: changelog.mjs <check|notes>')
}
