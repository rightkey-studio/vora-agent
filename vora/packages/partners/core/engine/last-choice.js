import { readOwnedText, writeTextAtomic } from '../partners/files.js'
import { PERMISSION_MODES } from './permissions.js'

const isText = value => typeof value === 'string' && value !== ''

/**
 * What the user last chose in a conversation: the model with its engine and effort, and the permission mode. New
 * conversations start with it. One small file beside the partner database; a partner keeps its own model and is not
 * part of it. A file that cannot be understood counts as no choice.
 */
export class LastChoice {
  constructor(path) {
    this.path = path
  }

  /** @returns {{ model: { engine: string, provider: string, model: string, reasoningEffort?: string } | null, permission: string | null }} */
  read() {
    let value = null
    try { value = JSON.parse(readOwnedText(this.path) ?? 'null') } catch { value = null }
    const { engine, provider, model, reasoningEffort } = value?.model ?? {}
    return {
      model: [engine, provider, model].every(isText) ? { engine, provider, model, ...(isText(reasoningEffort) ? { reasoningEffort } : {}) } : null,
      permission: Object.hasOwn(PERMISSION_MODES, value?.permission) ? value.permission : null,
    }
  }

  noteModel({ engine, provider, model, reasoningEffort }) {
    this.write({ ...this.read(), model: { engine, provider, model, ...(reasoningEffort ? { reasoningEffort } : {}) } })
  }

  notePermission(permission) {
    this.write({ ...this.read(), permission })
  }

  write(choice) {
    writeTextAtomic(this.path, `${JSON.stringify(choice, null, 2)}\n`)
  }
}
