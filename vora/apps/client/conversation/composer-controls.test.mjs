/** The effort slider beside the model, and the microphone of the composer, in a page of their own. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

async function page(t, contents, setUp = () => {}) {
  const built = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { PortalContainer, TooltipProvider } from '../../../packages/partners/ui/controls.js'
      ${contents}` },
    bundle: true, format: 'iife', platform: 'browser', jsx: 'automatic', write: false, outdir: 'out',
    loader: { '.css': 'empty', '.png': 'empty', '.webp': 'empty', '.svg': 'text', '.ttf': 'empty', '.woff2': 'empty' },
  })
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://vora.test/', runScripts: 'outside-only', pretendToBeVisual: true })
  t.after(() => window.close())
  window.ResizeObserver = window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.HTMLElement.prototype.setPointerCapture = () => {}
  window.HTMLElement.prototype.scrollIntoView = () => {}
  window.HTMLElement.prototype.getAnimations = () => []
  window.HTMLCanvasElement.prototype.getContext = () => null
  setUp(window)
  window.eval(built.outputFiles.find(file => file.path.endsWith('.js')).text)
  await delay(60)
  return window
}

test('the effort is a control of its own: one change once the slider rests, and the default by naming none', { timeout: 20_000 }, async t => {
  const sent = []
  const window = await page(t, `
    import { ModelControls } from '../../../packages/partners/ui/composer-tools.js'
    createRoot(document.getElementById('root')).render(<PortalContainer.Provider value={document.body}><TooltipProvider><div className="pc-composer"><ModelControls call={window.call} chatId="c" onNotice={text => { throw Error(text) }} /></div></TooltipProvider></PortalContainer.Provider>)
  `, window => {
    const route = { engine: 'codex', provider: 'p', model: 'm' }
    window.call = async (op, payload) => {
      if (op === 'partners/model') return { engine: 'codex', pending: false, route, picks: { favorites: [], recent: [] }, catalog: { failures: [], sources: [{ id: 'p', name: 'P', engine: 'codex', models: [{ id: 'm', name: 'M' }] }] }, permissionModes: { current: 'ask', options: [] } }
      if (op === 'partners/model/describe') return { efforts: ['low', 'medium', 'high', 'xhigh'].map(id => ({ id, name: id })), defaultEffort: 'medium' }
      assert.equal(op, 'partners/model/set')
      sent.push({ ...payload })
      return { engine: 'codex', pending: false, route: { engine: payload.engine, provider: payload.provider, model: payload.model, ...(payload.reasoningEffort ? { reasoningEffort: payload.reasoningEffort } : {}) } }
    }
  })
  const { document } = window, trigger = document.querySelector('.pc-effort-trigger')
  assert.equal(document.querySelector('.pc-model-trigger').getAttribute('aria-label'), '模型：M')
  assert.equal(trigger.textContent, 'medium')
  trigger.click()
  await delay(60)
  const slider = document.querySelector('.pc-effort input[type=range]')
  const press = async key => { slider.focus(); slider.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); await delay(30) }
  assert.equal(slider.getAttribute('aria-valuetext'), 'medium')
  await press('ArrowRight')
  await press('ArrowRight')
  assert.deepEqual([trigger.textContent, trigger.hasAttribute('data-most'), sent.length], ['xhigh', true, 0])
  await delay(500)
  assert.deepEqual(sent, [{ chatId: 'c', engine: 'codex', provider: 'p', model: 'm', reasoningEffort: 'xhigh' }])
  await press('ArrowLeft')
  await press('ArrowLeft')
  await delay(500)
  assert.deepEqual(sent[1], { chatId: 'c', engine: 'codex', provider: 'p', model: 'm' })
  assert.deepEqual([trigger.textContent, trigger.hasAttribute('data-most')], ['medium', false])
  await press('ArrowRight')
  await press('ArrowLeft')
  await delay(500)
  assert.equal(sent.length, 2)
})

test('the microphone listens from one click to the next, writes at the caret, and Escape drops what was said', { timeout: 20_000 }, async t => {
  const window = await page(t, `
    import { VoiceButton } from './VoiceButton.jsx'
    import { VoiceKey } from '../voice/KeyDialog.jsx'
    window.told = []; window.ears = []
    const source = hear => { const ear = { hear, finished: 0, cancelled: 0, level: () => .5, finish: () => { ear.finished++ }, cancel: () => { ear.cancelled++ } }; window.ears.push(ear); return ear }
    function App() { const input = React.useRef(null), [text, setText] = React.useState('早安。再见。'); return <><textarea ref={input} value={text} onChange={event => setText(event.target.value)} /><VoiceButton lang="zh" notify={text => window.told.push(text)} input={input} source={source} /><VoiceKey lang="zh" /></> }
    createRoot(document.getElementById('root')).render(<TooltipProvider><App /></TooltipProvider>)
  `)
  const { document } = window, button = document.getElementById('voice-input'), field = document.querySelector('textarea')
  const click = async () => { button.focus(); button.click(); await delay(30) }
  const hear = async news => { window.ears.at(-1).hear(news); await delay(30) }
  const state = () => [button.getAttribute('aria-label'), document.querySelector('.pc-voice-wave')?.tagName, document.activeElement.tagName]
  await click()
  assert.deepEqual(state(), ['语音输入', undefined, 'TEXTAREA'], 'nothing shows before the microphone is open')
  await hear({ state: 'listening' })
  assert.deepEqual([...state(), button.getAttribute('aria-pressed')], ['结束语音输入', 'CANVAS', 'TEXTAREA', 'true'])
  let passed = false
  window.addEventListener('keydown', () => { passed = true })
  document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  await delay(30)
  assert.deepEqual([...state(), passed, window.ears[0].cancelled], ['语音输入', undefined, 'TEXTAREA', false, 1])
  await click()
  await hear({ state: 'listening' })
  await click()
  assert.equal(window.ears[1].finished, 1)
  await hear({ state: 'writing' })
  assert.deepEqual([...state(), button.getAttribute('aria-busy')], ['正在转写', 'SPAN', 'TEXTAREA', 'true'])
  field.setSelectionRange(3, 3)
  await hear({ state: 'done', text: '今天天气不错。' })
  assert.deepEqual([field.value, field.selectionStart, ...state(), window.told.length], ['早安。今天天气不错。再见。', 10, '语音输入', undefined, 'TEXTAREA', 0])
  await click()
  await hear({ state: 'failed', reason: 'microphone-denied' })
  assert.deepEqual([field.value, ...window.told], ['早安。今天天气不错。再见。', '没有麦克风权限，请在系统的隐私设置里允许'])
  await click()
  await hear({ state: 'failed', reason: 'voice-key-missing' })
  assert.equal(document.querySelector('.voice-key h2').textContent, 'MOSS 密钥')
  assert.equal(window.told.length, 1, 'the dialog says it all')
})

test('words heard so far show in the field without being in the draft, which cannot change or be sent meanwhile', { timeout: 20_000 }, async t => {
  const window = await page(t, `
    import { VoiceButton } from './VoiceButton.jsx'
    import { Composer } from '../../../packages/ui/index.jsx'
    window.told = []; window.ears = []; window.sent = []
    const source = hear => { const ear = { hear, finished: 0, cancelled: 0, level: () => .5, finish: () => { ear.finished++ }, cancel: () => { ear.cancelled++ } }; window.ears.push(ear); return ear }
    function App() {
      const input = React.useRef(null), [text, setText] = React.useState('早安。再见。'), [chat, setChat] = React.useState('one')
      Object.assign(window, { setChat, draft: text })
      return <Composer ref={input} value={text} onChange={setText} onSend={() => window.sent.push(text)} sendLabel="发送" onPaste={() => { throw Error('pasted') }} suggestion={['接着说']} onTakeSuggestion={() => { throw Error('taken') }}>
        <VoiceButton key={chat} lang="zh" notify={text => window.told.push(text)} input={input} source={source} /></Composer>
    }
    createRoot(document.getElementById('root')).render(<TooltipProvider><App /></TooltipProvider>)
  `)
  const { document } = window, button = () => document.getElementById('voice-input'), field = document.querySelector('textarea'), send = document.querySelector('.pc-composer-main')
  const hear = async news => { window.ears.at(-1).hear(news); await delay(30) }
  const key = async name => { field.focus(); field.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); await delay(30) }
  const start = async () => { button().click(); await delay(30); await hear({ state: 'listening' }) }
  const shown = () => document.querySelector('.pc-composer-heard')
  field.setSelectionRange(3, 3)
  await start()
  assert.deepEqual([shown(), field.readOnly, send.disabled, document.querySelector('.pc-composer-suggestion')], [null, true, true, null])
  await hear({ state: 'heard', text: '今天天' })
  await hear({ state: 'heard', text: '今天天气' })
  assert.deepEqual([shown().textContent, shown().querySelector('span').textContent, window.draft, field.value], ['早安。今天天气再见。', '今天天气', '早安。再见。', '早安。再见。'])
  field.dispatchEvent(new window.Event('paste', { bubbles: true, cancelable: true }))
  await key('Tab')
  await key('Enter')
  assert.deepEqual([window.ears[0].finished, [...window.sent]], [1, []], 'Enter ends the voice and sends nothing')
  await hear({ state: 'writing' })
  assert.equal(shown().textContent, '早安。今天天气再见。', 'it stays until the final words are there')
  await key('Enter')
  assert.deepEqual([...window.sent], [])
  await hear({ state: 'done', text: '今天天气不错。' })
  assert.deepEqual([shown(), window.draft, field.readOnly, send.disabled, [...window.sent]], [null, '早安。今天天气不错。再见。', false, false, []])
  await key('Enter')
  assert.deepEqual([...window.sent], ['早安。今天天气不错。再见。'])

  await start()
  await hear({ state: 'heard', text: '不要了' })
  await key('Escape')
  assert.deepEqual([shown(), window.draft, field.readOnly, window.ears[1].cancelled], [null, '早安。今天天气不错。再见。', false, 1])

  await start()
  await hear({ state: 'heard', text: '说到一半' })
  window.setChat('two')
  await delay(30)
  assert.deepEqual([shown(), window.draft, field.readOnly, window.ears[2].cancelled, button().getAttribute('aria-pressed')], [null, '早安。今天天气不错。再见。', false, 1, 'false'])

  field.setSelectionRange(field.value.length, field.value.length)
  await start()
  await hear({ state: 'heard', text: '留下来' })
  await hear({ state: 'failed', reason: 'voice-stopped' })
  assert.deepEqual([window.draft, [...window.told]], ['早安。今天天气不错。再见。留下来', ['语音识别中断了，请重试']], 'what was heard before it broke down is kept')
})

test('the model is offered where it is missing, fetched only when asked for, and its end is told without the dialog', { timeout: 20_000 }, async t => {
  const TOTAL = 239_549_735, asked = []
  const window = await page(t, `
    import { VoiceButton } from './VoiceButton.jsx'
    import { VoiceModel } from '../voice/ModelDialog.jsx'
    import { UIProvider } from '../../../packages/ui/index.jsx'
    function App() { const input = React.useRef(null); return <><textarea ref={input} /><VoiceButton lang="zh" notify={text => { throw Error(text) }} input={input} /><VoiceModel lang="zh" /></> }
    createRoot(document.getElementById('root')).render(<UIProvider><TooltipProvider><App /></TooltipProvider></UIProvider>)
  `, window => {
    let model = { phase: 'missing', loaded: 0, total: TOTAL }, hear
    window.vora = { subscribe(listener) { hear = listener; return () => {} }, async request(op) {
      asked.push(op)
      if (op === 'voice/model/download') model = { phase: 'downloading', loaded: 0, total: TOTAL }
      if (op === 'voice/model/remove') model = { phase: 'missing', loaded: 0, total: TOTAL }
      return model
    } }
    window.become = async next => { model = { total: TOTAL, loaded: 0, ...next }; hear({ type: 'voice.model', model }); await delay(40) }
  })
  const { document } = window, dialog = () => document.querySelector('.voice-model'), said = () => dialog().querySelector('small')?.textContent, main = () => dialog().querySelector('footer button').textContent
  const press = async element => { element.click(); await delay(50) }
  const open = () => press(document.getElementById('voice-input'))
  await open()
  assert.match(dialog().textContent, /下载语音识别模型.*约 240 MB，只需下载一次。.*声音不上传。下载$/u)
  assert.ok(!asked.includes('voice/model/download'))
  await press(document.getElementById('voice-model-download'))
  await window.become({ phase: 'downloading', loaded: 96_200_000 })
  assert.deepEqual([said(), main(), dialog().querySelector('[role=progressbar]').getAttribute('aria-valuenow')], ['96 MB / 240 MB', '取消下载', '96200000'])
  for (const [state, text, button] of [
    [{ phase: 'checking', loaded: TOTAL }, '正在校验', '取消下载'],
    [{ phase: 'missing', loaded: 96_200_000 }, '上次下载到 96 MB', '继续'],
    [{ phase: 'queued' }, '排队中，共 240 MB', '取消下载'],
    [{ phase: 'waiting', loaded: 96_200_000 }, '网络断开，恢复后自动继续', '取消下载'],
    [{ phase: 'missing', reason: 'unavailable' }, '下载来源暂时不可用，请稍后重试', '重试'],
    [{ phase: 'missing', reason: 'corrupt' }, '文件不完整，已删除', '重新下载'],
    [{ phase: 'missing', reason: 'disk', short: 160_000_000 }, '磁盘空间不足，还需要 160 MB', '重试'],
  ]) {
    await window.become(state)
    assert.deepEqual([said(), main()], [text, button])
  }
  await window.become({ phase: 'downloading', loaded: 5_000_000 })
  await press(document.getElementById('voice-model-cancel'))
  assert.deepEqual([dialog(), asked.at(-1)], [null, 'voice/model/remove'])
  await open()
  await press(document.getElementById('voice-model-download'))
  await press(dialog().querySelector('header button'))
  assert.equal(dialog(), null)
  await window.become({ phase: 'ready', loaded: TOTAL })
  assert.match(document.body.textContent, /语音输入可以用了/)
  assert.equal(asked.some(op => op.startsWith('voice/dictation')), false, 'it does not start listening by itself')
})

test('several suggestions are written one after the other, and Tab takes the one that stands there', { timeout: 20_000 }, async t => {
  const window = await page(t, `
    import { Composer } from '../../../packages/ui/index.jsx'
    window.taken = []
    function App() {
      const [lines, setLines] = React.useState(['演戏', '拉群'])
      Object.assign(window, { setLines })
      return <Composer value="" onChange={() => {}} onSend={() => {}} sendLabel="发送" placeholder="发消息" suggestion={lines} onTakeSuggestion={words => window.taken.push(words)} />
    }
    createRoot(document.getElementById('root')).render(<TooltipProvider><App /></TooltipProvider>)
  `)
  const { document } = window, field = document.querySelector('textarea')
  const shown = () => document.querySelector('.pc-composer-suggestion > span')?.textContent
  const until = async check => { for (let left = 500; !check(); left--) { assert.ok(left, `it stands at ${shown()}`); await delay(10) } }
  const tab = () => field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
  await until(() => shown() === '演')
  tab()
  await until(() => shown() === '拉')
  assert.equal(field.getAttribute('aria-description'), '拉群 (Tab)')
  tab()
  assert.deepEqual([...window.taken], ['演戏', '拉群'], 'whole, however much of it is written')
  window.setLines(['只有一条'])
  await until(() => shown() === '只有一条')
  window.setLines([])
  await until(() => shown() === undefined && field.placeholder === '发消息')
})

test('models that could not be read are told of in words, and not at all when the app called it off by quitting', { timeout: 20_000 }, async t => {
  const told = async error => (await page(t, `
    import { ModelControls } from '../../../packages/partners/ui/composer-tools.js'
    window.told = []
    createRoot(document.getElementById('root')).render(<PortalContainer.Provider value={document.body}><TooltipProvider><ModelControls unavailable={() => null} call={window.call} chatId="c" onNotice={text => window.told.push(text)} /></TooltipProvider></PortalContainer.Provider>)
  `, window => { window.call = () => Promise.reject(error) })).told.join()
  assert.equal(await told({ code: 'cancelled', message: 'cancelled' }), '')
  assert.equal(await told({ code: 'host-closed', message: 'host-closed' }), '读取模型失败，请重试')
  assert.equal(await told({ code: 'x', message: '没有登录' }), '读取模型失败：没有登录')
})
