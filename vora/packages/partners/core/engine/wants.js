// What an agent asks leave for, told the same way whichever engine asked: the kind of act, the act itself, the files it
// changes and how, and what "always allow" would cover. Used by the Host and by the interface, so nothing of Node here.

import { toolArguments } from './step-list.js'

/** Keys sent to a program have no picture of their own: Ctrl+C would read as nothing. */
export const seen = text => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu, key => 'Ctrl+' + String.fromCharCode(key.charCodeAt(0) + 64))

const TOOL_KINDS = {
  bash: 'run', pwsh: 'run', exec: 'run', exec_command: 'run', shell_command: 'run',
  read: 'read', read_image: 'read', view_image: 'read',
  glob: 'search', grep: 'search', web_search: 'web', web_fetch: 'open',
  write: 'write', edit: 'edit', str_replace_editor: 'edit', apply_patch: 'edit', file_change: 'edit',
  skill: 'skill', subagent: 'delegate', image_generation: 'image', send_voice: 'voice',
}
/** What a tool does, by the name its call has in the timeline. */
export const kindOfTool = name => Object.hasOwn(TOOL_KINDS, name) ? TOOL_KINDS[name] : 'use'

const text = value => typeof value === 'string' ? value.trim() : ''
/** Codex runs every command through a login shell and reports it so; only the command inside says anything. */
export function bareCommand(value) {
  const [, quote, inner] = /^\S*\/(?:zsh|bash|sh) -l?c (['"])([\s\S]*)\1$/u.exec(text(value)) ?? []
  // A command of one plain word comes without quotes.
  if (!quote) return text(value).replace(/^\S*\/(?:zsh|bash|sh) -l?c (?=\S+$)/u, '')
  return quote === '"' ? inner.replace(/\\(["\\$`])/gu, '$1') : inner.replaceAll(`'"'"'`, "'").replaceAll(`'\\''`, "'")
}

/** The usual ways a command deletes or empties something. A command not found here is not said to be safe. */
const DELETES = /(?:^|[\s;|&"'(/\\])(?:rm|rmdir|unlink|shred|del|erase|rd|remove-item|truncate|mkfs)\s|\s--?delete\b|\bgit\s+(?:clean|reset\s+--hard)\b|\bdrop\s+(?:table|database)\b/iu
export const deletesIn = command => DELETES.test(command)

// ── the files a call changes ────────────────────────────────────────────────

/** A row keeps this much of one file's change, and of all of them. */
const FILE_MAX = 8_000
const CALL_MAX = 40_000
/** Lines around a change that stay the same and are still shown. */
const AROUND = 2

const lines = value => value === '' ? [] : value.replace(/\r\n/gu, '\n').replace(/\n$/u, '').split('\n')

/** @returns {string} what replaced what, as lines that begin with `-`, `+` or a space. */
export function diffOf(before, after) {
  const [old, next] = [lines(before), lines(after)]
  let head = 0, tail = 0
  while (head < Math.min(old.length, next.length) && old[head] === next[head]) head += 1
  while (tail < Math.min(old.length, next.length) - head && old.at(-1 - tail) === next.at(-1 - tail)) tail += 1
  const same = rows => rows.map(row => ' ' + row)
  return [...same(old.slice(Math.max(0, head - AROUND), head)), ...old.slice(head, old.length - tail).map(row => '-' + row), ...next.slice(head, next.length - tail).map(row => '+' + row),
    ...same(old.slice(old.length - tail, old.length - tail + AROUND))].join('\n')
}

/** The lines of a unified diff that say something: not the names of the files it is about. */
const hunksOf = diff => {
  const rows = lines(diff), first = rows.findIndex(row => row.startsWith('@@'))
  return (first > 0 && rows.slice(0, first).every(row => !row || /^(?:diff |index |--- |\+\+\+ |new |deleted |similarity |rename )/u.test(row)) ? rows.slice(first) : rows).join('\n')
}

/**
 * The files of one call as the timeline keeps them, with as much of each change as a row holds.
 * @param {{ path: string, kind: string, diff?: string }[]} changes
 * @returns {{ path: string, kind: string, diff?: string, added?: number, removed?: number, cut?: true }[]}
 */
export function keptChanges(changes) {
  let room = CALL_MAX
  return changes.map(({ path, kind, diff: given }) => {
    const row = { ...(path && { path }), ...(kind && { kind }) }
    if (typeof given !== 'string' || !given.trim()) return row
    const diff = hunksOf(given), rows = diff.split('\n'), kept = diff.slice(0, Math.min(FILE_MAX, room))
    room -= kept.length
    return { ...row, added: rows.filter(line => line[0] === '+').length, removed: rows.filter(line => line[0] === '-').length, ...(kept && { diff: kept }), ...(kept.length < diff.length && { cut: true }) }
  })
}

/** What a tool that names one file did to it: every replacement it makes, or the whole of what it writes. */
export const editDiff = ({ before, after, edits }) => edits?.length ? edits.map(edit => diffOf(text0(edit.before), text0(edit.after))).join('\n@@\n') : typeof before === 'string' || typeof after === 'string' ? diffOf(text0(before), text0(after)) : ''
const text0 = value => typeof value === 'string' ? value : ''

const FILE_KINDS = { add: 'add', create: 'add', write: 'write', update: 'update', delete: 'delete' }
/** @returns {ReturnType<typeof keptChanges>} the files a call changes; none for any other call. */
export function filesOf(call) {
  if (!call || !['write', 'edit'].includes(kindOfTool(call.name))) return []
  const args = toolArguments({ use: { content: call } })
  if (Array.isArray(args.changes)) return args.changes.filter(row => typeof row?.path === 'string').map(row => ({ ...row, kind: FILE_KINDS[row.kind] ?? 'update' }))
  const path = text(args.file_path ?? args.path)
  if (!path) return []
  const writes = kindOfTool(call.name) === 'write' || args.command === 'create'
  const diff = writes ? editDiff({ after: args.content ?? args.file_text }) : editDiff({ before: args.old_string ?? args.old_str, after: args.new_string ?? args.new_str ?? args.insert_line_text, edits: args.edits?.map?.(row => ({ before: row?.old_string, after: row?.new_string })) })
  return keptChanges([{ path, kind: writes ? 'write' : 'update', diff }])
}

// ── what a call looked at ───────────────────────────────────────────────────

/** @returns {string[]} the files a call read, as it names them. Codex reads with commands and says which files (`reads`). */
export function readsOf(call) {
  const kind = call ? kindOfTool(call.name) : ''
  if (!['read', 'run'].includes(kind)) return []
  const args = toolArguments({ use: { content: call } })
  return (kind === 'read' ? [args.file_path ?? args.path] : Array.isArray(args.reads) ? args.reads : []).filter(path => text(path))
}

// Codex tells which page it opened only once it has, when the call already stands as a search.
const OPENED = '打开网页：'
export const openedText = url => OPENED + url
/** @returns {string} the address of the page a call opened; empty for any other. */
export function pageOf(call, result = '') {
  const kind = call ? kindOfTool(call.name) : ''
  const url = kind === 'open' ? text(toolArguments({ use: { content: call } }).url) : kind === 'web' && result.startsWith(OPENED) ? result.slice(OPENED.length).trim() : ''
  return /^https?:/iu.test(url) && URL.canParse(url) ? url : ''
}

// ── what an approval is for ─────────────────────────────────────────────────

// What an engine asks to do ends its reason, and names what it is about.
const WANTS = { 命令: 'command', 网址: 'url', 路径: 'path', 文件: 'files' }
// How DSH says in the reason that a call leaves the sandbox, before why.
const ESCALATES = /^escalate sandbox to [\w-]+: /u

/**
 * @param {{ reason?: string, toolName?: string, aim?: string, call?: { name: string, arguments: unknown }, connector?: { name: string, title: string }, outside?: string[] }} interaction
 * @returns {{ want: 'command' | 'files' | 'url' | 'path' | 'other', what: string, files: object[], aim: string, why: string, from: string, escapes: boolean, deletes: boolean }}
 *   `what` is the act itself, `aim` the agent's words for it, `why` its reason, `from` the sub-agent that asks, `escapes` whether it leaves the sandbox.
 */
export function wantOf({ reason, toolName, aim: said, call, connector, outside = [] }) {
  const given = seen(text(reason)), bare = given.replace(ESCALATES, ''), escapes = bare !== given
  const [, from = '', told] = /^(来自子 Agent.*)?\n?([\s\S]*)$/u.exec(bare)
  const [, about, named] = /(?:^|\n)(命令|网址|路径|文件)：([\s\S]+)$/u.exec(told) ?? []
  const args = call ? toolArguments({ use: { content: call } }) : {}, kind = call ? kindOfTool(call.name) : 'use'
  const files = filesOf(call).map(file => ({ ...file, ...(outside.includes(file.path) && { outside: true }) }))
  const [want, what] = connector ? ['other', ''] : kind === 'run' ? ['command', bareCommand(args.command)] : kind === 'open' ? ['url', text(args.url)] : files.length ? ['files', files.map(file => file.path).join('\n')]
    : ['read', 'search'].includes(kind) ? ['path', text(args.file_path ?? args.path)] : ['other', '']
  const why = connector ? '' : about ? told.slice(0, told.length - named.length - about.length - 1).trim() : told
  const rest = { files, from, escapes, deletes: files.some(file => file.kind === 'delete') || want === 'command' && deletesIn(what) }
  if (!what && about && !connector) return { ...rest, want: WANTS[about], what: named, aim: text(said), why, deletes: about === '命令' && deletesIn(named) }
  // Nothing says in a word what it is about, so all it was called with is shown.
  if (!what) return { ...rest, want: 'other', what: [!connector && toolName, Object.keys(args).length > 0 && JSON.stringify(args, null, 2)].filter(Boolean).join('\n'), aim: text(said), why: why === text(said) ? '' : why }
  const aim = text(said) || (kind === 'run' ? text(args.description) : '')
  return { ...rest, want, what, aim, why: why === aim ? '' : why }
}

// ── what "always allow" covers ──────────────────────────────────────────────

// Programs that run whatever they are given: allowing one by its name would allow everything.
const RUNS_ANYTHING = /^(?:(?:ba|z|da|fi|k|c|tc)?sh|pwsh|powershell|cmd|sudo|doas|su|env|xargs|eval|exec|source|nohup|time|timeout|command|watch|python[\d.]*|node|deno|bun|ruby|perl|php|lua|osascript|ssh|docker|podman|kubectl|find|awk|sed|npx|uvx|curl|wget|start|call)(?:\.exe)?$/iu
/** The one program a command runs, null for a command made of several or one that can run any other. */
function programOf(command) {
  if (/[;&|<>`$(){}\n]/u.test(command)) return null
  const [first] = command.split(/\s/u, 1)
  return /^[\w][\w.+-]*$/u.test(first) && !RUNS_ANYTHING.test(first) ? first : null
}

/**
 * What the user would no longer be asked about in this conversation: `keys` for the Host, `kind` and `name` for the words.
 * @param {Parameters<typeof wantOf>[0] & { confirm?: unknown, hidden?: string[] }} interaction `hidden` are files in the folder that hold settings or keys: each is allowed by itself.
 * @returns {{ keys: string[], kind: 'program' | 'command' | 'folder' | 'file' | 'files' | 'site' | 'place' | 'tool', name?: string } | null} null where every single time needs the user: something is deleted, or nothing says what it is.
 */
export function scopeOf(interaction) {
  const { toolName, call, connector, confirm, outside = [], hidden = [] } = interaction
  if (confirm || toolName === 'permissions') return null
  const { want, what, files, deletes } = wantOf(interaction)
  if (deletes || !what) return null
  switch (want) {
    case 'command': {
      const program = programOf(what)
      return program ? { keys: ['program:' + program], kind: 'program', name: program } : { keys: ['command:' + what], kind: 'command' }
    }
    case 'files': {
      if (!files.length) return null
      const keys = [...new Set(files.map(file => outside.includes(file.path) || hidden.includes(file.path) ? 'file:' + file.path : 'folder'))]
      return { keys, kind: keys.length > 1 ? 'files' : keys[0] === 'folder' ? 'folder' : 'file' }
    }
    case 'url': return URL.canParse(what) ? { keys: ['site:' + new URL(what).host], kind: 'site', name: new URL(what).host } : null
    case 'path': return { keys: ['place:' + what], kind: 'place' }
    default: return call || connector ? { keys: ['tool:' + toolName], kind: 'tool', name: connector ? connector.title : toolName } : null
  }
}
