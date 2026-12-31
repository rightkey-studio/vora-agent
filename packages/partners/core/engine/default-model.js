import { readOwnedText, writeTextAtomic } from '../partners/files.js'

const isModel = value => value !== null && typeof value === 'object' && ['engine', 'provider', 'model'].every(key => typeof value[key] === 'string' && value[key])

// The model the user chose for new tasks, kept as one small file beside the partner database. Without a choice, new
// tasks take the first model an engine can run now (PartnerSettings.defaultModel): the model a host ships as its
// default says nothing about the user, who may not be signed in to its provider (KB-326). A file that cannot be
// understood counts as no choice.
export class DefaultModelChoice {
  constructor(path) {
    this.path = path
  }

  read() {
    let value = null
    try { value = JSON.parse(readOwnedText(this.path) ?? 'null') } catch { value = null }
    return isModel(value) ? { engine: value.engine, provider: value.provider, model: value.model } : null
  }

  write({ engine, provider, model }) {
    writeTextAtomic(this.path, `${JSON.stringify({ engine, provider, model }, null, 2)}\n`)
  }
}
