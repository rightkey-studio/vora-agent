// Drafts belong to the desktop client. Only the partner registry can confirm an input was accepted.
import { createHash } from 'node:crypto'
import { closeSync, lstatSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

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
export function openState(home) {
  const file = join(home, 'vora-client-v1.sqlite')
  try { closeSync(openSync(file, 'wx', 0o600)) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.nlink !== 1 || (process.getuid && stat.uid !== process.getuid())) throw failure('access-denied')
  const db = new DatabaseSync(file)
  try {
    db.exec(`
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
  return {
    getDraft,
    saveDraft({ chatId, revision, text }) {
      if (!Number.isSafeInteger(revision) || revision < 0 || typeof text !== 'string' || text.length > 1_000_000) throw failure('invalid-argument')
      const result = revision === 0
        ? db.prepare('INSERT OR IGNORE INTO drafts VALUES (?,1,?)').run(chatId, text)
        : db.prepare('UPDATE drafts SET text=?, revision=revision+1 WHERE chat=? AND revision=?').run(text, chatId, revision)
      if (!result.changes) throw failure('conflict')
      return getDraft(chatId)
    },
    forget(chatId) {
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
