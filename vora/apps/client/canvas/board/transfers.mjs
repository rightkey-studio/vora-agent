/** Files of a canvas on their way to this computer. */
import { pictureSource } from '../../../../packages/client-api/canvas.mjs'
import { createStore } from './store.mjs'

const known = { offline: 'downloadOffline', 'disk-full': 'downloadDiskFull', 'write-failed': 'downloadNotWritten', 'not-found': 'downloadGone', 'archive-too-large': 'downloadTooLarge' }
const sourceOf = ({ asset, type }) => pictureSource({ kind: asset.kind, id: asset.kind === 'generation' ? asset.generation_id : asset.id, file: asset.id, video: type === 'video' || type === 'audio' })

/**
 * @param {object} options
 * @param {(operation: string, payload: object, id?: string) => Promise<any>} options.request
 * @param {(kind: string, values?: object) => void} options.say
 * @returns The downloads under way as a store: `items`, `{ id, count, done, total }` with files for an archive and bytes for one file; `done` is null until a place has been chosen.
 */
export function createTransfers({ request, say }) {
  const store = createStore({ items: [] })
  const cancelled = new Set()

  async function follow(operation, payload, count) {
    const id = crypto.randomUUID()
    store.set(({ items }) => ({ items: [...items, { id, count, done: null, total: null }] }))
    let answer
    try { answer = await request(operation, { ...payload, transferId: id }, id) }
    catch (error) {
      if (!cancelled.has(id)) say(known[error?.code] ?? 'downloadFailed')
      return
    } finally {
      cancelled.delete(id)
      store.set(({ items }) => ({ items: items.filter(item => item.id !== id) }))
    }
    if (!answer.saved) return
    if (count === 1) say('downloaded')
    else say(answer.failed ? 'packedSome' : 'packed', { count: answer.packed, failed: answer.failed })
  }
  return {
    subscribe: store.subscribe,
    get: store.get,
    /**
     * Asks where to and writes there: one file as it is, several as an archive.
     * @param {{ asset: object, type: string, name: string }[]} files As they are to be numbered.
     * @param {string} title Name of the archive.
     */
    download(files, title) {
      const named = files.map(file => ({ path: sourceOf(file), name: file.name.slice(0, 255) }))
      return named.length === 1 ? follow('canvas/files/save', named[0], 1) : follow('canvas/files/pack', { files: named, name: title.slice(0, 255) }, named.length)
    },
    cancel(id) {
      cancelled.add(id)
      request('desktop/cancel', { id }).catch(() => { /* It has just ended. */ })
    },
    /** What the main process tells while it writes. */
    receive({ transferId: id, done, total }) {
      store.set(({ items }) => items.some(item => item.id === id) ? { items: items.map(item => item.id === id ? { ...item, done, total } : item) } : {})
    },
  }
}
