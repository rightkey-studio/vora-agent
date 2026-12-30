/**
 * Whether the guide to what a version changed still has to come, and whether it is on screen (docs/whats-new). It comes once after an
 * update to the version it is about, or to a later one while no other has taken its place; never on a first install.
 */
import release from '../../../release.json' with { type: 'json' }
import { compareVersions } from '../preferences/changes.js'
import { VERSION } from './steps.mjs'

/** The version whose changes the user last heard of, by whichever way. Absent, the app never ran in this data folder. */
export const SEEN_KEY = 'vora-agent.whats-new.seen'
/** The version that ran when the guide was last over, or had no need to come. */
const KEY = 'vora.whats-new.guide'

/**
 * @param {{ getItem(key: string): string | null, setItem(key: string, value: string): void }} storage
 * @param {{ version: string, running: string }} which The version the guide is about, and the one that runs.
 */
export function createGuide(storage, { version, running }) {
  const listeners = new Set(), compare = compareVersions
  let shown = false, asked = 0, ended = false, due = false, view
  try {
    if (storage.getItem(SEEN_KEY) === null) storage.setItem(KEY, running)
    due = compare(storage.getItem(KEY) ?? '0.0.0', version) < 0 && compare(version, running) <= 0
  } catch (error) { console.error('[whats-new] storage:', error) }
  const tell = () => { view = { due, shown, asked, ended }; for (const listener of listeners) listener() }
  tell()
  const over = () => {
    due = shown = false
    try { storage.setItem(KEY, running) } catch (error) { console.error('[whats-new] storage:', error) }
    tell()
  }
  return {
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
    /** `due` says that it comes by itself, `asked` counts how often the user asked for it, `ended` that the user has seen or skipped it since the app started. */
    getSnapshot: () => view,
    begin() { shown = true; tell() },
    end() { ended = true; over() },
    /** Whoever goes through the first-run pages is spared it. */
    spare() { if (due) over() },
    replay() { asked++; tell() },
  }
}

export const guide = createGuide(globalThis.localStorage ?? { getItem: () => null, setItem() {} }, { version: VERSION, running: release.version })
