/** What the addresses in an answer stand for, and which of them the answer shows in place. */
import { createContext } from 'react'
import { defaultUrlTransform } from 'react-markdown'
import { conversationsIn, linkedConversation } from '../../../packages/partners/core/conversations/link.js'
import { isFile, sameFile } from './pictures.mjs'

export { isFile, picturesIn, presented, producedImages, sameFile } from './pictures.mjs'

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
