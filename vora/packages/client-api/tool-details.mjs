/** Only sanitize copies sent to the desktop. Agent inputs and the persisted log retain original values. */
const hidden = '[redacted]'
const field = '(?:api[_-]?key|(?:access|auth|refresh|id|session|personal|private|client|secret)[_-]?(?:key|token|secret)|token|secret|pass(?:word|wd)|authorization|cookie|credentials?|signature)'
const sensitive = new RegExp('(?:^|[_-])' + field + '$', 'iu')
const assignment = new RegExp(String.raw`((?:^|[\s?&;,"'{])(?:--(?:[\w-]{1,64}[_-])?${field}\s+|(?:[\w-]{1,64}[_-])?${field}["']?\s*[=:]\s*))("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,&;"'}]+)`, 'giu')
const token = /\b(?:(?:sk-|sk_(?:live|test)_|rk_(?:live|test)_|whsec_|gh[opusr]_|github_pat_|glpat-|npm_|hf_|xox[baprs]-|AIza|AKIA|ASIA|LTAI|AKID)[a-zA-Z0-9_-]{8,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)/gu

/** @returns {string} Display text with recognizable credentials replaced before clipping or formatting. */
export function maskText(text) {
  if (typeof text !== 'string') return text
  return text
    .replace(/-----BEGIN [A-Z0-9 ]{0,64}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]{0,64}PRIVATE KEY-----|$)/gu, hidden)
    .replace(/(:\/\/[^\s/@:]+:)[^\s/@]+@/gu, '$1' + hidden + '@')
    .replace(/\b(Bearer|Basic)\s+[\w.~+\/-]+=*/giu, '$1 ' + hidden)
    .replace(/^([ \t]*(?:set-cookie|cookie|authorization|proxy-authorization)[ \t]*:[ \t]*)[^\r\n]*/gimu, '$1' + hidden)
    .replace(token, hidden)
    .replace(assignment, (_, prefix, value) => {
      const quote = value[0] === '"' || value[0] === "'" ? value[0] : ''
      return prefix + quote + hidden + quote
    })
}

function maskValue(value, depth = 0) {
  if (depth > 64) return hidden
  if (typeof value === 'string') {
    if (/^\s*[{\[]/u.test(value)) {
      let json
      try { json = JSON.parse(value) } catch { return maskText(value) }
      const safe = maskValue(json, depth + 1)
      return JSON.stringify(safe) === JSON.stringify(json) ? value : JSON.stringify(safe)
    }
    return maskText(value)
  }
  if (Array.isArray(value)) return value.map(child => maskValue(child, depth + 1))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) =>
      [maskText(key), sensitive.test(key) && child != null ? hidden : maskValue(child, depth + 1)]))
  }
  return value
}

/** @returns {object} Timeline row preserving all pairing, ordering and history identifiers. */
export function displayRow(row) {
  if (row.role === 'tool_use' || row.role === 'tool_result') {
    const content = { ...row.content }
    for (const key of ['name', 'arguments', 'text']) if (Object.hasOwn(content, key)) content[key] = maskValue(content[key])
    return { ...row, content }
  }
  if (row.role === 'thinking' && typeof row.content.text === 'string') return { ...row, content: { ...row.content, text: maskText(row.content.text) } }
  if (row.role === 'notice' && row.content.work && typeof row.content.text === 'string') return { ...row, content: { ...row.content, text: maskText(row.content.text) } }
  if (row.role === 'approval' || row.role === 'error') return { ...row, content: maskValue(row.content) }
  return row
}

const interaction = item => item.kind === 'approval' ? { ...item, reason: maskText(item.reason), ...(item.aim && { aim: maskText(item.aim) }), ...(item.call && { call: maskValue(item.call) }) } : item

const attended = row => ({ ...row, attention: row.attention && { ...row.attention, interactions: row.attention.interactions.map(interaction) }, answered: row.answered.map(interaction) })

/** @returns {object} What a group answers (`groups/open`, `groups/events`), with what its work asks the user masked as in a chat. */
export function displayGroup(page) {
  if (page.events) return { ...page, events: page.events.map(entry => entry.event.type === 'attention' ? { ...entry, event: attended(entry.event) } : entry) }
  return page.work ? { ...page, work: page.work.map(attended) } : page
}

/** @returns {object} Redacted snapshot, older page, or incremental feed with its original cursor. */
export function displayChat(page) {
  if (page.reset) return page
  if (page.events) return { ...page, events: page.events.map(entry => {
    const { event } = entry
    if (event.type === 'message') return { ...entry, event: { ...event, message: displayRow(event.message) } }
    if (event.type === 'interaction') return { ...entry, event: { ...event, interaction: interaction(event.interaction) } }
    return entry
  }) }
  return { ...page, messages: page.messages.map(displayRow),
    ...(page.work && { work: page.work.map(task => ({ ...task, text: maskText(task.text), ...(task.steps && { steps: task.steps.map(displayRow) }) })) }),
    ...(page.interactions && { interactions: page.interactions.map(interaction) }) }
}
