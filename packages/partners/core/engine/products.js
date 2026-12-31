import { PartnerError } from '../partners/errors.js'
import { readBundledSkill } from '../partners/skills.js'

// What the built-in Apps and product plugins (任务, 本地生成, 健身饮食) give
// every partner: tools and the skills that teach them, in engine-neutral form.
// They join a partner's sessions on whichever engine runs them, unless the
// user switched the App off for that partner (capabilities.js); a task has
// none. The conductor wraps each tool so it runs only inside the session's
// running turn and is told the turn's inputs, which is what a product's own
// write rules read.

const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/
const OUTPUT = { type: 'object', additionalProperties: true }

/**
 * A product plugin's tool. `execute` gets the call as the conductor resolved it.
 * @typedef {object} ProductTool
 * @property {string} name
 * @property {string} description
 * @property {object} parameters - JSON Schema; the product checks its own arguments.
 * @property {object} [output]
 * @property {(args: object, call: ProductCall) => Promise<object> | object} execute
 */

/**
 * @typedef {object} ProductCall
 * @property {AbortSignal} signal
 * @property {string} callId
 * @property {string} sessionId - the partner's session the call comes from.
 * @property {{ id: string, name: string }} partner - who calls, as named now.
 * @property {import('./interface.js').EngineTurn} turn
 * @property {(request: { reason: string, card: object, bind: (callbacks: { allow: (receipt: object) => void, cancel: () => void }) => () => void }) => Promise<void>} approve - The App binds a live confirmation to its controls. Only the App can acknowledge it. Rejection or interruption removes the binding.
 */

function checkTool(owner, tool) {
  if (!tool || typeof tool !== 'object') throw new PartnerError('invalid-product', `${owner} 的工具定义无效`)
  if (typeof tool.name !== 'string' || !TOOL_NAME.test(tool.name)) throw new PartnerError('invalid-product', `${owner} 的工具名「${tool.name}」无效`)
  if (typeof tool.description !== 'string' || !tool.description.trim()) throw new PartnerError('invalid-product', `${owner} 的工具 ${tool.name} 缺少说明`)
  if (tool.parameters?.type !== 'object') throw new PartnerError('invalid-product', `${owner} 的工具 ${tool.name} 的参数必须是对象`)
  if (typeof tool.execute !== 'function') throw new PartnerError('invalid-product', `${owner} 的工具 ${tool.name} 不能执行`)
  return { name: tool.name, description: tool.description, parameters: tool.parameters, output: tool.output ?? OUTPUT, execute: tool.execute }
}

// Held by the Assistant plugin itself, so products can provide before the
// partner runtime is up; the conductor listens for changes while it runs.
export class ProductCapabilities {
  constructor() {
    // One entry per provision, in the order they came.
    this.entries = new Set()
    this.listeners = new Set()
  }

  /** Calls `listener` whenever the set changes; returns the call that stops it. */
  onChange(listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  changed() {
    for (const listener of this.listeners) listener()
  }

  /**
   * @param {string} owner - the product's name as the user knows it (任务).
   * @param {{ id?: string, description?: string, tools?: ProductTool[], skills?: string[] }} capabilities - `id` is what a
   *   partner's switch is stored by, the name when a product gives none; `description` says in one line what a partner can
   *   do with it; `skills` are bundle directories.
   * @returns {() => void} withdraws them.
   */
  provide(owner, { id = owner, description = '', tools = [], skills = [] }) {
    if (typeof owner !== 'string' || !owner.trim()) throw new PartnerError('invalid-product', '产品名称不能为空')
    if ([...this.entries].some(other => other.id === id)) throw new PartnerError('invalid-product', `${owner} 已经登记过`)
    const entry = { id, owner, description, tools: tools.map(tool => checkTool(owner, tool)), skills: skills.map(directory => ({ ...readBundledSkill(directory), app: id })) }
    const taken = new Set([...this.entries].flatMap(other => other.tools.map(tool => tool.name)))
    const takenSkills = new Set([...this.entries].flatMap(other => other.skills.map(skill => skill.name)))
    for (const [names, seen, what] of [[entry.tools.map(tool => tool.name), taken, '工具'], [entry.skills.map(skill => skill.name), takenSkills, '技能']]) {
      const clash = names.find((name, index) => seen.has(name) || names.indexOf(name) !== index)
      if (clash) throw new PartnerError('invalid-product', `${owner} 的${what} ${clash} 与已有的重名`)
    }
    this.entries.add(entry)
    this.changed()
    return () => {
      if (this.entries.delete(entry)) this.changed()
    }
  }

  /**
   * What a partner that switched these Apps off still has.
   * @param {string[]} [disabled] - App ids.
   * @returns {{ id: string, owner: string, tool: ProductTool }[]}
   */
  tools(disabled = []) {
    return this.enabled(disabled).flatMap(entry => entry.tools.map(tool => ({ id: entry.id, owner: entry.owner, tool })))
  }

  /** The same for skills. @returns {(import('./interface.js').PartnerSkill & { app: string })[]} */
  skills(disabled = []) {
    return this.enabled(disabled).flatMap(entry => entry.skills)
  }

  /**
   * The Apps such a partner has, as its models are told of them.
   * @param {string[]} [disabled] - App ids.
   * @returns {{ name: string, description: string, tools: string[] }[]}
   */
  offered(disabled = []) {
    return this.enabled(disabled).map(({ owner, description, tools }) => ({ name: owner, description, tools: tools.map(tool => tool.name) }))
  }

  enabled(disabled) {
    return [...this.entries].filter(entry => !disabled.includes(entry.id))
  }

  /** Every App, for the partner's capability list. */
  list() {
    return [...this.entries].map(({ id, owner, description }) => ({ id, name: owner, description }))
  }
}
