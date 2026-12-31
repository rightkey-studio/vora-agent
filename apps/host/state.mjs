// Drafts belong to the desktop client. Only the partner registry can confirm an input was accepted.
import { createHash, randomUUID } from 'node:crypto'
import { dropFormerDefaults, migrateNavigation, navigation } from '../../packages/client-api/navigation.mjs'
import { readFileSync, closeSync, lstatSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { DATA_DIRECTORY } from '../../packages/data-home/index.mjs'

/** Stable codes travel across IPC without provider messages or absolute file paths. */
export function failure(code) {
  return Object.assign(new Error(code), { code })
}

function fingerprint(payload) {
  return createHash('sha256').update(JSON.stringify(payload, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value)).digest('hex')
}

/** Store draft revisions and reserve request IDs before the conductor can enqueue inputs. */
export function openState(home, dataHome = join(home, DATA_DIRECTORY)) {
  const file = join(home, 'vora-client-v1.sqlite')
  try { closeSync(openSync(file, 'wx', 0o600)) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.nlink !== 1 || (process.getuid && stat.uid !== process.getuid())) throw failure('access-denied')
  const db = new DatabaseSync(file)
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS external_feedback (
        session TEXT NOT NULL, message TEXT NOT NULL, rating TEXT NOT NULL, note TEXT NOT NULL, version TEXT NOT NULL,
        PRIMARY KEY (session, message)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS navigation (
        id INTEGER PRIMARY KEY CHECK (id=1), prefs TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS drafts (
        chat TEXT PRIMARY KEY, revision INTEGER NOT NULL, text TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sends (
        chat TEXT NOT NULL, client TEXT NOT NULL, digest TEXT NOT NULL,
        PRIMARY KEY (chat, client)
      ) STRICT;
    `)
  } catch (error) {
    db.close()
    throw error
  }
  const getDraft = chatId => {
    const entry = db.prepare('SELECT text, revision FROM drafts WHERE chat=?').get(chatId)
    return { chatId, ...(entry ?? { revision: 0, text: '' }) }
  }
  function saveNavigation(value) {
    if (!navigation(value)) throw failure('invalid-argument')
    db.prepare('INSERT OR REPLACE INTO navigation VALUES (1,?)').run(JSON.stringify(value))
    return value
  }
  return {
    getNavigation() {
      const row = db.prepare('SELECT prefs FROM navigation WHERE id=1').get()
      if (row) {
        const prefs = JSON.parse(row.prefs)
        if (!navigation(prefs)) throw failure('request-failed')
        const kept = dropFormerDefaults(prefs)
        return kept === prefs ? prefs : saveNavigation(kept)
      }
      const path = join(dataHome, 'assistant', 'navigation.json')
      let legacy
      try { legacy = JSON.parse(readFileSync(path, 'utf8')) }
      catch (error) {
        if (error.code !== 'ENOENT') throw failure('request-failed')
        legacy = { version: 3, collapsed: {}, apps: { order: [], placement: {} } }
      }
      return saveNavigation(dropFormerDefaults(migrateNavigation(legacy)))
    },
    saveNavigation,
    getDraft,
    saveDraft({ chatId, revision, text }) {
      if (!Number.isSafeInteger(revision) || revision < 0 || typeof text !== 'string' || text.length > 1_000_000) throw failure('invalid-argument')
      const result = revision === 0
        ? db.prepare('INSERT OR IGNORE INTO drafts VALUES (?,1,?)').run(chatId, text)
        : db.prepare('UPDATE drafts SET text=?, revision=revision+1 WHERE chat=? AND revision=?').run(text, chatId, revision)
      if (!result.changes) throw failure('conflict')
      return getDraft(chatId)
    },
    externalFeedback(session, message, change) {
      const current = db.prepare('SELECT rating,note,version FROM external_feedback WHERE session=? AND message=?').get(session, message)
      if (!change) return current ? { ...current } : null
      const { rating, note = '', version } = change
      if (current?.rating === rating && current.note === note) return { ...current }
      if (rating === null && !current) return null
      if ((current?.version ?? null) !== version) throw failure('conflict')
      if (!rating) {
        db.prepare('DELETE FROM external_feedback WHERE session=? AND message=?').run(session, message)
        return null
      }
      const next = randomUUID()
      db.prepare('INSERT OR REPLACE INTO external_feedback VALUES (?,?,?,?,?)').run(session, message, rating, note, next)
      return { rating, note, version: next }
    },
    forget(chatId) {
      db.prepare('DELETE FROM external_feedback WHERE session=?').run(chatId)
      db.prepare('DELETE FROM drafts WHERE chat=?').run(chatId)
      db.prepare('DELETE FROM sends WHERE chat=?').run(chatId)
    },
    reserve(payload) {
      const { chatId, clientId } = payload
      const hash = fingerprint(payload)
      const added = db.prepare('INSERT OR IGNORE INTO sends VALUES (?,?,?)').run(chatId, clientId, hash)
      if (added.changes) return true
      const previous = db.prepare('SELECT digest FROM sends WHERE chat=? AND client=?').get(chatId, clientId)
      if (previous.digest !== hash) throw failure('conflict')
      return false
    },
    close: () => db.close(),
  }
}
