// The prompts Vora wrote herself, each declared once beside the code that uses it: what it is called, what it is for,
// and its text. The developer tools list them (docs/context-inspector) and let them be rewritten in place. A rewritten
// one is used until the next version of the app, which brings its own text again; nothing asks before that, since these
// belong to the app (what the user is to change for good is a rule, prompts/rules.json).
//
// A `{{slot}}` stands where the code puts something in. A text without one of its slots would leave the model without
// what it is about, so it cannot be saved.

import { readOwnedText, writeTextAtomic } from '../partners/files.js'
import { PartnerError } from '../partners/errors.js'

const SLOT = /\{\{(\w+)\}\}/g
const FILE_LIMIT = 1024 * 1024
export const PROMPT_MAX_LENGTH = 20_000

/**
 * @typedef {{ zh: string, en: string }} Words
 * @typedef {object} ShippedPrompt
 * @property {string} id
 * @property {'chat' | 'group' | 'background'} group
 * @property {Words} label
 * @property {Words} description - when it is used, and by what.
 * @property {Record<string, Words>} slots - what the code puts in, by slot.
 * @property {string} text
 */

/** @type {Map<string, ShippedPrompt>} */
const prompts = new Map()
/** @type {Map<string, string>} id → the text that stands in for the shipped one. */
let edits = new Map()

const slotsIn = text => new Set([...text.matchAll(SLOT)].map(([, name]) => name))

/**
 * Declares a prompt.
 * @param {Omit<ShippedPrompt, 'slots'> & { slots?: Record<string, Words> }} prompt
 * @returns {(values?: Record<string, string>) => string} its text as it is now, with `values` in its slots.
 */
export function shippedPrompt({ slots = {}, ...prompt }) {
  const named = slotsIn(prompt.text)
  if (named.size !== Object.keys(slots).length || Object.keys(slots).some(name => !named.has(name))) throw new TypeError(`prompt ${prompt.id} does not declare the slots of its text`)
  prompts.set(prompt.id, Object.freeze({ ...prompt, slots }))
  return (values = {}) => (edits.get(prompt.id) ?? prompt.text).replace(SLOT, (_, name) => values[name])
}

/** The rewritten prompts of one installation, in a file that names the version of the app they were written on. */
export class PromptEdits {
  /**
   * @param {string} path
   * @param {string} version - of the app that runs.
   */
  constructor(path, version) {
    Object.assign(this, { path, version })
    let kept = null
    try { kept = JSON.parse(readOwnedText(path) ?? 'null') } catch { kept = null /* A file that cannot be understood counts as none. */ }
    edits = new Map(kept?.version === version ? Object.entries(kept.texts ?? {}).filter(([id, text]) => prompts.has(id) && !this.refusal(id, text)) : [])
  }

  /** @returns {(ShippedPrompt & { shipped: string })[]} every prompt with the text it has now; `shipped` is the app's own. */
  list() { return [...prompts.values()].map(prompt => ({ ...prompt, text: edits.get(prompt.id) ?? prompt.text, shipped: prompt.text })) }

  // Why a text cannot stand in for the shipped one; null when it can.
  refusal(id, text) {
    if (typeof text !== 'string' || !text.trim()) return '内容不能为空'
    if (text.length > PROMPT_MAX_LENGTH) return `内容不能超过 ${PROMPT_MAX_LENGTH} 个字符`
    const { slots } = prompts.get(id)
    const named = slotsIn(text)
    const missing = Object.keys(slots).filter(name => !named.has(name))
    if (missing.length) return `少了${missing.map(name => ` {{${name}}}（${slots[name].zh}）`).join('、')}，补上再保存`
    const unknown = [...named].filter(name => !Object.hasOwn(slots, name))
    return unknown.length ? `没有${unknown.map(name => ` {{${name}}} `).join('、')}这个占位，去掉再保存` : null
  }

  /**
   * @param {string} id
   * @param {string | null} text - null goes back to the app's own.
   */
  set(id, text) {
    const prompt = prompts.get(id)
    if (!prompt) throw new PartnerError('not-found', '没有这份提示词')
    const refusal = text !== null && this.refusal(id, text)
    if (refusal) throw new PartnerError('invalid-prompt', refusal)
    const next = new Map(edits)
    if (text === null || text === prompt.text) next.delete(id)
    else next.set(id, text)
    writeTextAtomic(this.path, `${JSON.stringify({ version: this.version, texts: Object.fromEntries(next) }, null, 2)}\n`, FILE_LIMIT)
    edits = next
  }
}
