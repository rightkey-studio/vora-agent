// What the user allows for good within one conversation: "always allow" on an approval (wants.js says what that covers).
// Kept beside the conversation's other files, so it goes with them.

import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

const FILE = 'allowed.json'

/** The place a path leads to once links are followed. What is not there yet is where its nearest folder is. */
function placeOf(path) {
  try { return realpathSync.native(path) } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error
    return dirname(path) === path ? path : join(placeOf(dirname(path)), basename(path))
  }
}

/**
 * Where files are, seen from the folders a conversation works in; a relative path starts at the first of them.
 * @returns {{ outside: string[], hidden: string[] }} those in none of the folders (one that cannot be looked up counts as such), and those in one whose
 *   name or folder begins with a dot, as settings and keys do.
 */
export function placesOf(paths, folders) {
  const outside = [], hidden = []
  for (const path of paths) {
    let inner
    try {
      const place = placeOf(resolve(folders[0], path))
      inner = folders.map(folder => relative(placeOf(folder), place)).find(way => way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way))
    } catch { inner = undefined /* A folder nobody may read. */ }
    if (inner === undefined) outside.push(path)
    else if (inner.split(sep).some(part => part.startsWith('.'))) hidden.push(path)
  }
  return { outside, hidden }
}

/** A key as it is kept and told to the clients: a command may hold a password, and none of them needs to read it. */
export const markOf = key => createHash('sha256').update(key).digest('base64url').slice(0, 22)

export class Allowances {
  /** @param {string} root - the conversation's folder. */
  constructor(root) {
    this.path = join(root, FILE)
    this.keys = new Set()
    let stored
    try { stored = readFileSync(this.path, 'utf8') } catch (error) { if (error.code !== 'ENOENT') throw error }
    // What cannot be read allows nothing.
    try { for (const key of stored ? JSON.parse(stored) : []) this.keys.add(String(key)) } catch { this.keys.clear() }
  }

  list() { return [...this.keys] }
  covers(scope) { return Boolean(scope?.keys.length && scope.keys.every(key => this.keys.has(key))) }
  add(keys) { this.keep(new Set([...this.keys, ...keys])) }
  remove(keys) { this.keep(new Set(this.list().filter(key => !keys.includes(key)))) }

  // On disk first: what could not be written is not in force either.
  keep(keys) {
    if (keys.size) {
      mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 })
      writeFileSync(this.path, JSON.stringify([...keys]), { mode: 0o600 })
    } else rmSync(this.path, { force: true })
    this.keys = keys
  }
}
