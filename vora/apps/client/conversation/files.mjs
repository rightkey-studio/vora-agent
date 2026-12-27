/** What the addresses in an answer stand for, and which of them the answer shows in place. */
import { createContext } from 'react'
import { defaultUrlTransform } from 'react-markdown'
import { conversationsIn, linkedConversation } from '../../../packages/partners/core/conversations/link.js'

/**
 * Opens a picture or video of the conversation over the whole window; null outside a conversation.
 * `Stored` draws a picture kept with the conversation.
 * @type {React.Context<{ Stored: Function, add: (id: string, item: object) => () => void, open: (id: string, element: Element) => void } | null>}
 */
export const GalleryContext = createContext(null)

/**
 * Keeps the addresses that name files or conversations beside the web ones; Markdown itself lets no other scheme through.
 * @param {string} address
 * @returns {string} The address, or an empty one.
 */
export function replyAddress(address) {
  if (linkedConversation(address) || /^(?:file:|[a-z]:(?:[\\/]|%5C))/iu.test(address) || /^[^:/\\]+\.\w+:\d+(?:[:-]\d+)?$/u.test(address)) return address
  return defaultUrlTransform(address)
}

/** @returns {boolean} Whether an address that passed `replyAddress` names a file rather than a web page or a place in the text. */
export const isFile = address => Boolean(address) && !address.startsWith('#') && !/^(?:https?|ircs?|mailto|xmpp):/iu.test(address)

function plain(address) {
  let text = address.replace(/^file:\/\//iu, '')
  try { text = decodeURIComponent(text) } catch { /* URIError: a name with a bare percent sign. */ }
  return text.replaceAll('\\', '/').replace(/^\.\//u, '')
}

const full = path => /^(?:\/|~\/|[a-z]:\/)/iu.test(path)

/** @returns {boolean} Whether two addresses of one conversation name the same file; a relative one is the end of a full one. */
export function sameFile(one, other) {
  const [a, b] = [plain(one), plain(other)]
  return a === b || full(a) && !full(b) && a.endsWith('/' + b) || full(b) && !full(a) && b.endsWith('/' + a)
}

/** Markdown plugin. Makes a link of a conversation's address that stands in the words by itself. @returns {(tree: object) => void} */
export function linkConversations() {
  return function walk(node) {
    if (node.type === 'link' || !node.children) return
    node.children = node.children.flatMap(child => {
      walk(child)
      if (child.type !== 'text' || !conversationsIn(child.value).length) return [child]
      return child.value.split(/(vora-agent:\/\/conversation\/[0-9a-f-]{36})/iu).filter(Boolean)
        .map(value => linkedConversation(value) ? { type: 'link', url: value, children: [{ type: 'text', value }] } : { type: 'text', value })
    })
  }
}

const blank = node => (node.type === 'text' && !node.value.trim()) || node.tagName === 'br'
const wordsOf = node => node.type === 'text' ? node.value : node.tagName === 'img' ? node.properties.alt ?? '' : (node.children ?? []).map(wordsOf).join('')

/**
 * Markdown plugin. Marks the files that have a paragraph to themselves with `data-alone`, and pictures that have a list
 * item: those are shown, one within a sentence stays words. An answer that shows a picture and links to it as well shows it once.
 * @returns {(tree: object) => void}
 */
export function markAlone() {
  return tree => {
    const blocks = []
    ;(function walk(node) {
      for (const child of node.children ?? []) {
        // A picture inside a link would be a button inside a button.
        if (child.tagName === 'a' && child.children.some(item => item.tagName === 'img')) child.children = [{ type: 'text', value: wordsOf(child) }]
        if ((child.tagName === 'p' || child.tagName === 'li') && child.children.every(item => blank(item) || item.tagName === 'img' || item.tagName === 'a')) blocks.push(child)
        walk(child)
      }
    })(tree)
    const shown = []
    function mark(tagName, address, holders) {
      for (const block of blocks) {
        if (!holders.includes(block.tagName)) continue
        for (const node of block.children) {
          const href = node.tagName === tagName && node.properties[address]
          if (!href || !isFile(href) || shown.some(item => sameFile(item, href))) continue
          shown.push(href)
          node.properties.dataAlone = ''
          block.properties.className = ['pc-media-row']
        }
      }
    }
    mark('img', 'src', ['p', 'li'])
    mark('a', 'href', ['p'])
    // What is shown in place is more than a paragraph may hold.
    for (const block of blocks) if (block.tagName === 'p' && block.properties.className) block.tagName = 'div'
  }
}

/** @returns {string[]} Addresses of the pictures an answer puts in its text. */
export const picturesIn = text => [...text.matchAll(/!\[[^\]]*\]\(\s*(?:<([^<>\n]+)>|([^\s()]+(?:\([^\s()]*\)[^\s()]*)*))/gu)].map(([, bracketed, bare]) => bracketed ?? bare)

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
