// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import net from 'node:net'
import { addAbortListener } from 'node:events'
import { Agent, ProxyAgent, fetch as undiciFetch } from 'undici'
import { config } from '../config.js'
import { current } from '../runtime.js'
import { assertPublicUrl, guardedLookup } from './url.js'
let proxyAgent = null
let proxyUrl = ''
let directAgent = null
function proxied(url, route) {
  if (route !== 'egress' || !config.egressProxyUrl) return false
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  return net.isIP(host) === 0 && !host.endsWith('.cn') && !host.endsWith('.local')
}
function dispatcherFor(viaProxy) {
  if (viaProxy) {
    if (proxyUrl !== config.egressProxyUrl) {
      void proxyAgent?.close()
      proxyUrl = config.egressProxyUrl
      proxyAgent = new ProxyAgent(proxyUrl)
    }
    return proxyAgent
  }
  if (config.allowPrivateNetworkFetch) return void 0
  directAgent ??= new Agent({ connect: { lookup: guardedLookup } })
  return directAgent
}
const DEFAULT_UA = 'DSHNews/1.0 (AIHOT-derived personal reader)'
async function guardedFetch(input, opts = {}) {
  const signal = AbortSignal.any([current().signal, AbortSignal.timeout(opts.timeoutMs ?? 2e4)])
  const route = opts.route ?? 'egress'
  const check = (target) =>
    withinDeadline(
      assertPublicUrl(target, config.allowPrivateNetworkFetch, proxied(new URL(target), route)),
      signal,
    )
  let url = await check(input)
  if (url.username || url.password) throw new Error('采集 URL 不能含凭据')
  const initialOrigin = url.origin
  const maxRedirects = opts.maxRedirects ?? 5
  const maxBytes = opts.maxBytes ?? 8 * 1024 * 1024
  for (let hop = 0; ; hop++) {
    const res = await undiciFetch(url, {
      method: opts.method ?? 'GET',
      headers: {
        'user-agent': DEFAULT_UA,
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
        ...(opts.headers ?? {}),
      },
      body: opts.body,
      redirect: 'manual',
      dispatcher: dispatcherFor(proxied(url, route)),
      signal,
    })
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      await res.body?.cancel()
      if (hop >= maxRedirects) throw new Error(`Too many redirects for ${input}`)
      const target = await check(new URL(res.headers.get('location'), url).toString())
      if (
        target.username ||
        target.password ||
        (target.origin !== initialOrigin &&
          (opts.method === 'POST' ||
            Object.keys(opts.headers ?? {}).some((k) => /authorization|cookie|token|key/i.test(k))))
      )
        throw new Error('拒绝跨站凭据重定向')
      url = target
      continue
    }
    const chunks = []
    let size = 0
    if (res.body) {
      for await (const chunk of res.body) {
        size += chunk.byteLength
        if (size > maxBytes) throw new Error(`Response too large from ${url.hostname}`)
        chunks.push(Buffer.from(chunk))
      }
    }
    const body = Buffer.concat(chunks)
    return {
      status: res.status,
      url: url.toString(),
      headers: res.headers,
      body,
      text: () => decodeBody(body, res.headers.get('content-type')),
    }
  }
}
async function withinDeadline(work, signal) {
  signal.throwIfAborted()
  let subscription
  try {
    return await Promise.race([
      work,
      new Promise((_resolve, reject) => {
        subscription = addAbortListener(signal, () => reject(signal.reason))
      }),
    ])
  } finally {
    subscription?.[Symbol.dispose]()
  }
}
function decodeBody(body, contentType) {
  const m = /charset=([\w-]+)/i.exec(contentType ?? '')
  let charset = m?.[1]?.toLowerCase() ?? 'utf-8'
  if (!m) {
    const head = body.subarray(0, 2048).toString('latin1')
    const meta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head) ?? /encoding=["']([\w-]+)["']/i.exec(head)
    if (meta) charset = meta[1].toLowerCase()
  }
  let text
  try {
    text = new TextDecoder(charset === 'gb2312' ? 'gbk' : charset).decode(body)
  } catch {
    text = body.toString('utf8')
  }
  return text.replace(/\uFFFD+/g, '�')
}
async function closeHttp() {
  await Promise.allSettled([proxyAgent?.close(), directAgent?.close()])
  proxyAgent = null
  directAgent = null
  proxyUrl = ''
}
export { DEFAULT_UA, closeHttp, guardedFetch }
