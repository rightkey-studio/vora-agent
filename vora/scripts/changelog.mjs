#!/usr/bin/env node
/**
 * Vora Agent changelog gate for releases.
 *
 *   node vora/scripts/changelog.mjs check   every entry is valid and the newest one is release.json's version
 *   node vora/scripts/changelog.mjs notes   prints that entry as Markdown for the GitHub release notes
 *
 * Entries live in vora/packages/dsh-hub/changelog/; format: its README.md.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readChangelog } from '../packages/dsh-hub/dsh/changelog.js'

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

/** Release notes body: the title as a heading, then the entry's text. */
export function releaseNotes(entry = releaseEntry()) {
  if (entry.format === 1) return `### ${entry.title}\n\n${entry.body}\n`
  return `${entry.summary}\n\n` + entry.sections
    .map(section => `### ${section.emoji} ${section.title}\n\n${section.detail}（${section.authors.map(name => '@' + name).join(' ')}）\n`).join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command] = process.argv.slice(2)
  if (command === 'check') console.log(`changelog: ${releaseEntry().version} ok`)
  else if (command === 'notes') process.stdout.write(releaseNotes())
  else throw Error('usage: changelog.mjs <check|notes>')
}
