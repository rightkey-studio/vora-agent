// Vora Agent changelog: one Markdown file per product version in entries/. The format and the writing rules are in
// README.md; the release scripts (vora/scripts/changelog.mjs) and the Host read entries through this module, so both
// apply the same rules.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const CHANGELOG_DIR = join(import.meta.dirname, 'entries')
/** One highlight clip per version at most; the update card plays it. Not packed into the application. */
export const MEDIA_DIR = join(import.meta.dirname, 'media')

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/
const TYPES = new Set(['feature', 'improvement', 'fix'])
const TITLE_LIMIT = 40
const BODY_LIMIT = 400
// The sectioned format (format 2): a summary and 1–5 topics, each an emoji, a short title, its authors and 1–5 points.
// A point is one「- 」line short enough to stay on one line of the 更新公告.
const SUMMARY_LIMIT = 40
const SECTION_LIMIT = 5
const SECTION_TITLE_LIMIT = 20
const POINT_LIMIT = 5
const POINT_WIDTH = 36
const HEADING = /^##\s+(\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)\s+(\S.*)$/u
const AUTHORS = /^@[\w.-]+(?:\s+@[\w.-]+)*$/u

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

const length = text => [...text].length
// Latin letters, digits and spaces take half the width of a Chinese character.
const width = text => [...text].reduce((sum, char) => sum + (char <= '\u00ff' ? .5 : 1), 0)

function parseSections(body, fileName) {
  const fail = reason => { throw Error(`${fileName}: ${reason}`) }
  const lines = body.split('\n').map(line => line.trim())
  if (lines.find(Boolean) !== undefined && !lines.find(Boolean).startsWith('## ')) fail('the body must start with a ## section')
  const sections = []
  for (const line of lines) {
    if (line.startsWith('## ')) {
      const heading = HEADING.exec(line)
      if (!heading) fail(`a section heading must be 「## <emoji> <title>」: ${line}`)
      if (length(heading[2]) > SECTION_TITLE_LIMIT) fail(`a section title must be at most ${SECTION_TITLE_LIMIT} characters: ${heading[2]}`)
      sections.push({ emoji: heading[1], title: heading[2].trim(), authors: null, points: [] })
    } else if (line) {
      const section = sections.at(-1)
      if (section.authors === null) {
        if (!AUTHORS.test(line)) fail(`the line under 「${section.title}」 must name its authors as @name: ${line}`)
        section.authors = line.split(/\s+/u).map(name => name.slice(1))
      } else {
        const point = line.startsWith('- ') ? line.slice(2).trim() : ''
        if (!point) fail(`each line under 「${section.title}」 must be a point 「- <text>」: ${line}`)
        if (/[。；]/u.test(point)) fail(`a point says one thing, without 。 or ；: ${point}`)
        if (width(point) > POINT_WIDTH) fail(`a point must be at most ${POINT_WIDTH} characters wide: ${point}`)
        section.points.push(point)
      }
    }
  }
  if (sections.length === 0 || sections.length > SECTION_LIMIT) fail(`an entry has 1–${SECTION_LIMIT} sections`)
  return sections.map(section => {
    if (section.authors === null) fail(`「${section.title}」 names no authors`)
    if (section.points.length === 0 || section.points.length > POINT_LIMIT) fail(`「${section.title}」 must have 1–${POINT_LIMIT} points`)
    return { emoji: section.emoji, title: section.title, authors: section.authors, detail: section.points.map(point => '- ' + point).join('\n') }
  })
}

/**
 * Parse one entry; throws with the file name and the broken rule. A front matter with `summary` is the sectioned
 * format (`format: 2`, with `sections`, whose `detail` holds one「- 」line per point); without it, the earlier single-message format (`format: 1`, with `type`,
 * `title` and `body`), which released entries keep. Either format may carry `minimumVersionReason`: why this release
 * raises release.json's `minimumVersion` (vora/scripts/release-rules.mjs).
 */
export function parseEntry(text, fileName) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replaceAll('\r\n', '\n'))
  if (!match) throw Error(`${fileName}: missing front matter`)
  const fields = {}
  for (const line of match[1].split('\n')) {
    const field = /^([a-zA-Z]+):\s*(.*)$/.exec(line)
    if (!field) throw Error(`${fileName}: unreadable front matter line: ${line}`)
    fields[field[1]] = field[2].trim()
  }
  const { version, date, time, type, title, summary, minimumVersionReason } = fields
  const body = match[2].trim()
  if (minimumVersionReason === '') throw Error(`${fileName}: minimumVersionReason must not be empty`)
  const reason = minimumVersionReason === undefined ? {} : { minimumVersionReason }
  if (!VERSION.test(version ?? '')) throw Error(`${fileName}: version must be x.y.z`)
  if (fileName !== `${version}.md`) throw Error(`${fileName}: file name must be ${version}.md`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) throw Error(`${fileName}: date must be YYYY-MM-DD`)
  if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time ?? '')) throw Error(`${fileName}: time must be HH:MM:SS`)
  if (summary !== undefined) {
    if (type !== undefined || title !== undefined) throw Error(`${fileName}: a sectioned entry has summary instead of type and title`)
    if (!summary || length(summary) > SUMMARY_LIMIT) throw Error(`${fileName}: summary must be 1–${SUMMARY_LIMIT} characters`)
    return { version, date, time, format: 2, summary, sections: parseSections(body, fileName), ...reason }
  }
  if (!TYPES.has(type)) throw Error(`${fileName}: type must be one of ${[...TYPES].join(', ')}`)
  if (!title || length(title) > TITLE_LIMIT) throw Error(`${fileName}: title must be 1–${TITLE_LIMIT} characters`)
  if (!body || length(body) > BODY_LIMIT) throw Error(`${fileName}: body must be 1–${BODY_LIMIT} characters`)
  return { version, date, time, format: 1, type, title, body, ...reason }
}

/**
 * Read and validate every entry, newest first. Versions must rise with the
 * release moment (date and time, Beijing time), so the list has one order.
 */
export function readChangelog(directory = CHANGELOG_DIR) {
  const entries = readdirSync(directory)
    .filter(name => name.endsWith('.md'))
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
