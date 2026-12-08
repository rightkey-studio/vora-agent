// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { lookup } from 'node:dns/promises'
import net from 'node:net'
const TRACKING_PARAMS =
  /^(utm_[a-z]+|spm|from|ref|ref_src|ref_url|source|share_source|share_token|fbclid|gclid|igshid|mc_cid|mc_eid|_hsenc|_hsmi|scene|chksm|sessionid|srcid|clicktime|enterid|mkt_tok)$/i
function normalizeUrl(input) {
  let u
  try {
    u = new URL(input.trim())
  } catch {
    return null
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  u.hash = ''
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, '')
  u.protocol = 'https:'
  if (u.port === '443' || u.port === '80') u.port = ''
  if (u.hostname === 'mp.weixin.qq.com') {
    const keep = ['__biz', 'mid', 'idx', 'sn']
    const params = new URLSearchParams()
    for (const k of keep) {
      const v = u.searchParams.get(k)
      if (v) params.set(k, v)
    }
    u.search = params.toString()
  } else {
    for (const key of [...u.searchParams.keys()]) if (TRACKING_PARAMS.test(key)) u.searchParams.delete(key)
    u.searchParams.sort()
  }
  let s = u.toString()
  if (s.endsWith('/') && u.pathname !== '/') s = s.slice(0, -1)
  return s
}
function tweetIdFromUrl(url) {
  try {
    const parsed = new URL(url)
    if (!['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(parsed.hostname.toLowerCase()))
      return null
    return /^\/[^/]+\/status(?:es)?\/(\d+)(?:\/|$)/i.exec(parsed.pathname)?.[1] ?? null
  } catch {
    return null
  }
}
function identityKeyForUrl(url, opts = {}) {
  const tweet = tweetIdFromUrl(url)
  if (tweet) return `x:${tweet}`
  const normalized = normalizeUrl(url)
  if (!normalized) return null
  const fragment = opts.keepFragment ? new URL(url.trim()).hash : ''
  return `url:${normalized}${fragment.length > 1 ? fragment : ''}`
}
function ipv4Blocked(o) {
  const [a, b, c] = o
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 || // this network, private, loopback, multicast and reserved
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) || // IETF protocol assignments, TEST-NET-1
    (a === 192 && b === 88 && c === 99) || // 6to4 relay anycast
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  )
}
function parseIpv4(s) {
  const parts = s.split('.')
  if (parts.length !== 4) return null
  const o = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN))
  return o.every((n) => n >= 0 && n <= 255) ? o : null
}
function ipv6Groups(s) {
  let text = s.toLowerCase().replace(/%.*$/, '')
  const dotted = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text)
  if (dotted) {
    const v4 = parseIpv4(dotted[1])
    if (!v4) return null
    text = `${text.slice(0, -dotted[1].length)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`
  }
  const halves = text.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const missing = 8 - head.length - tail.length
  if ((halves.length === 1 && missing !== 0) || missing < 0) return null
  const groups = [...head, ...Array(missing).fill('0'), ...tail].map((g) =>
    /^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN,
  )
  return groups.length === 8 && groups.every((g) => Number.isFinite(g)) ? groups : null
}
function embeddedIpv4(hi, lo) {
  return [hi >> 8, hi & 255, lo >> 8, lo & 255]
}
function isBlockedAddress(address) {
  const v4 = parseIpv4(address)
  if (v4) return ipv4Blocked(v4)
  const g = ipv6Groups(address)
  if (!g) return true
  const [g0, g1, g2, g3, g4, g5, g6, g7] = g
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0) {
    if (g5 === 65535 || g5 === 0) {
      if (g5 === 0 && g6 === 0 && (g7 === 0 || g7 === 1)) return true
      return ipv4Blocked(embeddedIpv4(g6, g7))
    }
  }
  if (g0 === 100 && g1 === 65435 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0)
    return ipv4Blocked(embeddedIpv4(g6, g7))
  if (g0 === 100 && g1 === 65435 && g2 === 1) return true
  if (g0 === 8194) return ipv4Blocked(embeddedIpv4(g1, g2))
  if (g0 === 8193 && g1 === 0) return true
  if (g0 === 8193 && g1 === 3512) return true
  if (g0 === 256 && g1 === 0 && g2 === 0 && g3 === 0) return true
  if ((g0 & 65024) === 64512) return true
  if ((g0 & 65472) === 65152 || (g0 & 65472) === 65216) return true
  if ((g0 & 65280) === 65280) return true
  return false
}
function ipv4Internal(o) {
  const [a, b] = o
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  )
}
function isInternalAddress(address) {
  const v4 = parseIpv4(address)
  if (v4) return ipv4Internal(v4)
  const g = ipv6Groups(address)
  if (!g) return true
  const [g0, g1, g2, g3, g4, g5, g6, g7] = g
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && (g5 === 0 || g5 === 65535)) {
    if (g5 === 0 && g6 === 0 && (g7 === 0 || g7 === 1)) return true
    return ipv4Internal(embeddedIpv4(g6, g7))
  }
  if (g0 === 100 && g1 === 65435 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0)
    return ipv4Internal(embeddedIpv4(g6, g7))
  if (g0 === 100 && g1 === 65435 && g2 === 1) return true
  if (g0 === 8194) return ipv4Internal(embeddedIpv4(g1, g2))
  return (g0 & 65024) === 64512 || (g0 & 65472) === 65152 || (g0 & 65472) === 65216
}
function blockedHostname(host) {
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  )
}
async function assertPublicUrl(url, allowPrivate = false, proxied = false) {
  const u = new URL(url)
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error(`Blocked protocol ${u.protocol}`)
  if (allowPrivate) return u
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (blockedHostname(host)) throw new Error(`Blocked host ${host}`)
  const literal = net.isIP(host) !== 0
  const addresses = literal ? [{ address: host }] : await lookup(host, { all: true })
  if (addresses.length === 0) throw new Error(`No address for ${host}`)
  const refused = proxied && !literal ? isInternalAddress : isBlockedAddress
  for (const { address } of addresses) {
    if (refused(address)) throw new Error(`Blocked private address for ${host}`)
  }
  return u
}
function guardedLookup(hostname, options, callback) {
  const opts = typeof options === 'number' ? { family: options } : options
  if (blockedHostname(hostname.toLowerCase())) {
    callback(
      Object.assign(new Error(`Blocked host ${hostname}`), { code: 'EBLOCKED' }),
      opts.all ? [] : '',
      0,
    )
    return
  }
  lookup(hostname, { all: true, family: opts.family ?? 0 }).then(
    (list) => {
      const bad = list.find((a) => isBlockedAddress(a.address))
      if (bad || list.length === 0) {
        callback(
          Object.assign(new Error(`Blocked private address for ${hostname}`), { code: 'EBLOCKED' }),
          opts.all ? [] : '',
          0,
        )
        return
      }
      if (opts.all) callback(null, list)
      else callback(null, list[0].address, list[0].family)
    },
    (err) => callback(err, opts.all ? [] : '', 0),
  )
}
export {
  assertPublicUrl,
  guardedLookup,
  identityKeyForUrl,
  isBlockedAddress,
  isInternalAddress,
  normalizeUrl,
  tweetIdFromUrl,
}
