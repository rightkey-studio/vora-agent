// What a Pi model read for one input, from the session's file. Pi writes every
// message there with the prompt's sections and the tools it declared, and
// where a compaction started the history over. It keeps no id of Vora's, so an
// input is found by its words and the time it went.

// Pi's own sections of the prompt; any other but Vora's `partner` is shown under Pi's name for it.
const SECTIONS = Object.freeze({ preamble: 'base', tools: 'base', rules: 'base', docs: 'base', model: 'environment', cwd: 'environment', skills: 'engine-skills', project_context: 'project-rules' })
const CLOCK_RE = /^<current-time [^>]*>[^<]*<\/current-time>/

const partText = part => (part.type === 'text' ? part.text : part.type === 'image' ? '[图片]' : JSON.stringify(part))
const textOf = content => (typeof content === 'string' ? content : (content ?? []).map(partText).join('\n'))
const wordsOf = content => (typeof content === 'string' ? content : (content ?? []).filter(part => part.type === 'text').map(part => part.text).join('\n\n'))

// The entries from the first to the last one written; what was left on another branch is not among them.
function branch(entries) {
  const byId = new Map(entries.map(entry => [entry.id, entry]))
  const path = []
  for (let entry = entries.at(-1); entry; entry = byId.get(entry.parentId)) path.unshift(entry)
  return path
}

// The prompt and tools as the last of `messages` leaves them: a later section takes the place of the one before.
function declared(messages) {
  const sections = new Map()
  const tools = new Map()
  const added = []
  for (const message of messages) {
    const content = textOf(message.content)
    if (content) added.push(content)
    for (const [name, value] of Object.entries(message.sections ?? {})) value === null ? sections.delete(name) : sections.set(name, value)
    for (const { name } of message.toolsRemoved ?? []) tools.delete(name)
    for (const tool of message.toolsAdded ?? []) tools.set(tool.name, tool)
  }
  return [
    ...added.map(text => ({ kind: 'instructions', text, mixed: true })),
    ...[...sections].map(([name, text]) => name === 'partner'
      ? { kind: 'instructions', text: text.replace(/^<partner>\n?|\n?<\/partner>$/g, ''), mixed: true }
      : { kind: SECTIONS[name] ?? 'engine', name, text }),
    ...[...tools.values()].map(tool => ({ kind: 'tool', name: tool.name, text: [tool.description, JSON.stringify(tool.parameters, null, 2)].filter(Boolean).join('\n\n') })),
  ]
}

function userEntries(content) {
  const words = wordsOf(content)
  const clock = words.match(CLOCK_RE)?.[0] ?? ''
  return [{ kind: 'clock', text: clock }, { kind: 'input', text: words.slice(clock.length).trim(), mixed: true }]
}

function entriesOf(entry) {
  if (entry.type === 'compaction' || entry.type === 'branch_summary') return [{ kind: 'summary', text: entry.summary ?? '' }]
  if (entry.type === 'custom_message') return [{ kind: 'engine', name: entry.customType, text: textOf(entry.content) }]
  if (entry.type !== 'message') return []
  const { message } = entry
  switch (message.role) {
    case 'user': return userEntries(message.content)
    case 'toolResult': return [{ kind: 'tool-result', name: message.toolName, text: textOf(message.content) }]
    case 'assistant': return message.content.map(part => part.type === 'toolCall' ? { kind: 'tool-call', name: part.name, text: JSON.stringify(part.arguments) }
      : part.type === 'thinking' ? { kind: 'thinking', text: part.thinking ?? '' } : { kind: 'assistant', text: partText(part) })
    default: return []
  }
}

const isSystem = entry => entry.type === 'message' && entry.message.role === 'system'
const isReply = entry => entry.type === 'message' && entry.message.role === 'assistant'

/**
 * @param {string} session - the session file's content, one JSON entry per line.
 * @param {import('../engine/interface.js').ContextInput} input
 * @returns {import('../engine/interface.js').EngineContext | null}
 */
export function piContext(session, { text, at }) {
  const path = branch(session.split('\n').flatMap(line => {
    // Pi may be writing the last line.
    try { return line.trim() ? [JSON.parse(line)] : [] } catch { return [] }
  }).filter(entry => entry.id && entry.type !== 'session'))
  const asked = path.filter(entry => entry.type === 'message' && entry.message.role === 'user' && wordsOf(entry.message.content).includes(text))
  if (!asked.length) return null
  const away = entry => Math.abs(entry.message.timestamp - at)
  const input = asked.reduce((nearest, entry) => (away(entry) < away(nearest) ? entry : nearest))
  const place = path.indexOf(input)
  const find = (from, test) => { const found = path.findIndex((entry, index) => index > from && test(entry)); return found === -1 ? path.length : found }
  const answered = find(place, isReply)
  const end = find(answered, entry => entry.type === 'message' && entry.message.role === 'user')

  let history = path.slice(0, answered)
  let prompt = history.filter(isSystem).map(entry => entry.message)
  const compacted = history.findLastIndex(entry => entry.type === 'compaction')
  if (compacted !== -1) {
    const compaction = history[compacted]
    const kept = history.findIndex(entry => entry.id === compaction.firstKeptEntryId)
    const later = history.slice(compacted + 1)
    if (compaction.systemMessage) prompt = [compaction.systemMessage, ...later.filter(isSystem).map(entry => entry.message)]
    history = [compaction, ...(kept === -1 ? [] : history.slice(kept, compacted).filter(entry => entry.type !== 'compaction')), ...later]
  }
  // Pi leaves a failed reply out when it tries again.
  const omitted = new Set(path.slice(0, answered).filter(entry => entry.type === 'context_edit' && entry.replacement === null).map(entry => entry.targetId))
  history = history.filter(entry => !omitted.has(entry.id))
  const reply = path[answered]?.message
  const usage = reply?.usage
  const entries = [
    ...declared(prompt).map(entry => ({ section: 'before', ...entry })),
    ...history.flatMap(entry => entriesOf(entry).map(row => ({ section: entry === input ? 'now' : 'before', ...row }))),
    ...path.slice(answered, end).flatMap(entry => entriesOf(entry).map(row => ({ section: 'after', ...row }))),
  ]
  const inputTokens = usage ? usage.input + usage.cacheRead + usage.cacheWrite : 0
  return { entries: entries.filter(entry => entry.text.trim() || entry.kind === 'tool'), model: reply?.model ?? null, inputTokens: inputTokens || null }
}
