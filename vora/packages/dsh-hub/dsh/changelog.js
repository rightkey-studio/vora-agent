// Vora Agent changelog: one Markdown file per product version in ../changelog/.
// The format and the writing rules are in ../changelog/README.md; the release
// scripts (vora/scripts/changelog.mjs) and the Hub's Host read entries through
// this module, so both apply the same rules.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const CHANGELOG_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'changelog')

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/
const TYPES = new Set(['feature', 'improvement', 'fix'])
const TITLE_LIMIT = 40
const BODY_LIMIT = 400

/** Compare two `x.y.z` versions; negative when `a` is older. */
export function compareVersions(a, b) {
  const left = VERSION.exec(a)
  const right = VERSION.exec(b)
  if (!left || !right) throw Error(`not an x.y.z version: ${!left ? a : b}`)
  for (let index = 1; index <= 3; index++) {
    const difference = Number(left[index]) - Number(right[index])
    if (difference !== 0) return difference
  }
  return 0
}

/** Parse one entry; throws with the file name and the broken rule. */
export function parseEntry(text, fileName) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replaceAll('\r\n', '\n'))
  if (!match) throw Error(`${fileName}: missing front matter`)
  const fields = {}
  for (const line of match[1].split('\n')) {
    const field = /^([a-z]+):\s*(.*)$/.exec(line)
    if (!field) throw Error(`${fileName}: unreadable front matter line: ${line}`)
    fields[field[1]] = field[2].trim()
  }
  const { version, date, time, type, title } = fields
  const body = match[2].trim()
  if (!VERSION.test(version ?? '')) throw Error(`${fileName}: version must be x.y.z`)
  if (fileName !== `${version}.md`) throw Error(`${fileName}: file name must be ${version}.md`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) throw Error(`${fileName}: date must be YYYY-MM-DD`)
  if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time ?? '')) throw Error(`${fileName}: time must be HH:MM:SS`)
  if (!TYPES.has(type)) throw Error(`${fileName}: type must be one of ${[...TYPES].join(', ')}`)
  if (!title || [...title].length > TITLE_LIMIT) throw Error(`${fileName}: title must be 1–${TITLE_LIMIT} characters`)
  if (!body || [...body].length > BODY_LIMIT) throw Error(`${fileName}: body must be 1–${BODY_LIMIT} characters`)
  return { version, date, time, type, title, body }
}

/**
 * Read and validate every entry, newest first. Versions must rise with the
 * release moment (date and time, Beijing time), so the list has one order.
 */
export function readChangelog(directory = CHANGELOG_DIR) {
  const entries = readdirSync(directory)
    .filter(name => name.endsWith('.md') && name !== 'README.md')
    .map(name => parseEntry(readFileSync(join(directory, name), 'utf8'), name))
    .sort((a, b) => compareVersions(b.version, a.version))
  for (let index = 1; index < entries.length; index++) {
    const newer = entries[index - 1]
    const older = entries[index]
    if (`${newer.date} ${newer.time}` < `${older.date} ${older.time}`) {
      throw Error(`${newer.version}.md: released before ${older.version}.md`)
    }
  }
  return entries
}
