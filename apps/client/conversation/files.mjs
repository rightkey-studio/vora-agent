/** What the addresses in an answer stand for, and which of them the answer shows in place. */
import { createContext } from 'react'
import { defaultUrlTransform } from 'react-markdown'
import { conversationsIn, linkedConversation } from '../../../packages/partners/core/conversations/link.js'
import { showMedia } from './pictures.mjs'

export { isFile, mediaAlone, presented, producedImages, sameFile, shownIn } from './pictures.mjs'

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

const HOLDS = /^(?:p|h[1-6]|li|t[dh]|dd)$/u
const BLOCKS = new Set(['p', 'ul', 'ol', 'div', 'pre', 'blockquote', 'table', 'hr'])
const isBlank = nodes => nodes.every(node => node.type === 'text' && !node.value.trim())
const wordsOf = node => node.type === 'text' ? node.value : node.tagName === 'img' ? node.properties.alt ?? '' : (node.children ?? []).map(wordsOf).join('')
/** The HTML tree of an answer as `showMedia` reads it. */
const TREE = {
  read(node) {
    if (node.type === 'text') return { text: node.value }
    switch (node.tagName) {
      case 'br': return { line: true }
      case 'img': return { image: true, href: node.properties.src ?? '', label: node.properties.alt ?? '' }
      case 'a': return { href: node.properties.href ?? '', label: wordsOf(node), children: node.children }
      case 'strong': case 'em': case 'del': return { children: node.children }
      default: return {}
    }
  },
  text: value => ({ type: 'text', value }),
  wrap: (node, children) => ({ ...node, children }),
}
const rowOf = media => ({ type: 'element', tagName: 'div', properties: { className: ['pc-media-row'] },
  children: media.map(({ node }) => ({ ...node, properties: { ...node.properties, dataAlone: '' } })) })

/**
 * Markdown plugin. Gives the files an answer shows a row of their own among its words, marked with `data-alone`; which those are says
 * `showMedia` (pictures.mjs), for the phone as well.
 * @returns {(tree: object) => void}
 */
export function markAlone() {
  return tree => {
    const blocks = []
    ;(function walk(node, list) {
      if (!HOLDS.test(node.tagName)) {
        for (const child of node.children ?? []) walk(child, list)
        return
      }
      list ||= node.tagName === 'li' || node.tagName[0] === 't' || node.tagName === 'dd'
      let nodes = null
      for (const child of node.children) {
        if (BLOCKS.has(child.tagName)) {
          nodes = null
          walk(child, list)
        } else if (nodes) nodes.push(child)
        else blocks.push({ list, nodes: nodes = [child] })
      }
    })(tree, false)
    const taken = new Map()
    showMedia(blocks, TREE).forEach((runs, index) => { if (runs) taken.set(blocks[index].nodes[0], { runs, nodes: new Set(blocks[index].nodes) }) })
    if (!taken.size) return
    ;(function put(node) {
      if (!node.children) return [node]
      const whole = /^(?:p|h[1-6])$/u.test(node.tagName) && taken.get(node.children[0])
      if (whole) return whole.runs.map(({ media, words }) => media ? rowOf(media) : { ...node, children: words })
      const had = !isBlank(node.children)
      let gone = null
      node.children = node.children.flatMap(child => {
        const block = taken.get(child)
        if (block) {
          gone = block.nodes
          return block.runs.flatMap(({ media, words }) => media ? [rowOf(media)] : words)
        }
        return gone?.has(child) ? [] : put(child)
      })
      // A list whose rows only repeated what is shown.
      return had && isBlank(node.children) && ['li', 'ul', 'ol', 'blockquote'].includes(node.tagName) ? [] : [node]
    })(tree)
  }
}
