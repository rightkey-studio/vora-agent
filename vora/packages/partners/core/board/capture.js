// What an App sends to the board (content operations: a work the user picked).
// It waits there for the user, given to nobody. Its text is somebody else's and
// is handed on as material, never as the user's words (board.js, taskText).
import { PartnerError } from '../partners/errors.js'

const TEXT_MAX = 20_000
const LINKS_MAX = 20

export class BoardCapture {
  /** @param {import('./board.js').TaskBoard} board */
  constructor(board) {
    this.board = board
    this.version = 3
  }

  /**
   * @param {{ title?: string, text?: string, links?: string[], projectId?: string | null, key?: string }} thing - `key`: the same thing sent in again is the same task.
   * @returns {{ id: string, title: string, created: boolean }}
   */
  submit({ title = '', text = '', links = [], projectId = null, key = null }) {
    const web = links.filter(link => URL.canParse(link) && ['http:', 'https:'].includes(new URL(link).protocol))
    if (web.length !== links.length || links.length > LINKS_MAX) throw new PartnerError('invalid-input', '投递的链接无效')
    if (![title, text].some(words => words.trim()) && !links.length) throw new PartnerError('invalid-input', '没有可以投递的内容')
    const known = key && this.board.store.ofSource(key)
    if (known) return { id: known.id, title: known.title, created: false }
    if (projectId) this.board.projectOf(projectId)
    const task = this.board.store.add({
      title: title.trim() || text.trim().split('\n')[0] || links[0], projectId, source: { text: [...text.trim()].slice(0, TEXT_MAX).join(''), links, ...(key ? { key } : {}) },
    })
    this.board.look()
    return { id: task.id, title: task.title, created: true }
  }
}
