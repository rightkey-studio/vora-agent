/** Follow one canvas as it changes, over Vora's event stream. It reconnects by itself and goes on where it stopped. */

const RETRY_MS = 3000
// Vora says something at least every 20 seconds; a silent connection is a dead one, as after the computer slept.
const STALE_MS = 45_000
// Asking again changes nothing about these.
const FINAL = new Set(['signed-out', 'access-denied', 'not-found', 'invalid-argument'])

/**
 * Read server-sent events from a body.
 * @param {ReadableStream<Uint8Array>} body
 * @yields {{ event: string, data: string }} One message; comments and `retry` lines are left out.
 */
export async function* serverEvents(body) {
  let held = '', event = '', data = []
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    held += chunk
    const lines = held.split(/\r?\n/u)
    held = lines.pop()
    for (const line of lines) {
      if (!line) {
        if (data.length) yield { event: event || 'message', data: data.join('\n') }
        event = ''
        data = []
        continue
      }
      const [, field, value] = /^([^:]*):? ?(.*)$/u.exec(line)
      if (field === 'event') event = value
      else if (field === 'data') data.push(value)
    }
  }
}

/**
 * @param {object} options
 * @param {ReturnType<typeof import('./vora.mjs').createVora>} options.vora Authorized requests.
 * @param {string} options.canvasId
 * @param {number} options.after Revision the page has read the canvas at.
 * @param {(message: object) => void} options.emit Hears `{ kind: 'event', event }` in revision order, `{ kind: 'presence', presence }`
 *   for what an agent is doing now, and `{ kind: 'ended', code }` once, when following cannot go on.
 * @param {number} [options.retry] Wait before connecting again.
 * @param {number} [options.stale] Silence after which a connection is given up.
 * @returns {() => void} Stops following.
 */
export function followCanvas({ vora, canvasId, after, emit, retry = RETRY_MS, stale = STALE_MS }) {
  const stopped = new AbortController()
  let applied = after

  async function connect(owner) {
    const silent = new AbortController()
    let timer
    const heard = () => { clearTimeout(timer); timer = setTimeout(() => silent.abort(), stale) }
    heard()
    try {
      const signal = AbortSignal.any([stopped.signal, silent.signal])
      const body = await vora.stream('/canvases/' + encodeURIComponent(canvasId) + '/events/stream?after=' + applied, { signal })
      const alive = new TransformStream({ transform(chunk, controller) { heard(); controller.enqueue(chunk) } })
      for await (const { event, data } of serverEvents(body.pipeThrough(alive, { signal }))) {
        if (stopped.signal.aborted) return
        // What was asked for by one account is nothing to show the next.
        if (vora.owner() !== owner) return stop()
        if (event === 'presence') emit({ kind: 'presence', presence: JSON.parse(data) })
        if (event !== 'canvas') continue
        const { revision, kind, actor, changes } = JSON.parse(data)
        if (!(revision > applied)) continue
        applied = revision
        emit({ kind: 'event', event: { revision, kind, actor: actor ?? null, changes: changes ?? [] } })
      }
    } finally {
      clearTimeout(timer)
    }
  }

  const stop = () => stopped.abort()

  void (async () => {
    while (!stopped.signal.aborted) {
      try { await connect(vora.owner()) }
      catch (error) {
        if (stopped.signal.aborted) return
        if (FINAL.has(error?.code)) {
          stop()
          return emit({ kind: 'ended', code: error.code })
        }
        // Everything else, a broken message included, is read again from the last revision passed on.
      }
      await new Promise(resolve => {
        const timer = setTimeout(done, retry)
        function done() { clearTimeout(timer); stopped.signal.removeEventListener('abort', done); resolve() }
        stopped.signal.addEventListener('abort', done)
        if (stopped.signal.aborted) done()
      })
    }
  })()
  return stop
}
