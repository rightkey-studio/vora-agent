import { randomUUID } from 'node:crypto'
import { PartnerError } from './errors.js'
import { readOwnedText, writeTextAtomic } from './files.js'

export const LEARNED_PROFILE_FILE = 'learned.json'
export const LEARNED_LIMITS = Object.freeze({ items: 20, text: 120, dismissed: 60 })

const oneLine = text => text.replace(/\s+/gu, ' ').trim()

/**
 * What Vora understood of the user from their conversations (core/engine/profile-study.js), beside what they say of
 * themself (user-profile.js). The user reads it, corrects it, deletes from it and switches it off: a line they corrected
 * is theirs and stays as it is, and one they deleted is not written again. A file that cannot be understood counts as empty.
 */
export class LearnedProfile {
  constructor(path) { this.path = path }

  /** @returns {{ enabled: boolean, at: number, items: { id: string, text: string, own?: boolean }[], dismissed: string[] }} `at` is when the conversations were last studied. */
  read() {
    let value = null
    try { value = JSON.parse(readOwnedText(this.path) ?? 'null') } catch { value = null }
    const list = rows => (Array.isArray(rows) ? rows : [])
    return {
      enabled: value?.enabled !== false,
      at: Number.isFinite(value?.at) ? value.at : 0,
      items: list(value?.items).filter(item => typeof item?.id === 'string' && typeof item.text === 'string'),
      dismissed: list(value?.dismissed).filter(text => typeof text === 'string'),
    }
  }

  write(state) { writeTextAtomic(this.path, `${JSON.stringify(state, null, 2)}\n`) }

  /** What the settings show. */
  view() {
    const { enabled, items } = this.read()
    return { enabled, items: items.map(({ id, text }) => ({ id, text })) }
  }

  setEnabled(enabled) { this.write({ ...this.read(), enabled }) }

  correct(id, value) {
    const state = this.read()
    const item = state.items.find(row => row.id === id)
    if (!item) throw new PartnerError('not-found', '这一条已经不在了')
    const text = typeof value === 'string' ? oneLine(value) : ''
    if (!text) throw new PartnerError('invalid-text', '内容不能为空')
    if (text.length > LEARNED_LIMITS.text) throw new PartnerError('text-too-large', `内容不能超过 ${LEARNED_LIMITS.text} 个字`)
    if (text === item.text) return
    Object.assign(item, { text, own: true })
    this.write(state)
  }

  remove(id) {
    const state = this.read()
    const item = state.items.find(row => row.id === id)
    if (!item) return
    this.write({ ...state, items: state.items.filter(row => row !== item), dismissed: [...state.dismissed, item.text].slice(-LEARNED_LIMITS.dismissed) })
  }

  /**
   * Takes over what a study found, onto the list as it is now: the user may have changed it meanwhile.
   * @param {{ action: 'add' | 'update' | 'remove', id?: string, text?: string }[]} changes
   * @param {number} at - up to when the conversations were read.
   */
  apply(changes, at) {
    const state = this.read()
    if (!state.enabled) return
    for (const { action, id, text: value } of changes) {
      const item = state.items.find(row => row.id === id && !row.own)
      if (action === 'remove') {
        if (item) state.items = state.items.filter(row => row !== item)
        continue
      }
      const text = oneLine(value)
      if (!text || text.length > LEARNED_LIMITS.text || state.dismissed.includes(text) || state.items.some(row => row.text === text)) continue
      if (action === 'update' && item) item.text = text
      else if (action === 'add' && state.items.length < LEARNED_LIMITS.items) state.items.push({ id: randomUUID(), text })
    }
    this.write({ ...state, at })
  }

  /** The list as a model reads it; empty when there is none or it is switched off. */
  text() {
    const { enabled, items } = this.read()
    return enabled && items.length ? `以下是 Vora 从对话里了解到的，和上面或用户当下说的不一致时，以那边为准：\n${items.map(item => `- ${item.text}`).join('\n')}` : ''
  }
}
