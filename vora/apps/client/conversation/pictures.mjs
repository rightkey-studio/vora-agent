/** Which files an answer names, which of them it shows and which pictures its tools made. Runs outside a page too: the phone takes this file as it is. */
import { replyMedia } from '../../../packages/runtime-adapter/media-types.mjs'

/** @returns {boolean} Whether an address that passed `replyAddress` names a file rather than a web page or a place in the text. */
export const isFile = address => Boolean(address) && !address.startsWith('#') && !/^(?:https?|ircs?|mailto|xmpp):/iu.test(address)

function plain(address) {
  let text = address.replace(/^file:\/\//iu, '')
  try { text = decodeURIComponent(text) } catch { /* URIError: a name with a bare percent sign. */ }
  return text.replaceAll('\\', '/').replace(/^\.\//u, '')
}

/** @returns {string} The name of the file at an address. */
export const fileName = address => plain(address).split('/').at(-1)

const full = path => /^(?:\/|~\/|[a-z]:\/)/iu.test(path)

/** @returns {boolean} Whether two addresses of one conversation name the same file; a relative one is the end of a full one. */
export function sameFile(one, other) {
  const [a, b] = [plain(one), plain(other)]
  return a === b || full(a) && !full(b) && a.endsWith('/' + b) || full(b) && !full(a) && b.endsWith('/' + a)
}

/** @returns {'image' | 'video' | 'audio' | undefined} What stands at an address, by its extension. */
export const mediaKind = address => replyMedia.get(/\.[^./]+$/u.exec(plain(address))?.[0].toLowerCase())

// Between or behind files these say nothing by themselves.
const LITTER = /^[\s\p{P}|]*$/u
// Beside a link they do not make a sentence of its line.
const BESIDE = /^[\s\p{P}\p{S}\p{M}\u200d]*$/u
const isLitter = atom => atom.text !== undefined && LITTER.test(atom.text)
const isBeside = atom => atom.text !== undefined && BESIDE.test(atom.text)
const isBlank = atom => atom.line || atom.text !== undefined && !atom.text.trim()

/**
 * @typedef {object} Reading How a tree of Markdown is read.
 * @property {(node: object) => { text?: string, line?: boolean, href?: string, image?: boolean, label?: string, children?: object[] }} read
 *   Plain text, the end of a line, a link or a picture, or what is around other nodes. Anything else is words.
 * @property {(value: string) => object} text Makes plain text.
 * @property {(node: object, children: object[]) => object} wrap The same node around other children.
 */

/** Text, line ends, links and pictures one after another. A picture or a lone link comes out of what is around it. */
function atomsOf(nodes, tree) {
  return nodes.flatMap(node => {
    const { text, line, href, image, label = '', children } = tree.read(node)
    if (line) return [{ line, node }]
    if (text !== undefined) return text.split('\n').flatMap((part, index) => [...(index ? [{ line: true, node: tree.text('\n') }] : []), ...(part ? [{ text: part, node: tree.text(part) }] : [])])
    if (image) return [isFile(href) ? { href, image, label, node } : { href, label, node }]
    const inner = children && atomsOf(children, tree)
    const shows = inner?.some(atom => atom.image)
    if (href !== undefined && !shows) return [{ href, label, node }]
    if (!shows && !(inner?.some(atom => isFile(atom.href) && mediaKind(atom.href)) && inner.every(atom => atom.href || isBeside(atom)))) return [{ node }]
    const parts = []
    for (const atom of inner) {
      if (atom.image || href === undefined && atom.href) parts.push(atom)
      else if (Array.isArray(parts.at(-1))) parts.at(-1).push(atom)
      else parts.push([atom])
    }
    const out = parts.flatMap(part => !Array.isArray(part) ? [{ ...part, lifted: true }]
      : part.every(isBlank) ? part : [{ ...(href !== undefined && { href, label }), node: tree.wrap(node, part.map(atom => atom.node)) }])
    // A link around a picture alone still leads where it did, unless that is the picture.
    if (href !== undefined && !parts.some(Array.isArray) && !inner.some(atom => sameFile(atom.href, href))) out.push({ href, label, node: tree.wrap(node, [tree.text(label || href)]) })
    return out
  })
}

/** The blocks as lines of atoms. `shown` is set on those that are shown in place, `dropped` on those that only repeat one. */
function decide(blocks, tree) {
  const shown = []
  const known = address => shown.some(item => sameFile(item, address))
  const show = atom => { if (!known(atom.href)) { shown.push(atom.href); atom.shown = true } }
  const decided = blocks.map(({ nodes, list = false }) => {
    const lines = [[]]
    for (const atom of atomsOf(nodes, tree)) {
      if (atom.line) lines.push([atom])
      else lines.at(-1).push(atom)
    }
    return { list, lines: lines.map(atoms => ({ atoms, bare: atoms.some(atom => atom.href) && atoms.every(atom => atom.line || atom.href || isBeside(atom)) })) }
  })
  const atomsIn = block => block.lines.flatMap(line => line.atoms)
  // A picture is shown wherever it stands; a link that comes first gives way to it.
  for (const atom of decided.flatMap(atomsIn)) if (atom.image) show(atom)
  for (const { list, lines } of decided) if (!list) for (const { bare, atoms } of lines) if (bare) for (const atom of atoms) if (isFile(atom.href) && mediaKind(atom.href)) show(atom)
  for (const block of decided) {
    const own = atomsIn(block).filter(atom => atom.shown)
    for (const { bare, atoms } of block.lines) if (bare) for (const atom of atoms) {
      // In a list of files the row stays, unless the picture is in it.
      if (isFile(atom.href) && !atom.shown) atom.dropped = block.list ? own.some(item => sameFile(item.href, atom.href)) : known(atom.href)
    }
  }
  return { blocks: decided, shown }
}

/**
 * Takes the files an answer shows out of its words. A picture is shown wherever it stands, once in an answer. A link to a picture, video or
 * sound is shown when its line holds nothing but links and pictures, and no list; a line that only links to what is shown already goes.
 * @param {{ nodes: object[], list?: boolean }[]} blocks What stands in a line of the answer, block by block; `list` for the rows of lists and the cells of tables.
 * @param {Reading} tree
 * @returns {(null | ({ words: object[] } | { media: { href: string, label: string, node: object }[] })[])[]} What becomes of each block: null when it stays as it is,
 *   nothing when it only repeated what is shown.
 */
export function showMedia(blocks, tree) {
  return decide(blocks, tree).blocks.map(({ lines }) => {
    if (!lines.some(({ atoms }) => atoms.some(atom => atom.shown || atom.dropped || atom.lifted))) return null
    const atoms = lines.flatMap(({ bare, atoms }) => bare && atoms.some(atom => atom.shown || atom.dropped) ? atoms.filter(atom => atom.line || !atom.dropped && !isLitter(atom)) : atoms)
    const runs = []
    let words = []
    function flush() {
      // What followed a picture in its sentence may be no more than the full stop.
      while (words.length && (isBlank(words[0]) || runs.at(-1)?.media && isLitter(words[0]))) words.shift()
      while (words.length && isBlank(words.at(-1))) words.pop()
      if (runs.length && words[0]?.text !== undefined) words[0] = { ...words[0], node: tree.text(words[0].text.trimStart()) }
      if (words.some(atom => !atom.line && !isLitter(atom))) runs.push({ words: words.map(atom => atom.node) })
      words = []
    }
    for (const atom of atoms) {
      if (!atom.shown) { words.push(atom); continue }
      flush()
      const { href, label, node } = atom
      if (runs.at(-1)?.media) runs.at(-1).media.push({ href, label, node })
      else runs.push({ media: [{ href, label, node }] })
    }
    flush()
    return runs
  })
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/u
/** @returns {string[][]} The paragraphs of a Markdown text as lines, with code kept whole. */
function paragraphs(text) {
  const blocks = []
  let block = [], fence = null
  for (const line of text.split('\n')) {
    const mark = FENCE.exec(line)?.[1]
    if (fence) { if (mark && mark[0] === fence[0] && mark.length >= fence.length && !line.trim().slice(mark.length).trim()) fence = null }
    else if (mark) fence = mark
    if (fence || line.trim()) block.push(line)
    else if (block.length) { blocks.push(block); block = [] }
  }
  if (block.length) blocks.push(block)
  return blocks
}
/** @returns {boolean} Whether a paragraph begins with code. */
export const isCode = block => FENCE.test(block)

const ROW = /^\s*(?:(?:[-*+]|\d+[.)])\s|\|)/u
const PIECE = /\\.|(`+)(?!`).*?(?<!`)\1(?!`)|(!?)\[([^[\]]*)\]\(\s*(?:<([^<>\n]+)>|([^\s()]+(?:\([^\s()]*\)[^\s()]*)*))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/gu
const PLAIN = { read: node => node, text: value => ({ text: value }), wrap: node => node }

/** A text read as far as files need it: each row of a list or table and what stands before the first is a block, with the paragraph it is in. */
function blocksIn(text) {
  let inList = false
  return paragraphs(text).flatMap((block, paragraph) => {
    if (isCode(block[0]) || !inList && !ROW.test(block[0]) && /^(?: {4}|\t)/u.test(block[0])) return []
    inList &&= /^\s/u.test(block[0])
    const parts = []
    for (const line of block) {
      const row = ROW.test(line)
      inList ||= row
      if (row || !parts.length) parts.push({ paragraph, list: inList, lines: [] })
      parts.at(-1).lines.push(line)
    }
    return parts.map(part => ({ ...part, nodes: part.lines.flatMap((line, index) => [...(index ? [{ line: true }] : []), ...piecesOf(line)]) }))
  })
}

function piecesOf(line) {
  const nodes = []
  let from = 0
  for (const { 0: whole, 1: code, 2: image, 3: label, 4: bracketed, 5: bare, index: at } of line.matchAll(PIECE)) {
    const href = bracketed ?? bare
    if (href === undefined && !code) continue
    if (at > from) nodes.push({ text: line.slice(from, at) })
    nodes.push(code ? {} : { href, label, image: Boolean(image) })
    from = at + whole.length
  }
  if (from < line.length) nodes.push({ text: line.slice(from) })
  return nodes
}

/** @returns {string[]} Addresses of the pictures, videos and sounds an answer shows in its text. */
export const shownIn = text => decide(blocksIn(text), PLAIN).shown

/**
 * An answer taken apart where files stand on lines of their own; lines that only repeat one are left out.
 * @param {string} text Markdown.
 * @returns {{ text: string, media: string[] | null }[]} Its paragraphs, cut there. `media` are the addresses in a part that shows files and nothing else.
 */
export function partsOf(text) {
  const read = blocksIn(text)
  const { blocks } = decide(read, PLAIN)
  return paragraphs(text).flatMap((lines, paragraph) => {
    const at = read.findIndex(block => block.paragraph === paragraph)
    if (at < 0 || lines.some(line => ROW.test(line) || /^ {0,3}>/u.test(line))) return [{ text: lines.join('\n'), media: null }]
    const parts = []
    lines.forEach((line, index) => {
      const atoms = blocks[at].lines[index].atoms.filter(atom => !atom.line)
      const shown = atoms.filter(atom => atom.shown), left = atoms.filter(atom => !atom.shown && !atom.dropped && !isLitter(atom))
      const alone = !left.length && atoms.some(atom => atom.shown || atom.dropped)
      if (alone && !shown.length) return
      if (!parts.length || Boolean(parts.at(-1).media) !== alone) parts.push({ lines: [], media: alone ? [] : null })
      parts.at(-1).lines.push(line)
      parts.at(-1).media?.push(...shown.map(atom => atom.href))
    })
    return parts.map(({ lines, media }) => ({ text: lines.join('\n'), media }))
  })
}

/** @returns {string[] | null} The files a text shows when it shows files and nothing else. */
export function mediaAlone(text) {
  const parts = partsOf(text)
  return parts.length && parts.every(part => part.media) ? parts.flatMap(part => part.media) : null
}

/**
 * @param {object[]} steps Steps of one piece of work.
 * @param {string[]} shown Addresses the answer after it shows itself.
 * @returns {object[]} Pictures the tools made and the answer does not show.
 */
export function producedImages(steps, shown = []) {
  return steps.flatMap(({ result }) => {
    const { images = [], text = '' } = result?.content ?? {}
    // The engines say where each picture went, one line for each.
    const saved = [...text.matchAll(/图片已保存到 (.+)/gu)].map(([, path]) => path.trim())
    if (saved.length === images.length) return images.filter((_image, index) => !shown.some(address => sameFile(address, saved[index])))
    // Any other tool names its files in words of its own: which picture is which stays open, so all of them have to be there.
    const named = text.match(/[^\s"'`<>()]+\.(?:png|jpe?g|gif|webp)\b/giu) ?? []
    return shown.filter(address => named.some(path => sameFile(address, path))).length < images.length ? images : []
  })
}

/**
 * Files a finished `present` call hands over.
 * @returns {{ messageId: string, href: string }[]} Each file once, with the row that names it.
 */
export function presented(steps) {
  const files = new Map()
  for (const { use, result } of steps) {
    if (use?.content.name !== 'present' || !result || result.content.isError) continue
    let args = use.content.arguments
    if (typeof args === 'string') {
      try { args = JSON.parse(args) } catch { continue }
    }
    if (!Array.isArray(args?.files)) continue
    for (const file of args.files) if (typeof file?.path === 'string') files.set(file.path, { messageId: use.id, href: file.path })
  }
  return [...files.values()]
}
