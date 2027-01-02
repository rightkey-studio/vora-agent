/**
 * Where the engine reaches Vora's models: an address on this computer that adds the sign-in. What the engine is given is
 * a key made anew at every start, good for this address alone, so the interface token never leaves the desktop process.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { finished } from 'node:stream/promises'

const PATH = '/v1/chat/completions'
const TARGET = '/api/v1/vora/llm/chat/completions'
// What the server takes.
const BODY_LIMIT = 32 * 1024 * 1024
const PASSED = ['content-type', 'retry-after', 'x-trace-id']

const digest = text => createHash('sha256').update(text).digest()

/** In the format of the API, so the engine reads it like a model's own refusal. */
function refuse(res, status, code, message) {
  if (res.headersSent) return res.destroy()
  res.writeHead(status, { 'content-type': 'application/json', connection: 'close' }).end(JSON.stringify({ error: { message, type: code, code } }))
}

async function read(req) {
  const parts = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > BODY_LIMIT) return null
    parts.push(part)
  }
  return Buffer.concat(parts)
}

/**
 * @param {object} options
 * @param {string} options.origin The Vora the user is signed in to.
 * @param {{ accessToken(options?: { rejected?: string | null }): Promise<string>, issued(): boolean }} options.account The interface token (canvas/token.mjs).
 * @param {typeof globalThis.fetch} options.fetch
 * @param {() => void} options.onLocked The system withholds the token until the user allows it.
 * @returns {{ address(): Promise<{ url: string, key: string, signedIn: boolean }>, close(): void }} `signedIn` is false for
 *   someone who signed in before the app asked Vora for this token.
 */
export function createModelsRelay({ origin, account, fetch, onLocked }) {
  const key = randomBytes(32).toString('base64url')
  const expected = digest('Bearer ' + key)
  const server = createServer((req, res) => {
    answer(req, res).catch(error => {
      if (!res.destroyed) console.error('models relay: request failed:', error.code ?? error.name)
      refuse(res, 502, 'relay_failed', 'Vora 暂时连接不上，请稍后再试')
    })
  })
  let listening = null

  async function answer(req, res) {
    // A page in a browser can send requests here, also under a name that points to this computer.
    const own = req.headers.host === `127.0.0.1:${server.address()?.port}` && req.headers.origin === undefined
    if (!own || !timingSafeEqual(digest(req.headers.authorization ?? ''), expected)) return refuse(res, 403, 'forbidden', 'forbidden')
    if (req.method !== 'POST' || req.url !== PATH) return refuse(res, 404, 'not_found', 'not found')
    const left = new AbortController()
    res.once('close', () => left.abort())
    const body = await read(req)
    if (!body) return refuse(res, 413, 'request_too_large', 'request body too large')

    const send = token => fetch(origin + TARGET, { method: 'POST', body, redirect: 'error', signal: left.signal,
      headers: { 'content-type': 'application/json', accept: 'text/event-stream', authorization: 'Bearer ' + token } })
    let token, reply
    try {
      token = await account.accessToken()
      reply = await send(token)
      if (reply.status === 401) {
        await reply.body?.cancel()
        reply = await send(await account.accessToken({ rejected: token }))
      }
    } catch (error) {
      if (left.signal.aborted) return
      if (error?.code === 'signed-out') return refuse(res, 401, 'signed_out', '请重新登录 Vora')
      if (error?.code === 'locked') {
        onLocked()
        return refuse(res, 503, 'locked', '请先允许 Vora Agent 读取登录信息')
      }
      console.warn('models relay: Vora not reached:', error?.cause?.code ?? error?.code ?? error?.name)
      return refuse(res, 503, 'offline', 'Vora 暂时连接不上，请稍后再试')
    }

    res.writeHead(reply.status, Object.fromEntries(PASSED.filter(name => reply.headers.has(name)).map(name => [name, reply.headers.get(name)])))
    res.flushHeaders()
    try {
      for await (const part of reply.body ?? []) {
        if (!res.write(part)) await new Promise(resolve => { res.once('drain', resolve); res.once('close', resolve) })
        if (res.destroyed) return
      }
      res.end()
      await finished(res)
    } catch {
      // Cut off on the way: the engine must see that too, not an answer that seems complete.
      res.destroy()
    }
  }

  return {
    async address() {
      listening ??= new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', resolve)
      }).catch(error => { listening = null; throw error })
      await listening
      return { url: `http://127.0.0.1:${server.address().port}/v1`, key, signedIn: account.issued() }
    },
    close() {
      server.close()
      server.closeAllConnections()
    },
  }
}
