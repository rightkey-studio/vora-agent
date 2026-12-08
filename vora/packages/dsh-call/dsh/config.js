import { PLUGINS_ROOT } from './paths.js'
import { readFile, writeFile, rename, lstat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { resolveVoiceSettings, voiceFields } from './voice-settings.js'
import { prepareWakeConfig } from './wake-keywords.js'
import { localSpeechResources } from './local-runtime.js'
import { voiceRules } from './prompt-rules.js'

export const ROOT = join(PLUGINS_ROOT, 'dsh-call')
export const CONFIG_FILE = join(PLUGINS_ROOT, 'config.json')

function sameOriginRequest(req, port) {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return false
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`])
  if (!hosts.has(req.headers.host) || req.headers.origin !== 'http://' + req.headers.host) return false
  return !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin'
}

export async function readSettings(file = CONFIG_FILE, patch = {}, { allowUnconfigured = false } = {}) {
  const info = await lstat(file).catch((error) => { if (error.code !== 'ENOENT') throw error })
  if (!info && !allowUnconfigured) throw new Error('请在 HiEva 设置中配置 DSH Call')
  if (info && (!info.isFile() || info.isSymbolicLink())) throw new Error('DSH Call 配置必须是普通文件')
  let document = {}
  if (info) {
    try { document = JSON.parse(await readFile(file, 'utf8')) } catch { throw new Error('DSH Call 配置文件不是有效 JSON') }
  }
  const settings = { ...document?.['dsh-call'], ...patch }
  const resolved = resolveVoiceSettings(settings)
  const mossApiKey = settings.mossApiKey ?? ''
  if (typeof mossApiKey !== 'string' || mossApiKey.length > 512) throw new Error('MOSS API Key 格式无效')
  if (resolved.voiceRoute === 'moss' && !mossApiKey.trim() && !allowUnconfigured) throw new Error('请在 HiEva 设置中配置 MOSS API Key')
  voiceRules(resolved)
  if (resolved.voiceRoute === 'local' && !allowUnconfigured) await localSpeechResources()
  if (resolved.wakeWords) prepareWakeConfig(resolved)
  return { mossApiKey: mossApiKey.trim(), ...resolved }
}

// The cloud route was Doubao before MOSS-Live replaced it; a stored choice of the old
// route is rewritten once so the settings page and the Host agree on what is selected.
export async function migrateVoiceRoute(file = CONFIG_FILE) {
  const info = await lstat(file).catch((error) => { if (error.code !== 'ENOENT') throw error })
  if (!info?.isFile() || info.isSymbolicLink()) return false
  const document = JSON.parse(await readFile(file, 'utf8'))
  if (document?.['dsh-call']?.voiceRoute !== 'doubao') return false
  document['dsh-call'].voiceRoute = 'moss'
  const staging = `${file}.${randomUUID()}.tmp`
  await writeFile(staging, JSON.stringify(document, null, 2) + '\n', { mode: info.mode & 0o777, flag: 'wx' })
  await rename(staging, file)
  return true
}

export function settingsValidator(port, resolve = patch => readSettings(undefined, patch, { allowUnconfigured: true }), authenticated = () => false) {
  const keys = new Set([...voiceFields.map(field => field.key), 'mossApiKey'])
  return async (req, res) => {
    const reply = (status, body) => res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body))
    if (req.method !== 'POST') return reply(405, { error: '仅接受 POST 请求' })
    // Desktop removes Origin while forwarding its authenticated application requests.
    const desktopRequest = req.headers.origin === undefined
      && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      && [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`].includes(req.headers.host)
      && (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin')
      && authenticated(req)
    if (!sameOriginRequest(req, port) && !desktopRequest) return reply(403, { error: '配置校验仅限本机同源请求' })
    try {
      const chunks = []; let size = 0
      for await (const chunk of req) { size += chunk.length; if (size > 65536) throw new Error('配置内容过长'); chunks.push(chunk) }
      const patch = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some(key => !keys.has(key))) throw new Error('配置字段无效')
      if (patch.characterEnabled !== undefined && typeof patch.characterEnabled !== 'boolean') throw Error('角色显示设置必须是布尔值')
      if (patch.presentationMode !== undefined && !['auto', 'app', 'system'].includes(patch.presentationMode)) throw Error('助手呈现方式无效')
      const config = await resolve(patch)
      if (patch.voiceRoute === 'local' && config?.voiceRoute === 'local') await localSpeechResources()
      reply(200, { ok: true })
    } catch (error) { reply(400, { error: error instanceof SyntaxError ? '配置不是有效 JSON' : error.message }) }
  }
}

export async function readPresentationSettings(file = CONFIG_FILE) {
  const document = await readFile(file, 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return {}; throw error })
  const value = document['dsh-call'] || {}
  return { characterEnabled: value.characterEnabled !== false, presentationMode: ['auto', 'app', 'system'].includes(value.presentationMode) ? value.presentationMode : 'auto' }
}
