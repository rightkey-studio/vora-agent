import { readOwnedText, writeTextAtomic } from '../partners/files.js'

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * Which engine runs the models of each API key, by the key's provider: one engine at a time, the built-in one unless
 * the user chose another in Settings → Model engines. One small file beside the partner database, without any key. A file that
 * cannot be understood leaves every key to the built-in engine.
 */
export class KeyEngines {
  constructor(path, builtin = 'dsh') {
    this.path = path
    this.builtin = builtin
  }

  read() {
    let value = null
    try { value = JSON.parse(readOwnedText(this.path) ?? 'null') } catch { value = null }
    return new Map(isRecord(value) ? Object.entries(value).filter(([, engine]) => typeof engine === 'string' && engine) : [])
  }

  of(provider) { return this.read().get(provider) ?? this.builtin }

  /** Whether any key was given to an engine. */
  has(engine) { return [...this.read().values()].includes(engine) }

  assign(provider, engine) {
    const chosen = this.read()
    if (engine === this.builtin) chosen.delete(provider)
    else chosen.set(provider, engine)
    writeTextAtomic(this.path, `${JSON.stringify(Object.fromEntries(chosen), null, 2)}\n`)
  }
}
