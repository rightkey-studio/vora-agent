/** Names and words of the text nodes. They live in the library: the canvas stores which text a node shows. */
import { EXITING } from './model/marks.mjs'

const WRITE_DELAY = 600
const AGAIN = 5000
const linked = node => node.type === 'text' && node.data?.asset?.kind === 'text' ? node.data.asset.id : ''

/**
 * @param {object} options
 * @param {string} options.canvasId
 * @param {string} options.untitled Name of a text that has none.
 * @param {(operation: string, payload: object) => Promise<any>} options.request
 * @param {(kind: string) => void} options.notify
 * @param {() => object[]} options.nodes
 * @param {(update: (node: object) => object) => void} options.show Changes what the page shows; the words are not the canvas's.
 * @param {(update: (node: object) => object) => void} options.change Changes the canvas itself.
 * @param {(ops: object[]) => Promise<void>} options.write
 * @param {(on: boolean) => void} options.trouble Words are waiting that could not be written, or no longer.
 */
export function createTexts({ canvasId, untitled, request, notify, nodes, show, change, write, trouble }) {
  const known = new Map()
  const making = new Set()
  const pending = new Map()
  const writing = new Set()
  const timers = new Map()
  let troubled = false

  const remember = (textId, words) => known.set(textId, { ...known.get(textId), ...words })
  const words = ({ title, text }) => ({ ...(title !== undefined && { title }), ...(text !== undefined && { text }) })
  const display = (textId, patch) => {
    remember(textId, patch)
    show(node => linked(node) === textId ? { ...node, data: { ...node.data, ...patch } } : node)
  }

  async function send(textId) {
    clearTimeout(timers.get(textId))
    timers.delete(textId)
    // One write of a text at a time; what is typed meanwhile goes when it returns.
    if (writing.has(textId) || !pending.has(textId)) return
    const node = nodes().find(item => linked(item) === textId)
    const patch = pending.get(textId)
    pending.delete(textId)
    if (!node) return
    writing.add(textId)
    try {
      await write([{ op: 'update_node', node_id: node.id, data: patch }])
      if (troubled) { troubled = false; trouble(false) }
      writing.delete(textId)
      if (pending.has(textId)) await send(textId)
    } catch {
      writing.delete(textId)
      pending.set(textId, { ...patch, ...pending.get(textId) })
      if (!troubled) { troubled = true; trouble(true) }
      timers.set(textId, setTimeout(() => { void send(textId) }, AGAIN))
    }
  }

  function edit(nodeId, { title, text }) {
    const node = nodes().find(item => item.id === nodeId)
    if (!node) return
    const patch = words({ title, text })
    const textId = linked(node)
    if (!textId) { change(item => item.id === nodeId ? { ...item, data: { ...item.data, ...patch } } : item); return }
    display(textId, patch)
    pending.set(textId, { ...pending.get(textId), ...patch })
    clearTimeout(timers.get(textId))
    timers.set(textId, setTimeout(() => { void send(textId) }, WRITE_DELAY))
  }

  return {
    get troubled() { return troubled },
    /** An event's node, with the words being typed here in place of the older ones it brings. */
    keep(node) {
      const textId = linked(node)
      if (!textId) return node
      if (pending.has(textId) || writing.has(textId)) return { ...node, data: { ...node.data, ...known.get(textId) } }
      remember(textId, words(node.data))
      return node
    },
    /** A node brought back by undo: its name and words are not part of the step. */
    recall: node => linked(node) ? { ...node, data: { ...known.get(linked(node)), ...node.data } } : node,
    /** This page's own write come back: it carries the words a node brought back may lack. */
    answered(changes) {
      const lacking = new Map(changes.filter(item => item.node && linked(item.node) && item.node.data.title !== undefined).map(item => [item.node.id, item.node.data]))
      if (nodes().some(node => lacking.has(node.id) && node.data.title === undefined)) {
        show(node => lacking.has(node.id) && node.data.title === undefined ? { ...node, data: { ...node.data, ...words(lacking.get(node.id)) } } : node)
      }
    },
    edit,
    /** Every text node gets a text of its own, once. Asking again for the same node finds the first. */
    link() {
      for (const node of nodes()) {
        if (node.type !== 'text' || node.className === EXITING || making.has(node.id)) continue
        const textId = linked(node)
        if (textId) { if (node.data.title !== undefined) remember(textId, words(node.data)); continue }
        making.add(node.id)
        const title = (node.data.title || '').trim().slice(0, 100) || untitled
        const body = node.data.text || ''
        request('canvas/board/text', { canvasId, nodeId: node.id, title, body }).then(({ text }) => {
          const now = nodes().find(item => item.id === node.id)
          remember(text.id, { title: now?.data.title || text.title, text: now?.data.text ?? text.body })
          change(item => item.id === node.id ? { ...item, data: { ...item.data, title: item.data.title || text.title, asset: { kind: 'text', id: text.id } } } : item)
          // Typed while it was being made.
          if (now && (now.data.text || '') !== text.body) edit(node.id, { text: now.data.text || '' })
          if (now && now.data.title && now.data.title !== text.title) edit(node.id, { title: now.data.title })
        }, () => { making.delete(node.id); notify('textNotMade') })
      }
    },
    /** Reads the words again after a generation wrote them. */
    reread(nodeIds) {
      for (const textId of new Set(nodes().filter(node => nodeIds.includes(node.id)).map(linked).filter(Boolean))) {
        request('canvas/texts/read', { textId }).then(({ text }) => { if (!pending.has(textId) && !writing.has(textId)) display(textId, { text }) }, () => { /* The words come with the next reading of the canvas. */ })
      }
    },
    flush() { for (const textId of [...pending.keys()]) void send(textId) },
    close() { for (const timer of timers.values()) clearTimeout(timer) },
  }
}
