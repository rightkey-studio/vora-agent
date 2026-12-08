import { readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import yaml from 'js-yaml'
import { PartnerError } from './errors.js'
import { assertRealDirectory, assertTextSize, readOwnedText, writeTextAtomic } from './files.js'

// Modified from Cindy's Bot Memory (Apache-2.0, Copyright 2026 XD Inc.; see
// NOTICE): its rules are ported and the code is written for this project.
// The rules:
// one `<type>_<slug>.md` file per entry, the host alone derives MEMORY.md, and
// USER.md is a separate file outside the entries. The four curated types are
// the ones a partner writes and the index lists; `digest` entries are stored,
// listed and searched but left out of MEMORY.md, so they never enter the
// prompt by themselves (Cindy's digest type).
export const CURATED_MEMORY_TYPES = Object.freeze(['user', 'feedback', 'project', 'reference'])
export const MEMORY_TYPES = Object.freeze([...CURATED_MEMORY_TYPES, 'digest'])
export const MEMORY_LIMITS = Object.freeze({ slug: 64, title: 100, description: 200, bodyBytes: 8192 })
export const INDEX_FILE = 'MEMORY.md'
export const USER_FILE = 'USER.md'

const ENTRY_FILE = new RegExp(`^(${MEMORY_TYPES.join('|')})_([a-z0-9_-]{1,${MEMORY_LIMITS.slug}})\\.md$`)
const SLUG = new RegExp(`^[a-z0-9_-]{1,${MEMORY_LIMITS.slug}}$`)
const FRONTMATTER = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/
const WRITE_MODES = new Set(['create', 'update', 'append'])

// Callers pass a bare entry filename. Anything carrying a separator, a parent
// step or an absolute path names a file outside this partner and is refused.
export function parseEntryFilename(filename) {
  if (typeof filename !== 'string' || /[\\/\0]/.test(filename) || filename.includes('..')) {
    throw new PartnerError('unsafe-path', '记忆只能按本伙伴记忆目录里的文件名读写')
  }
  const match = ENTRY_FILE.exec(filename)
  if (!match) throw new PartnerError('invalid-filename', `记忆文件名须为 <类型>_<标识>.md：${filename}`)
  return { type: match[1], slug: match[2] }
}

function entryFilename(type, slug) {
  if (!MEMORY_TYPES.includes(type)) throw new PartnerError('invalid-type', `记忆类型只能是 ${MEMORY_TYPES.join('、')}`)
  if (typeof slug !== 'string' || !SLUG.test(slug)) throw new PartnerError('invalid-slug', '记忆标识只能用小写字母、数字、- 和 _，最长 64 个字符')
  if (slug === type || slug.startsWith(`${type}_`)) throw new PartnerError('invalid-slug', `记忆标识不要带类型前缀「${type}_」`)
  return `${type}_${slug}.md`
}

function plainText(body) {
  return body.replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '').replace(/^#+\s+/gm, '').replace(/\s+/g, ' ').trim()
}

// The index hook is the body's first sentence, computed without a model.
export function descriptionFromBody(body) {
  const text = plainText(body)
  const sentence = /^.+?[。！？!?；;](?=\s|$|[^。！？!?；;])/u.exec(text)?.[0] ?? text
  return [...sentence].slice(0, MEMORY_LIMITS.description).join('').trim()
}

function validateFields({ title, description, body }) {
  if (typeof title !== 'string' || !title.trim()) throw new PartnerError('invalid-title', '记忆标题不能为空')
  if ([...title.trim()].length > MEMORY_LIMITS.title) throw new PartnerError('invalid-title', `记忆标题不能超过 ${MEMORY_LIMITS.title} 个字`)
  if (/[\r\n]/.test(title)) throw new PartnerError('invalid-title', '记忆标题必须是一行')
  if (typeof body !== 'string' || !body.trim()) throw new PartnerError('invalid-body', '记忆正文不能为空')
  if (Buffer.byteLength(body, 'utf8') > MEMORY_LIMITS.bodyBytes) throw new PartnerError('body-too-large', `记忆正文不能超过 ${MEMORY_LIMITS.bodyBytes} 字节`)
  if (description !== undefined) {
    if (typeof description !== 'string' || /[\r\n]/.test(description)) throw new PartnerError('invalid-description', '记忆摘要必须是一行文字')
    if ([...description.trim()].length > MEMORY_LIMITS.description) throw new PartnerError('invalid-description', `记忆摘要不能超过 ${MEMORY_LIMITS.description} 个字`)
  }
}

// MEMORY.md for a set of entries: the curated ones, grouped by type.
function indexText(entries) {
  const lines = []
  for (const type of CURATED_MEMORY_TYPES) {
    const group = entries.filter(entry => entry.type === type)
    if (!group.length) continue
    lines.push(`## ${type}`, ...group.map(entry => `- [${entry.filename}] ${entry.title} — ${entry.description}`), '')
  }
  return lines.length ? `# Memory Index\n\n${lines.join('\n')}` : ''
}

const byTypeAndSlug = (a, b) => MEMORY_TYPES.indexOf(a.type) - MEMORY_TYPES.indexOf(b.type) || a.slug.localeCompare(b.slug)

function serialize({ title, description, type, updatedAt, body }) {
  const header = { title, description, type, updatedAt }
  return `---\n${Object.entries(header).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n${body.trim()}\n`
}

function parse(filename, raw) {
  const { type, slug } = parseEntryFilename(filename)
  const match = FRONTMATTER.exec(raw.replace(/\r\n/g, '\n'))
  if (!match) return null
  let header
  try { header = yaml.load(match[1], { schema: yaml.JSON_SCHEMA }) } catch { return null }
  if (!header || typeof header !== 'object' || typeof header.title !== 'string' || !header.title.trim() || header.type !== type) return null
  const body = match[2].trim()
  return {
    filename, type, slug,
    title: header.title.trim(),
    description: typeof header.description === 'string' && header.description.trim() ? header.description.trim() : descriptionFromBody(body),
    updatedAt: typeof header.updatedAt === 'string' ? header.updatedAt : new Date(0).toISOString(),
    body,
  }
}

// `home` is the owning partner directory. Both it and `memories/` must be real
// directories, so swapping either for a link to another partner is refused.
export class PartnerMemory {
  constructor(home, { now = () => Date.now() } = {}) {
    this.home = home
    this.directory = join(home, 'memories')
    this.now = now
  }

  assertOwned() {
    assertRealDirectory(this.home)
    assertRealDirectory(this.directory)
  }

  path(name) {
    this.assertOwned()
    return join(this.directory, name)
  }

  list() {
    this.assertOwned()
    const entries = []
    for (const name of readdirSync(this.directory).sort()) {
      if (!ENTRY_FILE.test(name)) continue
      try {
        const entry = this.readEntry(name)
        if (entry) entries.push(entry)
      } catch (error) {
        // One damaged or linked file must not hide the rest of the list.
        if (!(error instanceof PartnerError)) throw error
      }
    }
    return entries.sort(byTypeAndSlug)
  }

  readEntry(filename) {
    parseEntryFilename(filename)
    const raw = readOwnedText(this.path(filename))
    return raw === null ? null : parse(filename, raw)
  }

  read(filename) {
    const entry = this.readEntry(filename)
    if (!entry) throw new PartnerError('not-found', `没有这条记忆：${filename}`)
    return entry
  }

  write({ type, name, title, description, body, mode = 'create' }) {
    if (!WRITE_MODES.has(mode)) throw new PartnerError('invalid-mode', '记忆写入方式只能是 create、update 或 append')
    const filename = entryFilename(type, name)
    const existing = this.readEntry(filename)
    if (mode === 'create' && existing) throw new PartnerError('already-exists', `记忆 ${filename} 已存在，请改用 update 或 append`)
    if (mode !== 'create' && !existing) throw new PartnerError('not-found', `没有这条记忆：${filename}`)
    if (mode === 'append' && (typeof body !== 'string' || !body.trim())) throw new PartnerError('invalid-body', '追加的记忆正文不能为空')
    const nextBody = mode === 'append' ? `${existing.body}\n\n${body}` : body
    return this.store(filename, existing, { title: title ?? existing?.title, description, body: nextBody })
  }

  // Edits from the memory page carry the revision they were opened at; a newer
  // write by the partner wins and the page reloads instead of overwriting it.
  update(filename, { title, body, description }, expectedUpdatedAt) {
    const existing = this.read(filename)
    if (expectedUpdatedAt !== undefined && existing.updatedAt !== expectedUpdatedAt) throw new PartnerError('version-conflict', '这条记忆在你打开后已被修改')
    return this.store(filename, existing, { title: title ?? existing.title, description, body: body ?? existing.body })
  }

  store(filename, existing, { title, description, body }) {
    writeTextAtomic(this.path(filename), serialize(this.entry(filename, existing, { title, description, body })))
    this.rebuildIndex()
    return this.read(filename)
  }

  entry(filename, existing, { title, description, body }) {
    validateFields({ title, description, body })
    const { type } = parseEntryFilename(filename)
    const previous = existing ? Date.parse(existing.updatedAt) || 0 : 0
    return {
      title: title.trim(),
      // The hook follows an edited body unless the caller set one; a title-only
      // edit keeps the existing hook.
      description: description?.trim() || (existing && body === existing.body ? existing.description : descriptionFromBody(body)),
      type,
      updatedAt: new Date(Math.max(this.now(), previous + 1)).toISOString(),
      body,
    }
  }

  // Creates many entries with one index rebuild. An entry whose file already
  // holds the same title and body is left as it is, so importing again is a
  // no-op; one that holds something else is refused before anything is
  // written, and so is a set whose index would outgrow MEMORY.md.
  importEntries(items) {
    const existing = new Map(this.list().map(entry => [entry.filename, entry]))
    const planned = []
    const present = []
    for (const item of items) {
      const filename = entryFilename(item.type, item.name)
      const current = existing.get(filename) ?? this.readEntry(filename)
      if (current) {
        if (current.title !== item.title.trim() || current.body !== item.body.trim()) throw new PartnerError('already-exists', `记忆 ${filename} 已存在且内容不同`)
        present.push(filename)
        continue
      }
      if (planned.some(entry => entry.filename === filename)) throw new PartnerError('already-exists', `导入里有两条记忆都叫 ${filename}`)
      planned.push({ filename, slug: item.name, ...this.entry(filename, null, item) })
    }
    assertTextSize(indexText([...existing.values(), ...planned].sort(byTypeAndSlug)))
    for (const entry of planned) writeTextAtomic(this.path(entry.filename), serialize(entry))
    this.rebuildIndex()
    return { written: planned.map(entry => entry.filename), present }
  }

  // Entries whose title, hook or body contains every word of `query`, any type.
  search(query, { limit = 10 } = {}) {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) throw new PartnerError('invalid-query', '检索词不能为空')
    return this.list().filter(entry => {
      const text = `${entry.title}\n${entry.description}\n${entry.body}`.toLowerCase()
      return words.every(word => text.includes(word))
    }).slice(0, limit)
  }

  remove(filename, expectedUpdatedAt) {
    const existing = this.read(filename)
    if (expectedUpdatedAt !== undefined && existing.updatedAt !== expectedUpdatedAt) throw new PartnerError('version-conflict', '这条记忆在你打开后已被修改')
    unlinkSync(this.path(filename))
    this.rebuildIndex()
  }

  // MEMORY.md is derived from the entries only; nobody edits it by hand.
  rebuildIndex() {
    const text = indexText(this.list())
    writeTextAtomic(this.path(INDEX_FILE), text)
    return text
  }

  index() {
    return readOwnedText(this.path(INDEX_FILE)) ?? ''
  }

  readUser() {
    return readOwnedText(this.path(USER_FILE)) ?? ''
  }

  writeUser(text) {
    writeTextAtomic(this.path(USER_FILE), text)
  }
}
