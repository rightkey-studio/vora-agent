// What a sub-agent says and does, as the rows under the `subagent` call that
// sent it off (interface.js, `content.agent`). Its words are no reply of the
// partner's: they are kept as thoughts, and the last of them is the call's
// result. What it is still writing is not shown.

const NAME_MAX = 60
// Short enough to stand in a line about something else.
const LABEL_MAX = 20

const clip = (text, max) => text.length > max ? `${text.slice(0, max)}…` : text

/** What a sub-agent stopped before its end came back with. */
export const STOPPED = '已停止。'
/** What a call says it is about when the sub-agent has no name: the first line of its prompt. */
export const nameFrom = prompt => clip(prompt?.trim().split('\n')[0].trim() ?? '', NAME_MAX)
/** The first line of what a sub-agent asks the user. */
export const askedBy = label => `来自子 Agent${label ? `「${label}」` : ''}`

export class SubAgentRows {
  /**
   * @param {object} options
   * @param {string} options.id - the `toolUseId` of its call.
   * @param {string} [options.name]
   * @param {string} [options.prompt]
   * @param {(event: import('./interface.js').EngineEvent) => void} options.emit
   * @param {(emit: (event: import('./interface.js').EngineEvent) => void) => any} options.translate - makes the engine's translator of its work.
   */
  constructor({ id, name = '', prompt = '', emit, translate }) {
    this.id = id
    this.name = name || nameFrom(prompt)
    this.label = name || clip(this.name, LABEL_MAX)
    this.emit = emit
    // What it said last: a step on the way, or the result once it ends.
    this.words = null
    this.translator = translate(event => this.row(event))
  }

  row(event) {
    if (event.type !== 'message') return
    this.flushWords()
    if (event.role === 'assistant') this.words = event
    else this.emit({ ...event, content: { ...event.content, agent: this.id } })
  }

  flushWords() {
    const { words } = this
    this.words = null
    if (words) this.emit({ ...words, role: 'thinking', content: { text: words.content.text, agent: this.id } })
  }

  /** Writes what it said so far, before something that comes after it. */
  flushReply() {
    this.translator.flushReply()
    this.flushWords()
  }

  /** Its work is over. @returns {string} Its last words, which the caller writes as the result. */
  finish() {
    this.translator.finish()
    const text = this.words?.content.text ?? ''
    this.words = null
    return text
  }

  /** Its work was cut off: what it said last is a step like the others. */
  cutOff() {
    this.translator.finish({ interrupted: true })
    this.flushWords()
  }
}
