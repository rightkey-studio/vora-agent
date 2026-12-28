/** Words, grouping and timing of the work an agent does between its messages. */
import { toolArguments } from '../../../packages/partners/core/engine/step-list.js'
import { opensTurn, toolName, toolState, workSummary } from '../../../packages/partners/ui/timeline.js'

/** Keys sent to a program have no picture of their own: Ctrl+C would read as nothing. */
export const seen = text => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu, key => 'Ctrl+' + String.fromCharCode(key.charCodeAt(0) + 64))

const KINDS = {
  bash: 'run', pwsh: 'run', exec: 'run', exec_command: 'run', shell_command: 'run',
  read: 'read', read_image: 'read', view_image: 'read',
  glob: 'search', grep: 'search', web_search: 'web', web_fetch: 'open',
  write: 'write', edit: 'edit', str_replace_editor: 'edit', apply_patch: 'edit', file_change: 'edit',
  skill: 'skill', subagent: 'delegate', image_generation: 'image', send_voice: 'voice',
}
const VERBS = {
  zh: {
    run: ['正在运行', '已运行'], read: ['正在读取', '已读取'], search: ['正在搜索', '已搜索'], web: ['正在搜索网页', '已搜索网页'],
    open: ['正在打开', '已打开'], write: ['正在写入', '已写入'], edit: ['正在编辑', '已编辑'], skill: ['正在加载技能', '已加载技能'],
    delegate: ['正在委派', '已委派'], image: ['正在生成图片', '已生成图片'], voice: ['正在发语音', '已发语音'], use: ['正在使用', '已使用'],
  },
  en: {
    run: ['Running', 'Ran'], read: ['Reading', 'Read'], search: ['Searching', 'Searched'], web: ['Searching the web', 'Searched the web'],
    open: ['Opening', 'Opened'], write: ['Writing', 'Wrote'], edit: ['Editing', 'Edited'], skill: ['Loading skill', 'Loaded skill'],
    delegate: ['Delegating', 'Delegated'], image: ['Generating image', 'Generated image'], voice: ['Sending a voice message', 'Sent a voice message'], use: ['Using', 'Used'],
  },
}
const EXPLORING = new Set(['read', 'search'])

/** Labels shared by the work rows. */
export const workCopy = {
  zh: {
    working: '正在工作', thinking: '正在思考', thought: '思考', failed: '失败', done: '完成', unfinished: '未完成',
    command: '命令', args: '调用参数', output: '返回结果', none: '（无输出）', copy: '复制', quote: '引用回复', context: '查看上下文',
  },
  en: {
    working: 'Working', thinking: 'Thinking', thought: 'Thought', failed: 'Failed', done: 'Done', unfinished: 'Unfinished',
    command: 'Command', args: 'Arguments', output: 'Result', none: '(no output)', copy: 'Copy', quote: 'Quote', context: 'View context',
  },
}

export { toolArguments }

export const toolKind = step => (Object.hasOwn(KINDS, toolName(step)) ? KINDS[toolName(step)] : 'use')

const text = value => (typeof value === 'string' ? value.trim() : '')
const oneLine = value => text(value).replace(/\s+/gu, ' ')
/** Codex runs every command through a login shell and reports it so; only the command inside says anything. */
export const bareCommand = value => {
  const [, quote, inner] = /^\S*\/(?:zsh|bash|sh) -l?c (['"])([\s\S]*)\1$/u.exec(text(value)) ?? []
  // A command of one plain word comes without quotes.
  if (!quote) return text(value).replace(/^\S*\/(?:zsh|bash|sh) -l?c (?=\S+$)/u, '')
  return quote === '"' ? inner.replace(/\\(["\\$`])/gu, '$1') : inner.replaceAll(`'"'"'`, "'").replaceAll(`'\\''`, "'")
}
export const fileName = path => text(path).split(/[\\/]/u).filter(Boolean).at(-1) ?? ''

/** @returns {{verb: string, target: string}} What a call does and to what, in the interface language. */
export function describeTool(step, running, lang = 'zh') {
  const args = toolArguments(step)
  const kind = toolKind(step)
  const files = Array.isArray(args.changes) ? args.changes.map(change => fileName(change?.path)).filter(Boolean) : []
  const target = kind === 'run' ? oneLine(args.description) || oneLine(bareCommand(args.command))
    : kind === 'search' ? oneLine(args.pattern)
      : kind === 'web' ? oneLine(args.query)
        : kind === 'open' ? oneLine(args.url)
          : kind === 'skill' ? oneLine(args.name ?? args.skill)
            : kind === 'delegate' ? oneLine(args.description) || oneLine(args.prompt)
              : kind === 'use' ? toolName(step)
              : kind === 'voice' ? ''
                : files.length ? files.join(lang === 'en' ? ', ' : '、') : fileName(args.file_path ?? args.path)
  return { verb: VERBS[lang][kind][running ? 0 : 1], target }
}

/** @returns {object[]} Steps with each run of two or more file lookups folded into one `explore` entry. */
export function groupSteps(steps) {
  const groups = []
  for (const step of steps) {
    const last = groups.at(-1)
    if (step.kind !== 'tool' || !EXPLORING.has(toolKind(step))) groups.push(step)
    else if (last?.kind === 'explore') last.steps.push(step)
    else groups.push({ kind: 'explore', key: 'explore:' + step.key, steps: [step] })
  }
  return groups.map(entry => (entry.kind === 'explore' && entry.steps.length === 1 ? entry.steps[0] : entry))
}

/** @returns {string} The files read and searches made by a folded run of lookups. */
export function exploreText(steps, running, lang = 'zh') {
  const reads = steps.filter(step => toolKind(step) === 'read').length
  const searches = steps.length - reads
  if (lang === 'en') {
    return (running ? 'Exploring ' : 'Explored ') + [reads && `${reads} ${reads === 1 ? 'file' : 'files'}`,
      searches && `${searches} ${searches === 1 ? 'search' : 'searches'}`].filter(Boolean).join(', ')
  }
  return (running ? '正在查看 ' : '已查看 ') + [reads && `${reads} 个文件`, searches && `${searches} 次搜索`].filter(Boolean).join('、')
}

/** @returns {string} A length of time in at most two units, never less than one second. */
export function durationText(ms, lang = 'zh') {
  const seconds = Math.max(1, Math.round(ms / 1000))
  const [h, m, s] = lang === 'en' ? ['h', 'm', 's'] : [' 小时', ' 分', ' 秒']
  if (seconds < 60) return seconds + s
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return minutes + m + (seconds % 60 ? ' ' + seconds % 60 + s : '')
  return Math.floor(minutes / 60) + h + (minutes % 60 ? ' ' + minutes % 60 + m : '')
}

/** @returns {string} How long ago a message was sent; a date once a week has passed. */
export function ageText(at, lang = 'zh', now = Date.now()) {
  const minutes = Math.floor((now - at) / 60000)
  const [m, h, d] = lang === 'en' ? ['m ago', 'h ago', 'd ago'] : [' 分钟前', ' 小时前', ' 天前']
  if (minutes < 1) return lang === 'en' ? 'Just now' : '刚刚'
  if (minutes < 60) return minutes + m
  if (minutes < 1440) return Math.floor(minutes / 60) + h
  if (minutes < 10080) return Math.floor(minutes / 1440) + d
  return new Date(at).toLocaleDateString(lang === 'en' ? 'en' : 'zh-CN', { month: 'short', day: 'numeric' })
}

const rowsOf = step => (step.message ? [step.message] : [step.use, step.result]).filter(Boolean)

/** @returns {number} When the last recorded row of these steps arrived; NaN without stored times. */
export const finishedAt = steps => Math.max(...steps.flatMap(rowsOf).map(row => row.createdAt ?? NaN))

/** @returns {string} A finished work item in one line: how long it took, or what it did when the times are unknown. */
export function workLabel(steps, startedAt, lang = 'zh') {
  const ms = finishedAt(steps) - startedAt
  const thoughtOnly = steps.every(step => step.kind === 'thinking')
  if (!Number.isFinite(ms) || ms < 0) return lang === 'en' ? (thoughtOnly ? 'Thought' : 'Worked') : workSummary(steps)
  if (lang === 'en') return (thoughtOnly ? 'Thought for ' : 'Worked for ') + durationText(ms, lang)
  return (thoughtOnly ? '思考了 ' : '工作了 ') + durationText(ms, lang)
}

/** @returns {{verb: string, target: string}} What a live work item is doing right now. */
export function activity(steps, reasoning, lang = 'zh') {
  const running = steps.findLast(step => step.kind === 'tool' && toolState(step) === 'running')
  if (running) return describeTool(running, true, lang)
  return { verb: workCopy[lang][reasoning ? 'thinking' : 'working'], target: '' }
}

/**
 * Roles of the items within each turn. A turn runs from one user message, or a plan let go ahead, to the next.
 * @param {object[]} items Timeline items.
 * @param {boolean} live Whether the last turn is still running.
 * @param {Set<string>} hidden Keys of items folded away.
 * @returns {{first: Set<string>, last: Set<string>, open: boolean}} The item each answer starts with, the message it ends with,
 * and whether the last turn already shows something from the agent.
 */
export function turnEdges(items, live, hidden) {
  const first = new Set()
  const last = new Set()
  let started = false
  let reply = null
  for (const item of items) {
    if (hidden.has(item.key)) continue
    if (item.kind === 'user' || item.kind === 'start') {
      started = false
      // A steered message joins the turn under way; what was said before it is not the turn's last word.
      if (!opensTurn(item)) continue
      if (reply) last.add(reply)
      reply = null
      continue
    }
    // A finished task answers on its own, whatever was said meanwhile.
    if (item.message?.content.task) {
      if (reply) last.add(reply)
      reply = null
      started = false
    }
    if (!started && ['work', 'steps', 'plan', 'assistant', 'approval', 'question'].includes(item.kind)) {
      first.add(item.key)
      started = true
    }
    if (item.kind === 'assistant' && item.message.content.text) reply = item.key
    // A plan is the answer; what was said on the way to it has no actions of its own.
    if (item.kind === 'plan') reply = null
  }
  if (reply && !live) last.add(reply)
  return { first, last, open: started }
}
