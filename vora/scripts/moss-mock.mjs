// A stand-in for the MOSS-Live realtime service, for checks that must not need a key.
// It answers the handshake and acknowledges delegation appends the way the real
// service was observed to; everything else is driven by the check through `session`.
import { createServer } from 'node:http'
import { once } from 'node:events'
import { WebSocketServer } from 'ws'

export const MOCK_KEY = 'mock-moss-key'

export async function startMossMock() {
  const http = createServer((_request, response) => response.writeHead(404).end())
  const server = new WebSocketServer({ noServer: true })
  const sessions = [], arrivals = []
  let nextSession = 0

  http.on('upgrade', (request, socket, head) => {
    if (request.headers.authorization !== `Bearer ${MOCK_KEY}`) { socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n'); return }
    server.handleUpgrade(request, socket, head, client => accept(client, request))
  })

  function accept(client, request) {
    const waiters = []
    const session = {
      url: request.url, frames: [], audioFrames: 0, id: null, rejectNextAppend: null,
      send: (action, data = {}) => client.send(JSON.stringify({ action, data })),
      // One audio chunk: its context frame, then the PCM as a binary frame.
      sendAudio(runId, turnId, chunkId, seconds = 0.2) {
        session.send('response.audio.context', { run_id: runId, turn_id: turnId, chunk_id: chunkId })
        client.send(Buffer.alloc(Math.round(48000 * seconds) * 2, 1), { binary: true })
      },
      sendBinary: bytes => client.send(bytes, { binary: true }),
      sendRaw: text => client.send(text),
      drop: (code = 1011) => client.close(code),
      next(action, accepts = () => true) {
        const seen = session.frames.find(frame => !frame.taken && frame.action === action && accepts(frame))
        if (seen) { seen.taken = true; return Promise.resolve(seen) }
        return new Promise((resolve, reject) => {
          const waiter = { action, accepts, resolve, timer: setTimeout(() => reject(new Error(`mock: 没有等到 ${action}`)), 3000) }
          waiters.push(waiter)
        })
      },
    }
    client.on('message', (data, binary) => {
      if (binary) { session.audioFrames++; return }
      const frame = JSON.parse(data.toString())
      session.frames.push(frame)
      const index = waiters.findIndex(waiter => waiter.action === frame.action && waiter.accepts(frame))
      if (index >= 0) { const [waiter] = waiters.splice(index, 1); clearTimeout(waiter.timer); frame.taken = true; waiter.resolve(frame) }
      if (frame.action === 'attach_session') {
        session.id = frame.session_id || `mock-session-${++nextSession}`
        session.send('session_attached', { session_id: session.id, memory_scope: frame.memory_scope, delegation: frame.delegation?.type ?? 'none' })
      }
      if (frame.action === 'session.update') session.send('session.updated', { error: '', tools: (frame.session.tools ?? []).map(tool => tool.name) })
      if (frame.action === 'session.thinking.append' || frame.action === 'session.commentary.append') {
        const rejection = session.rejectNextAppend
        session.rejectNextAppend = null
        if (rejection) session.send('error', { type: 'error', error: { code: rejection, message: 'request could not be accepted', client_event_id: frame.event_id } })
        else session.send(frame.action + 'ed', { client_event_id: frame.event_id, delegation_id: frame.delegation_id })
      }
      if (frame.action === 'conversation.item.create') session.send('conversation.item.created', { item: { id: 'item-' + frame.item.call_id, type: frame.item.type, call_id: frame.item.call_id } })
    })
    sessions.push(session)
    arrivals.shift()?.(session)
  }

  http.listen(0, '127.0.0.1')
  await once(http, 'listening')
  return {
    url: `ws://127.0.0.1:${http.address().port}/v1/realtime`,
    sessions,
    // Resolves with the next session to connect.
    session: () => new Promise(resolve => arrivals.push(resolve)),
    async close() {
      for (const client of server.clients) client.terminate()
      http.close(); await once(http, 'close')
    },
  }
}
