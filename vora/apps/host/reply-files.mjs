/** Files the answers of a conversation name, and those read for them: where each one is, and a copy of the pictures and videos that may not stay there. */
import { createHash, randomUUID } from 'node:crypto'
import { constants, statSync } from 'node:fs'
import { copyFile, mkdir, realpath, rename, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { replyMedia } from '../../packages/runtime-adapter/media-types.mjs'
import { inside, leadsAway } from '../../packages/partners/core/network-path.js'
import { readsOf } from '../../packages/partners/core/engine/wants.js'
import { movedPath } from '../../packages/data-home/index.mjs'
import { slashed } from '../../packages/client-api/reply-files.mjs'
import { failure } from './state.mjs'

// A copy on the same APFS volume shares its blocks with the original; elsewhere it takes the space again.
const KEPT_MAX_BYTES = 200 * 1024 * 1024
const MARKDOWN_LINK = /\]\(\s*(?:<([^<>\n]+)>|((?:[^\s()\\]|\\.|\((?:[^\s()\\]|\\.)*\))+))/gu
const MARKDOWN_DEFINITION = /^ {0,3}\[[^\]\n]+\]:[ \t]*(?:<([^<>\n]+)>|(\S+))/gmu

const decoded = text => text.replace(/(?:%[0-9a-f]{2})+/giu, part => { try { return decodeURIComponent(part) } catch { return part } })
const unescaped = text => text.replace(/\\([!-/:-@[-`{-~])/gu, '$1').replaceAll('&amp;', '&')

// Whether `target` stands in the text as a whole address, not as a piece of a longer one.
function stands(text, target) {
  for (let at = text.indexOf(target); at !== -1; at = text.indexOf(target, at + 1)) {
    const after = at + target.length
    if ((at === 0 || /[\s(<"'`:]/u.test(text[at - 1])) && (after === text.length || /[\s)>"'`]/u.test(text[after]))) return true
  }
  return false
}

function presentedBy({ content }) {
  let args = content.arguments
  if (typeof args === 'string') { try { args = JSON.parse(args) } catch { return [] } }
  return content.name === 'present' && Array.isArray(args?.files) ? args.files.map(file => file?.path).filter(path => typeof path === 'string') : []
}

// Every address of an answer that may be a file.
function addressesIn(row) {
  if (row.role === 'tool_use') return presentedBy(row)
  if (row.role !== 'assistant' || typeof row.content.text !== 'string') return []
  const text = slashed(row.content.text)
  return [...text.matchAll(MARKDOWN_LINK), ...text.matchAll(MARKDOWN_DEFINITION)].map(([, bracketed, plain]) => unescaped(bracketed ?? plain))
}

/** @returns {boolean} Whether this row of the conversation is an answer that names the address, or a call that handed the file over or read it. */
export function names(row, href) {
  if (row?.role === 'tool_use') return [...presentedBy(row), ...readsOf(row.content)].includes(href)
  if (row?.role !== 'assistant' || typeof row.content.text !== 'string') return false
  const target = decoded(href)
  const text = slashed(row.content.text)
  return [text, unescaped(text)].some(text => stands(decoded(text), target))
}

/**
 * The places an address may mean, the most literal first: a name can contain what otherwise is a line number.
 * @param {string} href Address as an answer writes it: a `file:` URL, a full path or one relative to where the work is.
 * @returns {{ path: string, line?: number }[]}
 */
export function readings(href) {
  let text = href, hash = ''
  if (/^file:/iu.test(href)) {
    if (!URL.canParse(href)) return []
    const url = new URL(href)
    hash = decoded(url.hash)
    if (url.hostname && url.hostname !== 'localhost') return []
    // An encoded separator.
    try { text = fileURLToPath(new URL(url.pathname, url)) } catch { return [] }
  } else text = decoded(href)
  const all = [{ path: text + hash }]
  const line = /^(.+?)(?:#L(\d+)(?:C\d+)?(?:-L?\d+(?:C\d+)?)?|:(\d+)(?::\d+)?(?:-\d+)?)$/iu.exec(text + hash)
  if (line) all.push({ path: line[1], line: Number(line[2] ?? line[3]) })
  const heading = /^([^#]+)#[^/\\]*$/u.exec(text + hash)
  if (heading) all.push({ path: heading[1] })
  return all.map(item => ({ ...item, path: /^~[\\/]/u.test(item.path) ? join(homedir(), item.path.slice(2)) : item.path }))
}

const present = path => { try { return Boolean(statSync(path, { throwIfNoEntry: false })) } catch { return false /* ENOTDIR, ELOOP or no permission: nothing to show either. */ } }

/**
 * @param {object} services
 * @param {(chatId: string) => { workingDir: string, folders: string[], attachments: () => object }} services.chat
 * @param {(chatId: string, messageId: string) => object | null} services.message
 * @param {() => { id: string, path: string }[]} services.workspaces
 * @param {{ message: (id: string) => object | null, attachments: (groupId: string) => object, folders: (groupId: string) => string[] }} services.groups
 * @param {(error: Error) => void} services.report
 * @param {(path: string) => string | null} [services.moved] Where a path from before the data directory moved is now.
 * @returns {{ locate: Function, keep: Function }}
 */
export function createReplyFiles({ chat, message, workspaces, groups, report, moved = movedPath }) {
  const copying = new Map()

  // Every place a reading may stand for.
  function places(place, reading) {
    const roots = [...new Set([place.workingDir, ...place.folders])]
    if (leadsAway(reading.path, roots)) return []
    if (isAbsolute(reading.path)) {
      const path = resolve(reading.path)
      return [path, moved(path)].filter(Boolean)
    }
    return [
      ...roots.map(root => resolve(root, reading.path)),
      // Named from the folder that holds the project: `project/src/a.js`.
      ...place.folders.filter(root => /^[^\\/]+/u.exec(reading.path)?.[0] === basename(root)).map(root => resolve(dirname(root), reading.path)),
    ]
  }

  function find(place, href) {
    for (const reading of readings(href)) {
      const path = places(place, reading).find(present)
      if (path) return { path, line: reading.line ?? null }
    }
    return null
  }

  // One copy for each message and place, so a file written over later does not change what an earlier answer showed.
  const copies = place => join(place.attachments().home, 'kept')
  const copyOf = (place, messageId, path) =>
    join(copies(place), createHash('sha256').update(messageId + '\0' + path).digest('hex') + extname(path).toLowerCase())

  async function copy(place, path, target) {
    const real = await realpath(path)
    const roots = await Promise.all([place.workingDir, ...place.folders].map(root => realpath(root).catch(() => root)))
    if (roots.some(root => inside(root, real))) return
    const info = await stat(real)
    if (!info.isFile() || info.size > KEPT_MAX_BYTES) return
    const temp = target + '.tmp-' + randomUUID()
    await mkdir(dirname(target), { recursive: true, mode: 0o700 })
    try {
      await copyFile(real, temp, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE)
      await rename(temp, target)
    } catch (error) {
      await rm(temp, { force: true })
      throw error
    }
  }

  // Resolves once the copy is there, or once it is clear that there is none to make. The original still shows without one.
  function preserve(place, messageId, path) {
    if (!replyMedia.has(extname(path).toLowerCase())) return null
    const target = copyOf(place, messageId, path)
    if (present(target)) return null
    if (!copying.has(target)) copying.set(target, copy(place, path, target).catch(report).finally(() => copying.delete(target)))
    return copying.get(target)
  }

  // Only what this very message brings, whatever else the group or the computer has.
  function attached({ groupId, messageId, attachment: { id, mediaType, path } }) {
    const row = groups.message(messageId)
    if (!row) throw failure('not-found')
    if (row.groupId !== groupId) throw failure('access-denied')
    const { images = [], files = [] } = row.content
    const found = mediaType ? images.find(image => image.id === id && image.mediaType === mediaType) : files.find(file => path === undefined ? file.id === id : file.path === path)
    if (!found) throw failure('access-denied')
    const named = found.name ? { name: found.name } : {}
    if (path !== undefined) {
      const roots = groups.folders(groupId)
      return { path: leadsAway(path, roots) ? null : path, ...named, folders: workspaces().filter(item => roots.includes(item.path)).map(({ id, path }) => ({ id, path })) }
    }
    const kept = groups.attachments(groupId)
    return { path: mediaType ? kept.path(id, mediaType) : kept.filePath(id), ...named, stored: true, folders: [] }
  }

  return {
    /** Drops the copies made for a chat whose messages are gone. */
    async forget(chatId) {
      const folder = copies(chat(chatId))
      await Promise.all([...copying].filter(([target]) => inside(folder, target)).map(([, copied]) => copied))
      await rm(folder, { recursive: true, force: true }).catch(report)
    },
    /** Copies what a new answer shows from outside its project, before a cleanup of temporary folders takes it. */
    keep(chatId, row) {
      const place = chat(chatId)
      for (const href of addressesIn(row)) {
        if (/^(?!file:)[a-z][a-z\d+.-]+:/iu.test(href)) continue
        const found = find(place, href)
        if (found) void preserve(place, row.id, found.path)
      }
    },
    /**
     * @param {object} payload Checked by `client-api/reply-files.mjs`.
     * @returns {Promise<{ path: string | null, kept?: string, name?: string, stored?: boolean, line?: number | null, folders?: { id: string, path: string }[] }>}
     *   `path` is null when nothing is there any more; `kept` is this conversation's own copy. What a group keeps (`stored`) lies there without its `name`.
     */
    async locate(payload) {
      if (payload.groupId) return attached(payload)
      const { chatId, messageId, href, image, planId } = payload
      const place = chat(chatId)
      if (planId) {
        const plan = message(chatId, planId)
        if (plan?.role !== 'plan') throw failure('access-denied')
        return { path: plan.content.path ?? null, folders: [] }
      }
      if (image) return { path: place.attachments().path(image.id, image.mediaType), folders: [] }
      const row = message(chatId, messageId)
      if (!names(row, href)) throw failure('access-denied')
      const folders = workspaces().filter(item => place.folders.includes(item.path)).map(({ id, path }) => ({ id, path }))
      const found = find(place, href)
      if (found) await preserve(place, messageId, found.path)
      const known = found ? [found.path] : readings(href).flatMap(reading => places(place, reading))
      const original = known.find(path => replyMedia.has(extname(path).toLowerCase()) && present(copyOf(place, messageId, path)))
      if (original) return { path: original, kept: copyOf(place, messageId, original), line: null, folders }
      return { path: found?.path ?? null, line: found?.line ?? null, folders }
    },
  }
}
