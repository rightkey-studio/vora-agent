/** Files of this computer on their way onto a canvas. Each stands on the board from the moment it is let go, and becomes a plain file node once the cloud has it. */
import { PIECE } from '../../../../packages/client-api/canvas.mjs'
import { kindOf, sortFiles, titleOf, typeOf } from './model/files.mjs'
import { present } from './model/marks.mjs'
import { nodeId } from './model/nodes.mjs'
import { createStore } from './store.mjs'

const LANES = 3
const DRAWERS = 2
// These leave the file where it can still arrive: only the question whether it did is asked again.
const passing = new Set(['offline', 'vora-unavailable'])
const known = new Set(['offline', 'storage-full', 'unsupported-type', 'upload-expired', 'too-large', 'signed-out', 'file-changed', 'file-unread'])

/** Runs so many jobs at a time, in the order asked. */
function lanes(most) {
  const waiting = []
  let busy = 0
  function next() {
    while (busy < most && waiting.length) {
      busy++
      waiting.shift()().finally(() => { busy--; next() })
    }
  }
  return job => { waiting.push(job); next() }
}

/**
 * @param {object} options
 * @param {ReturnType<typeof import('./document.mjs').createDocument>} options.document
 * @param {(operation: string, payload: object) => Promise<any>} options.request
 * @param {(created: object[], link: object | null) => object[]} options.place Puts nodes on the board (actions.mjs).
 * @param {(kind: string, values?: object) => void} options.say
 * @param {(file: File) => Promise<{ width: number, height: number, durationMs: number }>} options.sizeOf
 * @param {(file: File, size: object) => Promise<string | null>} options.previewOf
 * @returns The state as a store: `items` by node, `{ stage: 'queued' | 'sending' | 'checking' | 'failed', part, reason, preview }` with `part` from 0 to 1;
 *   `previews` by the id of an uploaded file, for as long as its picture is still being read from the cloud.
 */
export function createUploads({ document, request, place, say, sizeOf, previewOf, revoke = url => URL.revokeObjectURL(url) }) {
  const store = createStore({ items: {}, previews: {} })
  const jobs = new Map()
  const send = lanes(LANES)
  const draw = lanes(DRAWERS)
  let idle = []
  let arriving = 0

  const patch = (id, change) => store.set(({ items }) => items[id] ? { items: { ...items, [id]: { ...items[id], ...change } } } : {})
  const working = job => job.stage !== 'failed'
  function settled() {
    if (arriving || [...jobs.values()].some(working)) return
    for (const resolve of idle) resolve()
    idle = []
  }
  function stage(job, next, more = {}) {
    job.stage = next
    patch(job.id, { stage: next, ...more })
  }
  function forget(job) {
    jobs.delete(job.id)
    store.set(({ items: { [job.id]: _gone, ...items } }) => ({ items }))
    settled()
  }
  function cancel(job) {
    job.gone = true
    if (job.uploadId) request('canvas/uploads/cancel', { uploadId: job.uploadId }).catch(() => { /* What never arrives is cleared by itself. */ })
    if (job.preview) revoke(job.preview)
    forget(job)
  }

  async function deliver(job) {
    const { file, size } = job
    if (!job.sent) {
      stage(job, 'sending', { part: 0 })
      const { uploadId } = await request('canvas/uploads/start', { name: file.name.slice(-255) || 'file', type: typeOf(file), size: file.size,
        ...(size.width > 0 && size.height > 0 && { width: size.width, height: size.height }), ...(size.durationMs > 0 && { durationMs: size.durationMs }) })
      job.uploadId = uploadId
      if (job.gone) { cancel(job); return null }
      for (let at = 0; at < file.size; at += PIECE) {
        let bytes
        try { bytes = new Uint8Array(await file.slice(at, at + PIECE).arrayBuffer()) } catch { throw Object.assign(new Error('file-unread'), { code: 'file-unread' }) }
        if (job.gone) return null
        await request('canvas/uploads/send', { uploadId, bytes })
        if (job.gone) return null
        patch(job.id, { part: Math.min(1, (at + PIECE) / file.size) })
      }
    }
    stage(job, 'checking', { part: 1 })
    job.sent = true
    const { asset } = await request('canvas/uploads/finish', { uploadId: job.uploadId })
    return asset
  }
  async function run(job) {
    if (job.gone) return
    try {
      const asset = await deliver(job)
      if (job.gone || !asset) return
      if (job.preview) store.set(({ previews }) => ({ previews: { ...previews, [asset.id]: job.preview } }))
      job.landed = asset.id
      document.setNodes(nodes => nodes.map(node => {
        if (node.id !== job.id) return node
        const { upload: _upload, ...data } = node.data
        return { ...node, data: { ...data, asset } }
      }))
      forget(job)
    } catch (error) {
      if (job.gone) return
      if (!(job.sent && passing.has(error?.code))) {
        // Part of a file is of no use: another try begins anew.
        if (job.uploadId) request('canvas/uploads/cancel', { uploadId: job.uploadId }).catch(() => { /* What never arrives is cleared by itself. */ })
        job.sent = false
        job.uploadId = null
      }
      stage(job, 'failed', { reason: known.has(error?.code) ? error.code : 'unknown' })
      settled()
    }
  }

  // A node taken off the board gives up its file.
  const stop = document.subscribe(() => {
    if (!jobs.size) return
    const kept = new Set(document.nodes.filter(present).map(node => node.id))
    for (const job of [...jobs.values()]) if (!kept.has(job.id)) cancel(job)
  })

  /**
   * Begins to send files whose nodes are ready.
   * @param {{ file: File, size: { width: number, height: number, durationMs?: number }, node: object }[]} entries
   * @param {(nodes: object[]) => void} put Puts the nodes on the board, in one step.
   */
  function begin(entries, put) {
    for (const { file, size, node } of entries) jobs.set(node.id, { id: node.id, file, size, stage: 'queued', preview: null, uploadId: null, sent: false, gone: false, landed: null })
    store.set(({ items }) => ({ items: { ...items, ...Object.fromEntries(entries.map(({ node }) => [node.id, { stage: 'queued', part: 0, reason: null, preview: null }])) } }))
    const added = entries.map(({ node }) => jobs.get(node.id))
    put(entries.map(({ file, node }) => ({ ...node, data: { ...node.data, upload: { kind: kindOf(typeOf(file)) } } })))
    for (const job of added) {
      draw(async () => {
        if (job.gone) return
        const preview = await previewOf(job.file, job.size)
        if (!preview) return
        if (job.gone || job.landed) { revoke(preview); return }
        job.preview = preview
        patch(job.id, { preview })
      })
      send(() => run(job))
    }
  }

  return {
    ...store,
    /**
     * Puts files on the board and begins to send them.
     * @param {Iterable<File>} files
     * @param {object | null} [link] Where they go, as `place` of the actions takes it.
     */
    async take(files, link = null) {
      const { taken, unsupported, large, empty } = sortFiles(files)
      if (unsupported) say('filesUnsupported', { count: unsupported })
      else if (large) say('filesTooLarge', { count: large })
      else if (empty) say('filesEmpty', { count: empty })
      if (!taken.length) return
      arriving++
      const sizes = await Promise.all(taken.map(sizeOf)).finally(() => { arriving-- })
      const entries = taken.map((file, index) => {
        const kind = kindOf(typeOf(file))
        const size = sizes[index]
        return { file, size, node: { id: nodeId('n'), type: 'media', data: { title: titleOf(file.name), ...(size.width > 0 && size.height > 0 && { width: size.width, height: size.height }),
          ...(kind !== 'image' && { [kind]: true }), ...(size.durationMs > 0 && { duration_ms: size.durationMs }) } } }
      })
      begin(entries, nodes => place(nodes, link))
    },
    begin,
    retry(id) {
      const job = jobs.get(id)
      if (job?.stage !== 'failed') return
      stage(job, 'queued', { reason: null })
      send(() => run(job))
    },
    /** The cloud's own picture is there: the one made here has done its part. */
    shown(assetId) {
      const url = store.get().previews[assetId]
      if (!url) return
      store.set(({ previews: { [assetId]: _gone, ...previews } }) => ({ previews }))
      revoke(url)
    },
    /** Settles once nothing is under way any more. */
    idle: () => new Promise(resolve => { idle.push(resolve); settled() }),
    failed: () => [...jobs.values()].filter(job => !working(job)).length,
    close() {
      stop()
      for (const job of [...jobs.values()]) cancel(job)
      for (const url of Object.values(store.get().previews)) revoke(url)
    },
  }
}
