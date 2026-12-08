import { haError } from './ha-evidence.js'

export async function haRegistry(settings, types, signal, Socket = globalThis.WebSocket) {
  signal.throwIfAborted()
  const url = new URL('/api/websocket', settings.baseUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new Socket(url)
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(15000)])
  return new Promise((resolve, reject) => {
    let done = false
    const pending = new Map(), values = new Array(types.length)
    const end = error => {
      if (done) return
      done = true
      timeout.removeEventListener('abort', abort)
      socket.close()
      error ? reject(error) : resolve(values)
    }
    const abort = () => end(haError('ha_unreachable', 'HA 注册表查询已取消或超时'))
    timeout.addEventListener('abort', abort, { once: true })
    socket.addEventListener('error', () => end(haError('ha_unreachable', '无法连接 HA 注册表')))
    socket.addEventListener('close', () => { if (!done) end(new Error('HA 注册表连接提前关闭')) })
    socket.addEventListener('message', event => {
      try {
        const value = JSON.parse(event.data)
        if (value.type === 'auth_required') socket.send(JSON.stringify({ type: 'auth', access_token: settings.accessToken }))
        else if (value.type === 'auth_invalid') end(haError('ha_unauthorized', 'HA 注册表访问未授权，请检查现有令牌权限'))
        else if (value.type === 'auth_ok') types.forEach((type, index) => { pending.set(index + 1, index); socket.send(JSON.stringify({ id: index + 1, type })) })
        else if (value.type === 'result' && pending.has(value.id)) {
          if (!value.success || !Array.isArray(value.result)) return end(haError(value.error?.code === 'unauthorized' ? 'ha_unauthorized' : 'ha_contract_changed', 'HA 注册表查询失败或格式不兼容'))
          values[pending.get(value.id)] = value.result; pending.delete(value.id)
          if (!pending.size) end()
        }
      } catch { end(new Error('HA 注册表响应无效')) }
    })
    if (timeout.aborted) abort()
  })
}

export async function readRegistry(settings, signal, transport = haRegistry) {
  const [devices, entities, areas, states] = await transport(settings, ['config/device_registry/list', 'config/entity_registry/list', 'config/area_registry/list', 'get_states'], signal)
  return { devices, entities, areas, states }
}
