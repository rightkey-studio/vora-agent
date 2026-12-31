/** Keep expiring account picture URLs inside the Host. Only the two current pictures have readable tickets. */
import { randomUUID } from 'node:crypto'
import { lookup } from 'node:dns'
import { get } from 'node:https'
import { createRequire } from 'node:module'
import { BlockList, isIP } from 'node:net'
import { join } from 'node:path'

const maxBytes = 2 * 1024 * 1024
const blocked = new BlockList()
for (const cidr of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12',
  '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16',
  '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/3',
  '2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20',
]) {
  const [address, prefix] = cidr.split('/')
  blocked.addSubnet(address, Number(prefix), isIP(address) === 4 ? 'ipv4' : 'ipv6')
}
const unicast = new BlockList()
unicast.addSubnet('2000::', 3, 'ipv6')

// 198.18.0.0/15 stays reachable: proxy apps in fake-IP mode (Clash, Surge, Shadowrocket) answer every lookup
// from this benchmarking range and connect to the real host themselves, so blocking it hides every picture.

/**
 * Return the IPv4 address carried by an IPv4-mapped (`::ffff:a.b.c.d`) or IPv4-translated
 * (`::ffff:0:a.b.c.d`) IPv6 address, which fake-IP resolvers return beside the IPv4 answer.
 * @param {string} address IPv6 address.
 * @returns {string | null} Embedded IPv4 address, or null for other IPv6 addresses.
 */
function embeddedIPv4(address) {
  let text = address.toLowerCase()
  const dotted = /(\d+\.\d+\.\d+\.\d+)$/u.exec(text)
  if (dotted) {
    const [a, b, c, d] = dotted[1].split('.').map(Number)
    text = text.slice(0, -dotted[1].length) + ((a << 8) | b).toString(16) + ':' + ((c << 8) | d).toString(16)
  }
  const [head, tail = ''] = text.split('::')
  const left = head ? head.split(':') : []
  const right = text.includes('::') && tail ? tail.split(':') : []
  const groups = text.includes('::')
    ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
    : left
  if (groups.length !== 8) return null
  const value = groups.map(group => Number.parseInt(group, 16))
  const mapped = value.slice(0, 5).every(word => word === 0) && value[5] === 0xffff
  const translated = value.slice(0, 4).every(word => word === 0) && value[4] === 0xffff && value[5] === 0
  if (!mapped && !translated) return null
  return [value[6] >> 8, value[6] & 0xff, value[7] >> 8, value[7] & 0xff].join('.')
}

function publicAddress({ address, family }) {
  if (family !== isIP(address)) return false
  if (family === 4) return !blocked.check(address)
  if (family !== 6) return false
  const ipv4 = embeddedIPv4(address)
  if (ipv4) return !blocked.check(ipv4)
  return unicast.check(address, 'ipv6') && !blocked.check(address, 'ipv6')
}

function pictureUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 4096 || !URL.canParse(raw)) return null
  const url = new URL(raw)
  const host = url.hostname
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
      !host.includes('.') || isIP(host) || /\.(?:internal|localhost|local|)$/i.test(host)) return null
  return url
}

// Object storage serves uploads without a type of their own as one of these; the bytes then say what they are.
const untyped = [undefined, 'application/octet-stream', 'binary/octet-stream']

/** @throws {Error} Why the response is no usable picture, in words that carry nothing of its address or body. */
async function readImage(response, require) {
  const mime = response.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if (response.statusCode !== 200) throw Error('HTTP ' + response.statusCode)
  if (Number(response.headers['content-length']) > maxBytes) throw Error('too large')
  const chunks = []
  let length = 0
  for await (const chunk of response) {
    length += chunk.length
    if (length > maxBytes) throw Error('too large')
    chunks.push(chunk)
  }
  const bytes = Buffer.concat(chunks)
  const signatures = {
    'image/jpeg': bytes.toString('hex', 0, 3) === 'ffd8ff',
    'image/png': bytes.toString('hex', 0, 8) === '89504e470d0a1a0a',
    'image/gif': /^GIF8[79]a$/.test(bytes.toString('latin1', 0, 6)),
    'image/webp': bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP',
  }
  if (!(untyped.includes(mime) ? Object.values(signatures).includes(true) : signatures[mime] === true)) throw Error('unsupported content ' + mime)
  const png = await require('sharp')(bytes, { limitInputPixels: 16 * 1024 * 1024 })
    .rotate().resize(192, 192, { fit: 'inside', withoutEnlargement: true }).png().toBuffer()
  return 'data:image/png;base64,' + png.toString('base64')
}

/**
 * @param {object} options Installed runtime and optional isolated transports.
 * @returns {object} Profile-local picture tickets and a reader that returns null on unavailable pictures.
 */
export function createAccountAvatars({ runtime, request = get, resolve = lookup, log = console.warn }) {
  const require = createRequire(join(runtime, 'package.json'))
  const pictures = new Map()
  let closed = false
  // The page only sees that there is no picture; the reason goes to the Host log, without the signed address.
  const report = (key, error) => log('[account-avatars] %s picture unavailable: %s', key, typeof error.code === 'string' ? error.code : error.message)

  // Validate the actual socket lookup, including every address Node may race or retry.
  function lookupPublic(hostname, options, done) {
    resolve(hostname, { all: true }, (error, addresses) => {
      if (error || !addresses.length || !addresses.every(publicAddress)) return done(Error('Unavailable avatar address'))
      if (options.all) done(null, addresses)
      else done(null, addresses[0].address, addresses[0].family)
    })
  }

  async function load(entry) {
    const signal = AbortSignal.any([entry.controller.signal, AbortSignal.timeout(8000)])
    const response = await new Promise((accept, reject) => {
      request(entry.url, { agent: false, lookup: lookupPublic, signal }, accept).once('error', reject)
    })
    try {
      return await readImage(response, require)
    } finally {
      response.destroy()
    }
  }

  function forget(key) {
    pictures.get(key)?.controller.abort()
    pictures.delete(key)
  }

  function register(key, owner, raw) {
    const url = pictureUrl(raw)
    if (raw && !url) report(key, Error('address refused'))
    const previous = pictures.get(key)
    if (previous && previous.owner === owner && previous.url.href === url?.href) return previous.ticket
    forget(key)
    if (closed || !url) return null
    const ticket = randomUUID()
    pictures.set(key, { key, owner, url, ticket, controller: new AbortController() })
    return ticket
  }

  function session(value) {
    const { account, status } = value
    if (status !== 'signed-in' && status !== 'signed-out') return value
    const avatar = register('vora', account?.id, status === 'signed-in' && account?.avatar)
    return account ? { ...value, account: { ...account, avatar } } : value
  }

  return {
    present(operation, result) {
      if (operation === 'dsh-vora/session/get') return session(result)
      if (operation.startsWith('account/session/') && result.ok && result.value?.status) {
        return { ...result, value: session(result.value) }
      }
      if (operation === 'preferences/deepseek/details') {
        const { profile } = result
        if (profile && typeof profile === 'object') {
          const avatarUrl = register('deepseek', profile.id || profile.contact || profile.name, profile.avatarUrl)
          return { ...result, profile: { ...profile, avatarUrl } }
        }
      }
      if (operation === 'preferences/deepseek/sign-out' ||
          (operation === 'preferences/models' && !['signed-in', 'credential-stored'].includes(result.status))) forget('deepseek')
      return result
    },
    signedOut() { forget('deepseek') },
    async read(ticket, signal) {
      const entry = [...pictures.values()].find(item => item.ticket === ticket)
      if (!entry || signal?.aborted) return null
      // The sidebar and settings share the transfer. Cancel it only on account change or Host close.
      entry.image ??= load(entry).catch(error => {
        if (!entry.controller.signal.aborted) report(entry.key, error)
        return null
      })
      const image = await entry.image
      if (!image && entry === pictures.get(entry.key)) forget(entry.key)
      return signal?.aborted || entry.controller.signal.aborted ? null : image
    },
    close() {
      closed = true
      for (const key of pictures.keys()) forget(key)
    },
  }
}
