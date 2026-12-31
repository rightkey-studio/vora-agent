/** The installer owns the plan across windows. Only user edits write through this hook. */
import { useEffect, useRef, useState } from 'react'
import { call, isAbort } from './api.mjs'

export const installing = env => ['running', 'failed', 'paused'].includes(env?.status)
export const pending = env => env.tasks.filter(task => task.state !== 'done')
export const selected = env => env.ids.filter(id => !env.items[id].installed && !env.items[id].manual)
export const modelsOf = (env, engine) => Object.keys(env.items).filter(id => env.items[id].engine === engine)
export const bytesOf = (env, ids) => ids.reduce((size, id) => size + env.items[id].bytes, 0)
export const gb = bytes => bytes < 1e9 ? Math.ceil(bytes / 1e6) + ' MB' : +(bytes / 1e9).toFixed(1) + ' GB'
export const notes = {
  comfy: '生成图片', tela: '生成视频，要配 MiniMax-H3', krea2_turbo: '默认模型', z_image_turbo: '图里要写中文时用',
  upscale: '图片放大', minimax_h3: '图生视频，带声音',
}

/** An engine suggests the first model in the dialog's scope. Unchecking the model keeps the engine selected. */
export function pick(env, ids, on, scope) {
  const next = new Set(selected(env))
  for (const id of ids) {
    const { manual, installed, engine } = env.items[id]
    if (manual || installed) continue
    if (on) {
      next.add(id)
      if (engine) {
        if (!env.items[engine].installed) next.add(engine)
      } else {
        const models = modelsOf(env, id).filter(key => !env.items[key].manual && (!scope || scope.includes(key)))
        if (models.length && !models.some(key => next.has(key) || env.items[key].installed)) next.add(models[0])
      }
    } else {
      next.delete(id)
      for (const model of modelsOf(env, id)) next.delete(model)
    }
  }
  return [...next]
}

export function progress(task) {
  const { bytes, done, state } = task
  const part = bytes ? Math.min(done / bytes, 1) : null
  const steps = { waiting: '等待安装', verifying: '正在校验', extracting: '正在解压', starting: '正在启动', done: '已装好', paused: '已暂停', failed: '安装停住了' }
  return { words: task.error || steps[state] || '正在下载 ' + gb(done) + ' / ' + gb(bytes),
    part: ['downloading', 'paused'].includes(state) ? part : null }
}

export function space(env) {
  const short = env.peak - env.free
  const tight = short > 0 || env.remaining < 20e9
  const words = short > 0 ? '还差 ' + gb(short) : env.peak ? '装完剩 ' + gb(env.remaining) : '剩 ' + gb(env.free)
  const other = tight && env.drives.find(drive => drive.free >= env.peak && drive.free > env.free &&
    drive.directory[0] !== env.destination[0])
  return { words, tight, other }
}

/**
 * @param {boolean} visible Read the shared installation record.
 * @param {string} [batch] A conversation receipt watches only its own batch and never launches an engine.
 */
export function useEnvironment(visible, batch) {
  const [env, set] = useState(null), [error, fail] = useState(''), [busy, mark] = useState(false)
  const [unavailable, report] = useState('')
  const writing = useRef(false), sequence = useRef(0)
  useEffect(() => {
    if (!visible) return
    let timer
    const abort = new AbortController()
    async function poll() {
      const version = sequence.current
      let wait = 2500
      try {
        const value = await call('environment/get', {}, abort.signal)
        if (value.status === 'running' || value.comfy === 'starting' || value.runtime?.state !== 'ready') wait = 650
        if (batch && (value.batch !== batch || !installing(value))) wait = 0
        if (version === sequence.current) { set(value); report('') }
      } catch (e) {
        if (!isAbort(e)) report(e.message)
      } finally {
        if (wait && !abort.signal.aborted) timer = setTimeout(poll, wait)
      }
    }
    void poll()
    const version = sequence.current
    if (!batch) void call('environment/refresh', {}, abort.signal).then(value => {
      if (version === sequence.current) { sequence.current++; set(value) }
    }).catch(e => { if (!isAbort(e)) report(e.message) })
    return () => { abort.abort(); clearTimeout(timer) }
  }, [visible, batch])
  async function change(action, payload) {
    if (writing.current) return
    writing.current = true
    mark(true)
    try {
      const value = await call('environment/' + action, payload)
      sequence.current++
      set(value)
      report('')
      fail('')
      return value
    } catch (e) {
      fail(e.message)
    } finally {
      mark(false)
      writing.current = false
    }
  }
  return { env, busy, error: error || unavailable, change }
}
