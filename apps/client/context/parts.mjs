/** What a model read for one message, as a tree in the order it was read, measured against what the engine counted. */
import { maskText } from '../../../packages/client-api/tool-details.mjs'

/** The six parts of a context in the order the model reads them. Each keeps its colour everywhere. */
export const CATEGORIES = ['engine', 'tools', 'partner', 'you', 'history', 'message']
const OF = {
  engine: ['base', 'permissions', 'environment', 'instructions', 'engine'],
  tools: ['tool', 'skill', 'engine-skills'],
  partner: ['identity', 'name', 'job-title', 'description', 'origin', 'soul', 'partner-instructions', 'spoken-language', 'memory-rules', 'memory', 'task-rules', 'apps', 'quick-rules', 'group-rules'],
  you: ['profile', 'projects', 'project', 'project-rules'],
}
const CATEGORY = Object.fromEntries(Object.entries(OF).flatMap(([category, kinds]) => kinds.map(kind => [kind, category])))
const TALK = new Set(['summary', 'assistant', 'thinking', 'tool-call', 'tool-result', 'handoff', 'lead', 'clock', 'attachment', 'input'])
// What goes along with the words of a message, before them.
const ALONG = new Set(['handoff', 'lead', 'clock', 'attachment'])
const SCOPES = { 'engine-skills': 'listed', lead: 'again' }
const BUILT = new Set(['base', 'permissions', 'instructions'])
// Written down by Vora when the partner was made; nothing sets it.
const NOTED = new Set(['origin'])
const MONO = new Set(['tool-call', 'tool-result', 'environment', 'permissions'])

/**
 * Whose a part is. `write` can be changed right here; `system` came with the app and is not meant to be: a change lasts
 * until the next update. `reset` can go back to what was shipped.
 */
export const OWNER = {
  set: { write: true }, file: { write: true }, rule: { write: true, reset: true }, vora: { write: true, reset: true, system: true },
  built: {}, auto: {},
}
/** Whether the words can be changed right here. */
export const writable = row => Boolean((row.save || row.write) && OWNER[row.change]?.write)

// A rough count: the engines' tokenizers differ, and only their total is exact.
const CJK = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/gu
export function tokensIn(text) {
  const wide = text.match(CJK)?.length ?? 0
  return Math.ceil(wide * 0.7 + (text.length - wide) / 4)
}
const sum = rows => rows.reduce((total, row) => total + row.tokens, 0)
const firstLine = text => text.split('\n').find(line => line.trim())?.trim().slice(0, 60) ?? ''
const runs = (rows, opens) => rows.reduce((list, row) => { if (!list.length || opens(row, list.at(-1))) list.push([]); list.at(-1).push(row); return list }, [])

/**
 * Whether what was sent holds this text; a prompt's `{{slot}}` stands for anything.
 * @param {string} sent
 * @param {string} text
 */
export function carries(sent, text) {
  let from = 0
  return text.split(/\{\{\w+\}\}/).every(piece => {
    const words = piece.trim(), at = sent.indexOf(words, from)
    from = at + words.length
    return at !== -1
  })
}

/**
 * One line of the tree.
 * @typedef {object} Part
 * @property {string} id - unique among its siblings, and the same when the message is looked at again.
 * @property {string} name
 * @property {number} tokens
 * @property {string} [kind] - a root's category.
 * @property {string} [help] - its explanation in the dictionary.
 * @property {keyof typeof OWNER} [change]
 * @property {string} [text]
 * @property {number} [cut] - how long the text was before it was cut.
 * @property {string} [off] - said instead of a count, for what takes no room.
 * @property {boolean} [next] - what is set now differs from what was sent.
 * @property {(text: string) => Promise<void>} [save]
 * @property {() => Promise<{ text: string, revision: string }>} [read] - for a text that is read only once it is looked at.
 * @property {(text: string, revision: string) => Promise<{ text: string, revision: string }>} [write] - keeps such a text.
 * @property {string} [about] - its explanation, where the dictionary has none.
 * @property {Part[]} [children]
 */

const group = (id, name, children, more) => ({ id, name, tokens: sum(children), children, ...more })

function leaf(row, index, t) {
  const { kind, name, text, source, deferred, length } = row, label = t.kinds[kind] ?? t.kinds.engine
  // A cut text still weighs what all of it did; a tool left for later weighs nothing yet.
  const tokens = deferred ? 0 : Math.round(tokensIn(text) * (length ? length / text.length : 1))
  return {
    id: kind + index, name: kind === 'input' ? firstLine(text) || label : kind === 'tool-call' && name ? `${label} ${name}` : ['tool', 'skill', 'attachment', 'engine'].includes(kind) && name ? name : label,
    tokens, text: maskText(text), help: t.help[kind] ? kind : undefined, scope: t.scopes[SCOPES[kind]], mono: MONO.has(kind) || undefined,
    change: CATEGORY[kind] === 'engine' ? BUILT.has(kind) ? 'built' : 'auto' : kind === 'tool' ? source === 'engine' ? 'built' : 'vora' : ['partner', 'you'].includes(CATEGORY[kind]) && !NOTED.has(kind) ? 'set' : 'auto',
    ...(length ? { cut: length } : {}), ...(deferred ? { off: t.deferred } : kind === 'attachment' ? { off: t.uncounted } : {}),
  }
}

/** The parts of a kind that can be changed, in place of what was sent of it. `at` is which row of its kind this is. */
function withSources(row, node, at, sources, t) {
  const groups = sources?.[row.kind]
  const own = groups?.find(list => list.some(source => source.text && carries(row.text, source.text))) ?? groups?.[at]
  if (!own || row.source === 'engine' && row.kind !== 'project-rules') return [node]
  const present = own.filter(source => source.text === undefined || source.text.trim())
  // The engine puts the files of several folders together; only the project's own is known here.
  if (row.kind === 'project-rules') {
    const [file] = present
    if (!file || !carries(row.text, file.text)) return [node]
    const rest = row.text.replace(file.text.trim(), '').trim(), tokens = tokensIn(file.text)
    return [{ ...node, ...file, tokens, next: false }, ...(rest.length > 400 ? [{ ...node, id: node.id + 'rest', name: t.otherRules, tokens: node.tokens - tokens, text: maskText(rest) }] : [])]
  }
  return present.map(source => source.text === undefined ? { ...node, ...source } : ({ help: node.help, ...source, tokens: own.length === 1 ? node.tokens : tokensIn(source.text), next: !carries(row.text, source.text) }))
}

// The engine keeps what Vora said of the partner each time any of it changes. Only the newest of each kind counts; the others are copies.
function current(rows) {
  let run = 0
  const stamped = rows.flatMap(row => { if (TALK.has(row.kind)) run++; return ['partner', 'you'].includes(CATEGORY[row.kind]) ? [{ row, run }] : [] })
  const newest = new Map(stamped.map(({ row, run }) => [row.kind, run]))
  const old = stamped.filter(({ row, run }) => run !== newest.get(row.kind) || row.stale)
  return { live: stamped.filter(item => !old.includes(item)).map(({ row }) => row), copies: runs(old, (item, list) => item.run !== list[0].run).map(list => list.map(({ row }) => row)) }
}

// Codex lists the skills one to a line, with where each is kept.
function skillsIn(node) {
  const rows = [...(node.text ?? '').matchAll(/^- ([^\s:][^:\n]*): (.*?)(?: \((?:file|path): (.+?)\))?$/gm)]
  if (rows.length < 2) return node
  const children = rows.map(([line, name, about, path], index) => ({ id: name + index, name, tokens: tokensIn(line), change: 'auto', text: about, path }))
  return { ...node, text: undefined, children: [...children, { id: 'about', name: node.name, tokens: Math.max(0, node.tokens - sum(children)), change: 'auto', text: node.text }] }
}

function toolParts(rows, leaves, others, t) {
  const of = test => rows.flatMap((row, index) => test(row) ? [leaves[index]] : [])
  const listed = of(row => row.kind === 'engine-skills').map(skillsIn)
  const mine = of(row => row.kind === 'tool' && row.source === 'vora'), own = of(row => row.kind === 'tool' && row.source !== 'vora')
  // Skills Vora mounts are also in the engine's list, where it has one.
  const skills = of(row => row.kind === 'skill' && !others.some(other => other.source === 'engine' && !TALK.has(other.kind) && row.text.trim() && other.text.includes(row.text.trim().slice(0, 80))))
  return [
    ...(own.length ? [group('engine-tools', t.engineTools, own, { change: 'built', help: 'engineTools' })] : []), ...listed,
    ...(skills.length ? [group('skills', t.kinds['engine-skills'], skills, { change: 'auto', help: 'engine-skills', scope: t.scopes.listed })] : []),
    ...(mine.length ? [group('vora-tools', t.voraTools, mine, { change: 'vora', help: 'voraTools', scope: t.scopes.loaded, off: mine.every(row => row.off) ? t.uncounted : undefined })] : []),
  ]
}

// Several of one kind stand under one line.
const gathered = (nodes, t) => [...Map.groupBy(nodes, node => node.name)].map(([name, list]) => list.length === 1 ? list[0] : group('several-' + list[0].id, t.several(name, list.length), list, { change: list[0].change }))

/** The conversation as the messages it is made of, each with what answering it brought. */
function turns(rows, t) {
  const leaves = rows.map((row, index) => ({ row, node: leaf(row, index, t) }))
  const lead = []
  while (leaves.length && leaves[0].row.kind === 'summary') lead.push(leaves.shift().node)
  // A message begins with what was sent along with it.
  const opens = ({ row }, list) => (row.kind === 'input' || ALONG.has(row.kind)) && list.some(item => !ALONG.has(item.row.kind))
  return [...lead, ...runs(leaves, opens).map((list, index) => group('turn' + index, firstLine(list.find(item => item.row.kind === 'input')?.row.text ?? '') || t.untitled, list.map(item => item.node), { change: 'auto', turn: true }))]
}

/**
 * @param {object} view
 * @param {{ rows: object[], complete: boolean, engine: string | null }} view.context - what `partners/context` answers.
 * @param {object | null} view.usage - what the engine counted for the message; without it the parts are added up.
 * @param {Record<string, object[][]> | null} view.sources - by kind, what can be changed (sources.mjs); null for an earlier message.
 * @param {object} view.t - the words.
 * @returns {{ used: number, window: number | null, counted: boolean, parts: Part[], rest: number, unseen: boolean }}
 */
export function contextTree({ context, usage, sources, t }) {
  const { rows } = context, { live, copies } = current(rows), seen = {}
  const system = rows.filter(row => !TALK.has(row.kind) && !['partner', 'you'].includes(CATEGORY[row.kind]))
  const leaves = system.map((row, index) => leaf(row, index, t)), tools = system.map(row => CATEGORY[row.kind] === 'tools')
  const mine = category => live.flatMap((row, index) => {
    if (CATEGORY[row.kind] !== category) return []
    const at = seen[row.kind] ??= 0
    seen[row.kind]++
    return withSources(row, { ...leaf(row, index, t), id: row.kind + at }, at, sources, t)
  })
  const old = copies.map((list, index) => ({
    id: 'copy' + index, name: t.copy(index + 1), tokens: sum(list.map((row, at) => leaf(row, at, t))), change: 'auto', text: maskText(list.map(row => `## ${t.kinds[row.kind]}\n\n${row.text}`).join('\n\n')),
  }))
  const talk = section => rows.filter(row => TALK.has(row.kind) && row.section === section), after = talk('after')
  const children = {
    engine: gathered(leaves.filter((_, index) => !tools[index]), t),
    tools: toolParts(system.filter((_, index) => tools[index]), leaves.filter((_, index) => tools[index]), rows, t),
    partner: [...mine('partner'), ...(old.length ? [group('copies', t.copies(old.length), old, { change: 'auto', help: 'copies' })] : [])],
    you: mine('you'),
    history: [...turns(talk('before'), t), ...(after.length ? [group('answering', t.thisTurn, after.map((row, index) => leaf(row, index, t)), { change: 'auto', turn: true })] : [])],
    message: talk('now').map((row, index) => leaf(row, index, t)),
  }
  const parts = CATEGORIES.filter(id => children[id].length).map(id => group(id, t.categories[id], children[id], { kind: id, help: id }))
  const estimate = sum(parts), counted = usage?.used > 0
  return { used: counted ? usage.used : estimate, window: usage?.window ?? null, counted, unseen: !context.complete, ...fitted(parts, estimate, counted ? usage.used : estimate) }
}

// The parts are estimates: together they never say more than the engine counted.
function fitted(parts, estimate, used) {
  if (estimate <= used) return { parts, rest: used - estimate }
  const shrink = rows => rows.map(row => ({ ...row, tokens: Math.round(row.tokens * used / estimate), ...(row.children ? { children: shrink(row.children) } : {}) }))
  return { parts: shrink(parts), rest: 0 }
}

const BIG = 20_000
/**
 * What is worth a look, and where it is. Only what can be counted is said.
 * @returns {({ id: 'copies' | 'turn', path: string[], tokens: number } | { id: 'missed', message: string, tokens: number, numbers: number[] })[]}
 */
export function findings({ parts, used }, messages) {
  const found = [], root = id => parts.find(row => row.id === id)?.children ?? []
  const old = root('partner').find(row => row.id === 'copies')
  if (old) found.push({ id: 'copies', path: ['partner', 'copies'], tokens: old.tokens, count: old.children.length })
  const said = root('history').filter(row => row.turn), big = said.reduce((most, row) => row.tokens > (most?.tokens ?? 0) ? row : most, null)
  if (said.length > 2 && big.tokens > used * .1) {
    found.push({ id: 'turn', path: ['history', big.id], tokens: big.tokens, name: big.name, files: sum(big.children.filter(row => row.id.startsWith('tool-result'))) > big.tokens / 2 })
  }
  const missed = messages.filter((row, index) => index && row.usage?.input && row.usage.input - row.usage.cached > BIG)
  if (missed.length) found.push({ id: 'missed', message: missed.at(-1).id, numbers: missed.map(row => row.number), tokens: missed.reduce((total, { usage }) => total + usage.input - usage.cached, 0) })
  return found
}
