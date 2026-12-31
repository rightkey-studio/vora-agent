import { PartnerError } from './errors.js'
import { readOwnedText, writeTextAtomic } from './files.js'

export const USER_PROFILE_FILE = 'user.json'
export const USER_PROFILE_LIMITS = Object.freeze({ name: 40, about: 4000 })

const FIELDS = Object.keys(USER_PROFILE_LIMITS)

/**
 * What the user says of themself in the settings: one file for every partner and every task. A partner's own memory
 * holds what it learned of the user, and what Vora learned for everyone is in learned-profile.js; nothing writes here but the user, and `name` a partner the user told how to call them (user-name.js). A file that cannot be understood counts as empty.
 */
export class UserProfile {
  /** @param {string} path @param {import('./learned-profile.js').LearnedProfile} learned - goes to the models with it. */
  constructor(path, learned) {
    this.path = path
    this.learned = learned
    /** The name of the signed-in account, which stands in until the user gives one; the host provides it. */
    this.accountName = () => ''
  }

  /** @returns {{ name: string, about: string, accountName: string }} */
  read() {
    let value = null
    try { value = JSON.parse(readOwnedText(this.path) ?? 'null') } catch { value = null }
    const stored = Object.fromEntries(FIELDS.map(key => [key, typeof value?.[key] === 'string' ? value[key] : '']))
    return { ...stored, accountName: this.accountName() }
  }

  /** @param {{ name?: string, about?: string }} changes */
  update(changes) {
    const { accountName: _account, ...stored } = this.read()
    for (const key of FIELDS) {
      if (changes[key] === undefined) continue
      if (typeof changes[key] !== 'string') throw new PartnerError('invalid-text', '内容必须是文字')
      const text = key === 'name' ? changes[key].replace(/\s+/gu, ' ').trim() : changes[key].trim()
      if (text.length > USER_PROFILE_LIMITS[key]) throw new PartnerError('text-too-large', `内容不能超过 ${USER_PROFILE_LIMITS[key]} 个字`)
      stored[key] = text
    }
    writeTextAtomic(this.path, `${JSON.stringify(stored, null, 2)}\n`)
    return this.read()
  }

  /** The profile as a model reads it, with what was learned after what the user says; empty when there is nothing to say. */
  text() {
    const { name, about, accountName } = this.read()
    const called = name || accountName
    return [called && `称呼用户为「${called}」。`, about, this.learned.text()].filter(Boolean).join('\n')
  }
}
