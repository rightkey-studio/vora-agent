/** What the side rail and the voice settings tell of the models that are downloaded in the background. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

const INPUT = 240_000_000, MESSAGE = 874_000_000

async function page(t) {
  const built = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { Fetching } from './Fetching.jsx'
      import { Voice } from './index.jsx'
      import { VoiceModel } from './ModelDialog.jsx'
      import { recognizer } from './model.mjs'
      window.ask = () => recognizer.ask()
      createRoot(document.getElementById('root')).render(<UIProvider><nav><Fetching lang="zh" open={() => window.opened++} /></nav><main><Voice lang="zh" /></main><VoiceModel lang="zh" railed /></UIProvider>)` },
    bundle: true, format: 'iife', platform: 'browser', jsx: 'automatic', write: false, outdir: 'out',
    loader: { '.css': 'empty', '.mp3': 'empty', '.m4a': 'empty', '.wav': 'empty' },
  })
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://vora.test/', runScripts: 'outside-only', pretendToBeVisual: true })
  t.after(() => window.close())
  const asked = [], heard = [], models = { 'voice.model': { phase: 'missing', loaded: 0, total: INPUT }, 'voice.speech': { phase: 'missing', loaded: 0, total: MESSAGE } }
  Object.assign(window, { opened: 0, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    vora: { subscribe(listener) { heard.push(listener); return () => {} }, async request(op, payload) {
      if (op.startsWith('voice/model') || op.startsWith('voice/speech')) { asked.push([op, { ...payload }]); return models[op.startsWith('voice/model') ? 'voice.model' : 'voice.speech'] }
      if (op === 'voice/get') return { configured: false }
      throw Object.assign(new Error(op), { code: 'request-failed' })
    } } })
  Object.defineProperty(window.navigator, 'mediaDevices', { value: { enumerateDevices: async () => [], addEventListener() {}, removeEventListener() {} } })
  window.console.error = () => {}
  window.eval(built.outputFiles.find(file => file.path.endsWith('.js')).text)
  await delay(60)
  const { document } = window
  return {
    window, document, asked,
    rail: () => document.querySelector('nav').textContent, row: id => document.getElementById(id),
    press: async (root, name) => { [...root.querySelectorAll('button')].find(node => node.textContent === name).click(); await delay(40) },
    async become(type, next) { models[type] = { ...models[type], reason: undefined, ...next }; for (const listener of heard) listener({ type, model: models[type] }); await delay(40) },
  }
}

test('the side rail tells of a download from its start to its end, and the settings of each model', { timeout: 20_000 }, async t => {
  const { window, document, asked, rail, row, press, become } = await page(t)
  assert.equal(rail(), '', 'nothing is told while nothing is downloaded')
  await become('voice.speech', { phase: 'queued' })
  await become('voice.model', { phase: 'downloading', loaded: 111_400_000 })
  assert.equal(rail(), '后台下载语音模型10%', 'both together')
  assert.match(row('voice-model').textContent, /111 MB \/ 240 MB取消下载$/u)
  assert.equal(row('voice-model').querySelector('[role=progressbar]').getAttribute('aria-valuenow'), '111400000')
  assert.match(row('voice-speech').textContent, /排队中，共 874 MB取消下载$/u)
  assert.equal(row('voice-speech').querySelector('[role=progressbar]'), null)
  document.querySelector('nav button').click()
  assert.equal(window.opened, 1)

  await become('voice.model', { phase: 'waiting' })
  assert.equal(rail(), '等待网络恢复10%')
  assert.match(row('voice-model').textContent, /网络断开，恢复后自动继续/u)

  await become('voice.model', { phase: 'ready', loaded: INPUT })
  assert.equal(rail(), '语音输入可以用了')
  assert.doesNotMatch(document.body.textContent.replace(rail(), ''), /语音输入可以用了/u, 'it is told once')
  await become('voice.speech', { phase: 'downloading', loaded: 0 })
  await delay(3600)
  assert.equal(rail(), '后台下载语音模型21%', 'the share does not go back')

  await become('voice.speech', { phase: 'missing', loaded: 5_000_000, reason: 'unavailable' })
  assert.equal(rail(), '语音消息下载失败重试')
  assert.match(row('voice-speech').textContent, /下载来源暂时不可用，请稍后重试取消下载重试$/u)
  await press(document.querySelector('nav'), '重试')
  assert.deepEqual(asked.at(-1), ['voice/speech/download', { first: true }])
  await become('voice.model', { phase: 'missing', loaded: 0, reason: 'unavailable' })
  assert.equal(rail(), '语音模型下载失败重试')
  await press(document.querySelector('nav'), '重试')
  assert.deepEqual(asked.slice(-2).map(([op]) => op), ['voice/speech/download', 'voice/model/download'], 'both, and voice input before the other')
  await become('voice.model', { phase: 'missing', loaded: 0 })
  await press(row('voice-speech'), '取消下载')
  assert.equal(asked.at(-1)[0], 'voice/speech/remove')
  await become('voice.speech', { phase: 'missing', loaded: 0 })
  await delay(300)
  assert.equal(rail(), '')
})

test('whoever waits in the dialog is told there, not a second time in the side rail', { timeout: 20_000 }, async t => {
  const { window, document, rail, become } = await page(t)
  window.ask()
  await become('voice.model', { phase: 'downloading', loaded: 0 })
  await become('voice.model', { phase: 'ready', loaded: INPUT })
  await delay(300)
  assert.equal(rail(), '')
  assert.match(document.body.textContent, /语音输入可以用了/u)
})
