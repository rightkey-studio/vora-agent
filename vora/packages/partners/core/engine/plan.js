// Plans (docs/plan-ui): an engine in plan mode answers with a plan and ends its
// turn. The plan is a row of the timeline and a Markdown file of the conversation's
// own, which a changed version is written over; the user lets it go ahead, and
// the engine then works by it with plan mode off.

import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

const TITLE_MAX = 60
const SUMMARY_MAX = 300
const UNTITLED = '计划'
// Windows keeps these for devices, with any extension.
const DEVICE_RE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i
const HEADING_RE = /^ {0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/m
// What the card says already.
const LABEL_RE = /^(?:计划|plan)\s*[:：]\s*/i
// A block that is no prose: a list, a quote, a table, code or a rule.
const STRUCTURE_RE = /^\s*(?:[-*+]\s|\d+[.)]\s|>|\||```|~~~|---+\s*$)/

const words = markdown => markdown.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`~]+/g, '').replace(/\s+/g, ' ').trim()
const clip = (text, max) => { const all = [...text]; return all.length <= max ? text : `${all.slice(0, max - 1).join('')}…` }

/** @returns {{ title: string, summary: string }} A plan's first heading and its first paragraph, in plain words. */
export function planFacts(text) {
  const heading = HEADING_RE.exec(text)
  const body = heading ? text.slice(heading.index + heading[0].length) : text
  // A paragraph can follow its heading at once; one that leads into a list loses its colon.
  const paragraph = body.replace(new RegExp(HEADING_RE, 'gm'), '\n\n').split(/\r?\n[ \t]*\r?\n/).find(block => block.trim() && !STRUCTURE_RE.test(block))
  return { title: clip(words(heading?.[1] ?? '').replace(LABEL_RE, ''), TITLE_MAX) || UNTITLED, summary: clip(words(paragraph ?? '').replace(/[:：]$/, ''), SUMMARY_MAX) }
}

function fileName(folder, title) {
  const cleaned = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '')
  const base = !cleaned || DEVICE_RE.test(cleaned) ? UNTITLED : cleaned
  for (let count = 1; ; count += 1) {
    const name = `${base}${count > 1 ? ` ${count}` : ''}.md`
    if (!existsSync(join(folder, name))) return name
  }
}

/**
 * Writes a plan's file.
 * @param {string} folder - where the conversation keeps its plans.
 * @param {{ text: string, title: string }} plan
 * @param {string | null} [path] - the file of the version this one replaces; a new one without.
 * @returns {string} the file's path.
 */
export function writePlan(folder, { text, title }, path = null) {
  const target = path && dirname(path) === folder ? path : join(folder, fileName(folder, title))
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const temporary = join(folder, `.${basename(target)}.tmp`)
  writeFileSync(temporary, `${text.trim()}\n`, { mode: 0o600 })
  renameSync(temporary, target)
  return target
}

/** What the model reads once the user let the plan go ahead: whole, since its context may be another engine's by now. */
export const approvedText = ({ text }) => `用户批准了下面的计划，计划模式已关闭。现在按计划执行，不用再确认计划。\n\n<approved-plan>\n${text.trim()}\n</approved-plan>`
