/** Files of this computer sent to the user's cloud. The bytes come from the page piece by piece and go straight to storage, unchanged. */
import { randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { failure } from '../../host/state.mjs'

// Nothing moved for this long: the network is gone, or the page that was sending is.
const STILL_MS = 60_000
const RETRIES_MS = [500, 2000]
const PASSING = new Set(['offline', 'vora-unavailable'])
const quoted = value => String(value).replace(/["\r\n]/g, letter => encodeURIComponent(letter))

/** The form storage takes, around a file of a known size. */
function formAround(fields, { name, type }) {
  const boundary = 'vora' + randomBytes(16).toString('hex')
  const part = (disposition, more = '') => `--${boundary}\r\nContent-Disposition: form-data; ${disposition}\r\n${more}\r\n`
  const head = Object.entries(fields).map(([key, value]) => part(`name="${quoted(key)}"`) + value + '\r\n').join('')
  return { boundary, head: Buffer.from(head + part(`name="file"; filename="${quoted(name)}"`, `Content-Type: ${type}\r\n`)), foot: Buffer.from(`\r\n--${boundary}--\r\n`) }
}

/**
 * @param {object} options
 * @param {ReturnType<typeof import('./vora.mjs').createVora>} options.vora Authorized requests.
 * @param {typeof globalThis.fetch} [options.fetch] Transport, replaced in tests.
 * @param {number} [options.still] How long a file may stand still, in milliseconds.
 * @param {number[]} [options.retries] Waits before asking again whether a file arrived.
 * @param {() => () => void} [options.lease] Holds back an update of the app while a file is under way; returns what lets go.
 * @returns {{ actions: object, count(): number, close(owner?: string | null): void }} `count` is how many files are under way. `close` stops them,
 *   but for those of `owner`.
 */
export function createUploads({ vora, fetch = globalThis.fetch, still = STILL_MS, retries = RETRIES_MS, lease = () => () => {} }) {
  const uploads = new Map()

  function held(id) {
    const upload = uploads.get(id)
    if (!upload || upload.owner !== vora.owner()) throw failure('not-found')
    return upload
  }
  function rest(upload) {
    clearTimeout(upload.watch)
    upload.release()
    upload.release = () => {}
  }
  function drop(upload) {
    if (!uploads.delete(upload.id)) return
    rest(upload)
    upload.stop.abort()
    // What was registered and never arrived is also cleared by Vora itself after a while.
    if (!upload.done) vora.request('/uploads/' + encodeURIComponent(upload.id), { method: 'DELETE' }).catch(() => {})
  }
  const watch = upload => {
    clearTimeout(upload.watch)
    upload.watch = setTimeout(() => drop(upload), still)
  }
  /** Why sending came to an end: storage's answer when it gave one, else what became of the connection. */
  const reasonOf = upload => failure(Date.now() > upload.expiresAt ? 'upload-expired' : upload.status ? 'vora-unavailable' : 'offline')

  const actions = {
    async 'uploads/start'({ name, type, size, width, height, durationMs }, signal) {
      const owner = vora.owner()
      const { upload: made } = await vora.request('/uploads', { method: 'POST', signal, body: {
        content_type: type, size_bytes: size, filename: name, ...(width && height && { width, height }), ...(durationMs && { duration_ms: durationMs }),
      } })
      const { boundary, head, foot } = formAround(made.form_fields ?? {}, { name, type: made.content_type || type })
      const { readable, writable } = new TransformStream()
      const upload = { id: made.upload_id, owner, size, sent: 0, foot, writer: writable.getWriter(), stop: new AbortController(), status: 0, release: lease(),
        expiresAt: made.expires_at > 0 ? made.expires_at * 1000 : Infinity }
      // The address and its form carry their own permission: no credential goes along. The length is told, as storage takes no body of unknown size.
      upload.answer = fetch(made.upload_url, { method: 'POST', redirect: 'error', duplex: 'half', body: readable, signal: upload.stop.signal,
        headers: { 'Content-Type': 'multipart/form-data; boundary=' + boundary, 'Content-Length': String(head.length + size + foot.length) } })
        .then(async response => { upload.status = response.status; await response.body?.cancel(); return response.ok }, () => false)
      upload.writer.closed.catch(() => { /* Told by whoever is writing. */ })
      uploads.set(upload.id, upload)
      watch(upload)
      upload.writer.write(head).catch(() => { /* The next piece tells. */ })
      return { uploadId: upload.id }
    },
    /** Settles when storage has taken the piece, so that a page is never ahead of the network. */
    async 'uploads/send'({ uploadId, bytes }) {
      const upload = held(uploadId)
      upload.sent += bytes.byteLength
      if (upload.sent > upload.size) { drop(upload); throw failure('file-changed') }
      watch(upload)
      // Storage that answers before the end has refused; the rest would be written to nobody.
      const taken = await Promise.race([upload.writer.write(bytes).then(() => true, () => false), upload.answer.then(() => false)])
      if (!taken) { await upload.answer; const reason = reasonOf(upload); drop(upload); throw reason }
      if (uploads.has(uploadId)) watch(upload)
      return {}
    },
    /** Asks Vora whether the file arrived whole. It can be asked again after a passing failure, without sending anything twice. */
    async 'uploads/finish'({ uploadId }, signal) {
      const upload = held(uploadId)
      if (upload.sent < upload.size) { drop(upload); throw failure('file-changed') }
      if (!upload.arrived) {
        watch(upload)
        upload.writer.write(upload.foot).then(() => upload.writer.close()).catch(() => { /* The answer tells. */ })
        if (!await upload.answer) { const reason = reasonOf(upload); drop(upload); throw reason }
        upload.arrived = true
      }
      // Vora looks at the file before it says yes, which takes seconds: until then it is still under way.
      clearTimeout(upload.watch)
      if (upload.resting) { upload.resting = false; upload.release = lease() }
      for (let attempt = 0; ; attempt++) {
        try {
          const { upload: made } = await vora.request('/uploads/' + encodeURIComponent(uploadId) + '/complete', { method: 'POST', signal })
          if (made?.status !== 'completed') throw failure('vora-unavailable')
          upload.done = true
          drop(upload)
          return { asset: { kind: 'upload', id: uploadId, content_type: made.content_type } }
        } catch (error) {
          if (PASSING.has(error.code) && attempt < retries.length && !signal.aborted) { await sleep(retries[attempt]); continue }
          // A page that heard nothing certain may ask again. Meanwhile nothing waits for it.
          if (!PASSING.has(error.code)) drop(upload)
          else { rest(upload); upload.resting = true }
          throw error
        }
      }
    },
    async 'uploads/cancel'({ uploadId }) {
      const upload = uploads.get(uploadId)
      if (upload) drop(upload)
      return {}
    },
  }
  return { actions, count: () => [...uploads.values()].filter(upload => !upload.resting).length, close(owner) { for (const upload of [...uploads.values()]) if (upload.owner !== owner) drop(upload) } }
}
