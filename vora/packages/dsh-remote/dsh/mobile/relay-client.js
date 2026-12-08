import { identifier, MAX_MESSAGE_BYTES, origin, ProtocolError, publicKey, requireValue, signMessage, thumbprint } from './protocol.js'
import { trustedServiceKey } from './service-identity.js'

export class RelayClient {
  constructor({ identity, serviceOrigin, serviceKey, fetcher = fetch, onServiceKey = () => {} }) {
    this.identity = identity
    this.serviceOrigin = origin(serviceOrigin)
    this.serviceKey = publicKey(serviceKey)
    this.fetcher = fetcher
    this.onServiceKey = onServiceKey
    this.controller = new AbortController()
  }

  async post(path, value) {
    const response = await this.fetcher(`${this.serviceOrigin}/v1/${path}`, {
      method: 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(value),
      signal: AbortSignal.any([this.controller.signal, AbortSignal.timeout(10000)]),
    })
    return readServiceResponse(response)
  }

  async proof(action, body) {
    requireValue(/^[a-z]+$/.test(action), 'UNKNOWN_OPERATION')
    const challenge = await this.post('challenge', { publicJwk: this.identity.publicJwk })
    const key = await trustedServiceKey(this.serviceKey, challenge, this.serviceOrigin)
    if (await thumbprint(key) !== await thumbprint(this.serviceKey)) { this.onServiceKey(key); this.serviceKey = key }
    identifier(challenge.nonce)
    requireValue(Number.isSafeInteger(challenge.serverTime) && Number.isSafeInteger(challenge.expiresAt) &&
      challenge.expiresAt > challenge.serverTime && challenge.expiresAt <= challenge.serverTime + 60000, 'INVALID_SERVICE_RESPONSE')
    return signMessage(this.identity, 'eva-service+jws', {
      ...body, serviceOrigin: this.serviceOrigin, action, nonce: challenge.nonce, issuedAt: challenge.serverTime,
    })
  }

  async call(action, body) {
    const proof = await this.proof(action, body)
    const response = await this.post(action, { proof, publicJwk: this.identity.publicJwk })
    requireValue(response && Object.hasOwn(response, 'result'), 'INVALID_SERVICE_RESPONSE')
    return response.result
  }

  close() { this.controller.abort() }
}

export async function readServiceResponse(response) {
    const reader = response.body?.getReader()
    requireValue(reader, 'INVALID_SERVICE_RESPONSE')
    const chunks = []
    let length = 0
    try {
      for (;;) {
        const next = await reader.read()
        if (next.done) break
        length += next.value.length
        requireValue(length <= MAX_MESSAGE_BYTES, 'MESSAGE_TOO_LARGE')
        chunks.push(next.value)
      }
    } finally { await reader.cancel() }
    let result
    try { result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))) }
    catch { throw new ProtocolError('INVALID_SERVICE_RESPONSE') }
    if (!response.ok) {
      const code = result?.error?.code
      throw new ProtocolError(typeof code === 'string' && /^[A-Z_]{1,64}$/.test(code) ? code : 'SERVICE_UNAVAILABLE')
    }
    return result
}
