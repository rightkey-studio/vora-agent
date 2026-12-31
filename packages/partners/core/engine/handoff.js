// Handoff text for a rebuilt engine context, assembled by code from the
// timeline and never by a model. Modified from Cindy's agentHandoff
// (Apache-2.0, Copyright 2026 XD Inc.; see NOTICE): its rules are ported (the
// newest turns verbatim, each older turn as one line, a hard budget, and a
// pointer to history search for the rest) and the code is written for this project.
//
// Lengths are UTF-16 code units (`String#length`), an upper bound of the
// characters in the text however they are counted, so the budget holds for
// any reading of 「字」. No cut splits a surrogate pair.

import { stamp } from './local-stamp.js'
import { errandText, isErrand } from './errand.js'
import { isVoiceCall, voiceCallText } from './voice-call.js'

// The rows by which the host hands over what is nobody's message here: a group's work, what became of a request, and what a conversation a partner opened is for.
const HANDED = ['group-work', 'request-answer', 'conversation-opened', 'schedule-fired']

export const HANDOFF_BUDGET = 16000
const RECENT_TURNS = 4
const DIGEST_LINE_MAX = 120
const TOOL_LINE_MAX = 160
const OLDER_HEADING = '\n\n## 更早的对话（每轮一行）\n'
const RECENT_HEADING = '\n\n## 最近的对话（逐字）\n'
const LINE_SEPARATOR = '\n'
const TURN_SEPARATOR = '\n\n'
const OMITTED = '\n…（中间省略）…\n'

export const HANDOFF_REASONS = Object.freeze({
  'context-overflow': '上下文超出了模型窗口',
  'compaction-failed': '上下文压缩失败',
  'native-session-recovery': '原来的引擎会话不可用',
  compact: '用户压缩了上下文',
  'preset-change': '用户更换了工作方式',
  'engine-switch': '用户更换了执行引擎',
  'project-folders': '项目文件夹已更改',
  'partner-change': '现在由你接着做',
  migration: '对话迁入了伙伴系统',
  'quick-chat': '以下是你和用户此前的对话',
  continued: '原来的对话正在另一个程序里使用，用户新开了这个对话接着做',
})

// Who the timeline belongs to. A partner's main task, and a project task a partner does (`thread`), keep the history
// tool; a task has neither a partner nor these tools, so what the handoff leaves out is for the user to fill in.
const SUBJECTS = Object.freeze({
  partner: { speaker: '伙伴', what: '这条主任务', missing: '记录里看不到的细节，用 history_search 按话题查原文后再回答' },
  thread: { speaker: '助手', what: '这个会话', missing: '记录里看不到的细节，用 history_search 按话题查原文后再回答' },
  task: { speaker: '助手', what: '这个任务', missing: '记录里看不到的细节如实说明，需要时问用户' },
})

const isLeadSurrogate = code => code >= 0xd800 && code <= 0xdbff
const isTrailSurrogate = code => code >= 0xdc00 && code <= 0xdfff

// At most `units` code units from the start or from the end of `text`.
function head(text, units) {
  if (units >= text.length) return text
  return text.slice(0, isLeadSurrogate(text.charCodeAt(units - 1)) ? units - 1 : units)
}

function tail(text, units) {
  if (units >= text.length) return text
  const start = text.length - units
  return text.slice(isTrailSurrogate(text.charCodeAt(start)) ? start + 1 : start)
}

const oneLine = text => text.replace(/\s+/g, ' ').trim()
const clip = (text, max) => (text.length <= max ? text : `${head(text, max - 1)}…`)

// Keeps the beginning (the request) and the end (where it stopped) of a text
// longer than `max`; the middle gives way.
function excerpt(text, max) {
  if (text.length <= max) return text
  const room = max - OMITTED.length
  return head(text, Math.ceil(room / 2)) + OMITTED + tail(text, Math.floor(room / 2))
}

// Rows that belong to no turn of the primary model: a stretch of a voice call, and what it did for a group elsewhere.
const standsAlone = message => isVoiceCall(message) || isErrand(message)
const aloneName = message => (isErrand(message) ? '在子会话里做的事' : '语音通话')
const textOf = message => (isErrand(message) ? errandText(message.content) : isVoiceCall(message) ? voiceCallText(message.content) : typeof message.content?.text === 'string' ? message.content.text : '')

// A turn starts at a user message and runs until the next one; a stretch of a
// voice call is a turn of its own. Earlier handoffs, reasoning and other
// notices are not conversation and are left out. Each reply is told under the
// name of whoever gave it: a project task may have changed hands. A task the
// partner did while it kept talking (quick.js) is a turn of its own, under what
// was asked for, placed where it ended.
function turnsOf(messages, current, nobody) {
  const changes = messages.filter(message => message.role === 'agent_switch' && message.content.reason === 'partner-change')
  const nameOf = partner => partner?.name ?? nobody
  let speaker = changes.length ? nameOf(changes[0].content.from) : current
  const turns = []
  const works = new Map()
  for (const message of messages) {
    if (changes.includes(message)) speaker = nameOf(message.content.to)
    if (standsAlone(message)) {
      turns.push({ at: message.createdAt, rows: [message], speaker })
      continue
    }
    const { work, kind, agent } = message.content
    // What a sub-agent did is in the result of the call that sent it off.
    if (agent) continue
    if (work) {
      if (!works.has(work)) works.set(work, { rows: [], speaker })
      const turn = works.get(work)
      if (message.role === 'thinking' || message.role === 'notice' && !['work', 'work-note', ...HANDED].includes(kind)) continue
      turn.rows.push(message.role === 'notice' && !HANDED.includes(kind) ? { ...message, role: 'user' } : message)
      Object.assign(turn, { at: message.createdAt, seq: message.seq })
      continue
    }
    const approved = message.role === 'notice' && ['plan-approved', ...HANDED].includes(kind)
    if (!approved && ['agent_switch', 'thinking', 'notice'].includes(message.role)) continue
    if (message.role === 'user' || approved || turns.length === 0 || standsAlone(turns.at(-1).rows[0])) turns.push({ at: message.createdAt, rows: [], speaker })
    turns.at(-1).rows.push(message)
  }
  for (const turn of works.values()) {
    if (!turn.rows.length) continue
    const at = turns.findLastIndex(row => row.rows.at(-1).seq < turn.seq) + 1
    turns.splice(at, 0, turn)
  }
  return turns.filter(turn => turn.rows.some(row => textOf(row) || row.role === 'tool_use' || row.role === 'notice'))
}

const PLAN_APPROVED = '用户批准了上面的计划，开始执行。'

function toolLine(row) {
  if (row.role === 'tool_use') return `（调用工具 ${row.content.name ?? ''} ${clip(oneLine(String(row.content.arguments ?? '')), TOOL_LINE_MAX)}）`
  if (row.role === 'tool_result') return `（工具结果${row.content.isError ? '·出错' : ''}：${clip(oneLine(textOf(row)), TOOL_LINE_MAX)}）`
  if (row.role === 'error') return `（出错：${clip(oneLine(textOf(row) || row.content.message || ''), TOOL_LINE_MAX)}）`
  return null
}

function verbatim(turn) {
  const lines = []
  for (const row of turn.rows) {
    if (standsAlone(row)) lines.push(`### ${aloneName(row)}（${stamp(row.createdAt)}）\n${textOf(row)}`)
    else if (row.content.kind === 'group-work') lines.push(`### 群里交办的工作（${stamp(row.createdAt)}）\n${textOf(row)}`)
    else if (['request-answer', 'conversation-opened', 'schedule-fired'].includes(row.content.kind)) lines.push(`### 宿主通知（${stamp(row.createdAt)}）\n${textOf(row)}`)
    else if (row.role === 'notice') lines.push(`### 用户（${stamp(row.createdAt)}）\n${PLAN_APPROVED}`)
    else if (row.role === 'plan') lines.push(`### ${turn.speaker}给出的计划\n${textOf(row)}`)
    else if (row.role === 'user') lines.push(`### 用户（${stamp(row.createdAt)}）\n${textOf(row)}`)
    else if (row.role === 'assistant') lines.push(`### ${turn.speaker}\n${textOf(row)}`)
    else {
      const line = toolLine(row)
      if (line) lines.push(line)
    }
  }
  return lines.join('\n')
}

function digest(turn) {
  if (standsAlone(turn.rows[0])) return clip(`- ${stamp(turn.at)} ${aloneName(turn.rows[0])}：${oneLine(textOf(turn.rows[0]))}`, DIGEST_LINE_MAX)
  const user = turn.rows.find(row => row.role === 'user')
  const reply = turn.rows.findLast(row => row.role === 'assistant')
  const plan = turn.rows.findLast(row => row.role === 'plan')
  const approved = turn.rows.some(row => row.content.kind === 'plan-approved')
  const given = turn.rows.find(row => HANDED.includes(row.content.kind))
  const parts = [user ? `用户：${oneLine(textOf(user))}` : given ? oneLine(given.content.summary ?? textOf(given)) : approved ? PLAN_APPROVED : null, plan ? `计划：${plan.content.title}` : null, reply ? `${turn.speaker}：${oneLine(textOf(reply))}` : null].filter(Boolean)
  return clip(`- ${stamp(turn.at)} ${parts.join(' → ') || '（工具操作）'}`, DIGEST_LINE_MAX)
}

// Codex keeps one JSON object a line, and images inside them as base64.
const recordNote = path => `完整过程在原对话的记录文件 ${path}，缺少细节时先查它，那里可能还有之后的进展；它每行一个 JSON，单行可能有几 MB 图片数据，用脚本只取需要的文字，不要整份读出，也不要改动它`

const omittedNote = count => `（另有 ${count} 轮更早的对话未列出）`
// The least the older turns can take: their heading and how many there are.
const olderFloor = count => (count ? OLDER_HEADING.length + omittedNote(count).length : 0)

/**
 * The text is `header`, then the older turns (heading, the count of turns not
 * listed, one line per listed turn), then the recent turns word for word.
 * Every part is measured before it is placed, so the whole stays within
 * HANDOFF_BUDGET. The newest turn is kept word for word unless it does not fit
 * beside the header and the count of the older turns; then only its middle is
 * cut and the text fills the budget.
 * @param {{ role: string, content: object, createdAt: number }[]} messages - one session's timeline in order.
 * @param {{ reason: keyof HANDOFF_REASONS, subject?: keyof SUBJECTS, name?: string, record?: string | null }} options - `name`
 *   is the partner that gave the latest replies in a project task; `record` the file with everything the earlier engine
 *   session did, for the model to read what the text leaves out.
 * @returns {{ text: string, turns: number, verbatimTurns: number, digestTurns: number, omittedTurns: number }}
 */
export function buildHandoff(messages, { reason, subject = 'partner', name, record = null }) {
  if (!Object.hasOwn(HANDOFF_REASONS, reason)) throw new TypeError(`unknown handoff reason: ${reason}`)
  if (!Object.hasOwn(SUBJECTS, subject)) throw new TypeError(`unknown handoff subject: ${subject}`)
  const { speaker, what, missing } = SUBJECTS[subject]
  const turns = turnsOf(messages, name ?? speaker, speaker)
  const header = `[交接] ${HANDOFF_REASONS[reason]}，${what}换了新的引擎上下文。以下由宿主按聊天记录整理，不是用户的新消息；${record ? recordNote(record) : missing}。`
  if (turns.length === 0) return { text: `${header}\n\n（此前没有对话。）`, turns: 0, verbatimTurns: 0, digestTurns: 0, omittedTurns: 0 }

  const fixed = header.length + RECENT_HEADING.length
  // turns[0, unplaced) are the turns not yet in `recent`.
  let unplaced = turns.length - 1
  const recent = [excerpt(verbatim(turns[unplaced]), HANDOFF_BUDGET - fixed - olderFloor(unplaced))]
  let recentSize = recent[0].length
  while (unplaced > 0 && recent.length < RECENT_TURNS) {
    const block = verbatim(turns[unplaced - 1])
    const size = recentSize + TURN_SEPARATOR.length + block.length
    if (fixed + size + olderFloor(unplaced - 1) > HANDOFF_BUDGET) break
    recent.unshift(block)
    recentSize = size
    unplaced -= 1
  }

  // One line per older turn, newest first, while the line and the count of the turns left still fit.
  const lines = []
  let linesSize = 0
  let omitted = unplaced
  while (omitted > 0) {
    const line = digest(turns[omitted - 1])
    const size = linesSize + (lines.length ? LINE_SEPARATOR.length : 0) + line.length
    const rest = omitted - 1
    const olderSize = OLDER_HEADING.length + size + (rest ? omittedNote(rest).length + LINE_SEPARATOR.length : 0)
    if (fixed + recentSize + olderSize > HANDOFF_BUDGET) break
    lines.unshift(line)
    linesSize = size
    omitted = rest
  }

  const older = omitted ? [omittedNote(omitted), ...lines] : lines
  const text = `${header}${older.length ? OLDER_HEADING + older.join(LINE_SEPARATOR) : ''}${RECENT_HEADING}${recent.join(TURN_SEPARATOR)}`
  return { text, turns: turns.length, verbatimTurns: recent.length, digestTurns: lines.length, omittedTurns: omitted }
}
