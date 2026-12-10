import { PartnerError } from '../partners/errors.js'
import { readBundledSkill } from '../partners/skills.js'

// What product plugins (workbench, health, news) give the user's main
// assistant through `assistantMain.provideCapabilities`: tools and the skills
// that teach them, in engine-neutral form. They join Vora's canonical session
// on whichever engine runs it (A-110, KB-250); the conductor wraps each tool
// so it runs only inside that session's running turn and is told the turn's
// inputs, which is what a product's own write rules read.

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
 * @property {string} sessionId - Vora's canonical session.
 * @property {import('./interface.js').EngineTurn} turn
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
   * @param {string} owner - the product's name as the user knows it (工作台).
   * @param {{ tools?: ProductTool[], skills?: string[] }} capabilities - `skills` are bundle directories.
   * @returns {() => void} withdraws them.
   */
  provide(owner, { tools = [], skills = [] }) {
    if (typeof owner !== 'string' || !owner.trim()) throw new PartnerError('invalid-product', '产品名称不能为空')
    const entry = { owner, tools: tools.map(tool => checkTool(owner, tool)), skills: skills.map(readBundledSkill) }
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

  /** @returns {{ owner: string, tool: ProductTool }[]} */
  tools() {
    return [...this.entries].flatMap(entry => entry.tools.map(tool => ({ owner: entry.owner, tool })))
  }

  /** @returns {import('./interface.js').PartnerSkill[]} */
  skills() {
    return [...this.entries].flatMap(entry => entry.skills)
  }

  /** What each product gives, for the partner's capability list. */
  list() {
    return [...this.entries].map(entry => ({
      owner: entry.owner,
      tools: entry.tools.map(tool => ({ name: tool.name, description: tool.description })),
      skills: entry.skills.map(skill => ({ name: skill.name, description: skill.description })),
    }))
  }
}
