/** The voice page of a partner: its language, its voice in messages, and the voices of the calls that are read only when asked for. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { page } from '../conversation/test-page.mjs'

const voices = [{ id: 'v1', name: '暖暖', gender: 'female', tags: { zh: ['温柔'], en: ['Gentle'] }, preview: true }]

async function open(t, { lang = 'zh', key = true } = {}) {
  const asked = []
  const window = await page(t, `
    import { VoicePicker } from '../voice/VoicePicker.jsx'
    import { saveKey } from '../voice/key.mjs'
    window.enterKey = () => saveKey('k')
    createRoot(document.getElementById('root')).render(<TooltipProvider><VoicePicker partnerId="p" lang="${lang}" call={window.call} act={window.call} /></TooltipProvider>)
  `, window => {
    let has = key
    const kept = { language: null, speaker: 'serena', voice: null }
    window.call = async (operation, payload) => {
      asked.push([operation, JSON.parse(JSON.stringify(payload))])
      if (operation === 'voice/voices') {
        if (!has) throw Object.assign(Error('no key'), { code: 'voice-key-missing' })
        return payload.keyword === 'x' ? { voices: [], next: null } : { voices, next: null }
      }
      const part = { 'voice/language': 'language', 'voice/speaker': 'speaker', 'voice/partner': 'voice' }[operation.replace(/\/set$/, '')]
      if (operation.endsWith('/set')) kept[part] = payload[part]
      return { [part]: kept[part] }
    }
    window.vora = { request: async operation => { if (operation === 'voice/key') { has = true; return { configured: true } } if (operation === 'voice/model') return { phase: 'ready' }; return {} }, onEvent: () => () => {}, subscribe: () => () => {} }
  })
  await delay(60)
  const { document } = window
  const press = async name => { const button = [...document.querySelectorAll('button')].find(row => (row.getAttribute('aria-label') ?? row.textContent) === name); assert.ok(button, name); button.focus(); button.click(); await delay(60) }
  return { window, document, asked, press, times: () => asked.filter(([operation]) => operation === 'voice/voices').length }
}

test('nothing is read from MOSS until the voices of the calls are asked for, and then once', { timeout: 20_000 }, async t => {
  const { document, asked, press, times } = await open(t)
  assert.equal(times(), 0)
  assert.match(document.body.textContent, /默认音色由 MOSS 决定/)
  await press('选择音色')
  assert.deepEqual([times(), asked.at(-1)[1]], [1, { language: 'zh' }])
  await press('使用 暖暖')
  assert.equal(document.querySelector('.voice-picker'), null)
  assert.deepEqual(asked.at(-1), ['voice/partner/set', { partnerId: 'p', voice: { id: 'v1', name: '暖暖' } }])
  assert.match(document.body.textContent, /暖暖下一通电话开始使用/)
  await press('选择音色')
  assert.equal(times(), 1, 'the list is kept while the app runs')
  await press('使用 默认音色')
  assert.deepEqual(asked.at(-1), ['voice/partner/set', { partnerId: 'p', voice: null }])
})

test('without a key the dialog asks for one, and reads the voices once it is there', { timeout: 20_000 }, async t => {
  const { window, document, press, times } = await open(t, { key: false })
  await press('选择音色')
  assert.match(document.querySelector('.voice-picker [role=alert]').textContent, /还没有填写 MOSS 密钥填写密钥/)
  await window.enterKey()
  await delay(60)
  assert.equal(times(), 2)
  assert.match(document.querySelector('.voice-picker').textContent, /暖暖女声、温柔/)
})

test('in English the page and what tells the voices apart are English', { timeout: 20_000 }, async t => {
  const { document, press } = await open(t, { lang: 'en' })
  await press('Choose voice')
  assert.match(document.querySelector('.voice-picker').textContent, /Default voiceChosen by MOSS.*Female, Gentle/)
  assert.doesNotMatch(document.body.textContent.replaceAll('暖暖', ''), /\p{Script=Han}/u)
})
