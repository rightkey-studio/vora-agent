import { readOwnedText, writeTextAtomic } from '../partners/files.js'

export const RECENT_MAX = 5
const FAVORITES_MAX = 50

const sameModel = (a, b) => a.engine === b.engine && a.provider === b.provider && a.model === b.model
const modelOf = ({ engine, provider, model }) => ({ engine, provider, model })
const isModel = value => value !== null && typeof value === 'object' && ['engine', 'provider', 'model'].every(key => typeof value[key] === 'string' && value[key])

// The models the user starred and the ones chosen last, shared by every
// partner: they describe the user's habits, not a partner. Kept as one small
// file beside the partner database; a model a source stops listing stays here
// and the picker leaves it out. A file that cannot be understood counts as empty.
export class ModelPicks {
  constructor(path) {
    this.path = path
  }

  read() {
    let parsed = null
    try { parsed = JSON.parse(readOwnedText(this.path) ?? 'null') } catch { parsed = null }
    const list = (value, max) => (Array.isArray(value) ? value.filter(isModel).map(modelOf).slice(0, max) : [])
    return { favorites: list(parsed?.favorites, FAVORITES_MAX), recent: list(parsed?.recent, RECENT_MAX) }
  }

  write(picks) {
    writeTextAtomic(this.path, `${JSON.stringify(picks, null, 2)}\n`)
    return picks
  }

  // A newly starred model comes first.
  setFavorite(model, favorite) {
    const picks = this.read()
    const others = picks.favorites.filter(row => !sameModel(row, model))
    return this.write({ ...picks, favorites: favorite ? [modelOf(model), ...others].slice(0, FAVORITES_MAX) : others })
  }

  noteChosen(model) {
    const picks = this.read()
    return this.write({ ...picks, recent: [modelOf(model), ...picks.recent.filter(row => !sameModel(row, model))].slice(0, RECENT_MAX) })
  }
}
