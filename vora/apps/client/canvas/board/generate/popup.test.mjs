/** The cards of the chips hang at the root of the page, on the side with room for them. */
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import test from 'node:test'
import { page } from '../../../conversation/test-page.mjs'

const chip = { top: 350, bottom: 382, left: 500, right: 600, width: 100, height: 32, x: 500, y: 350 }
const open = (t, height, place = chip) => page(t, `
  import { UIProvider } from '../../../packages/ui/index.jsx'
  import { Popup } from '../canvas/board/generate/Popup.jsx'
  createRoot(document.getElementById('root')).render(<UIProvider>
    <div className="board-frame" style={{ overflow: 'hidden' }}><Popup label="Models" face="Model">{close => <button id="choice" onClick={close}>One</button>}</Popup></div>
  </UIProvider>)
`, window => {
  const prototype = window.HTMLElement.prototype
  Object.defineProperty(prototype, 'offsetHeight', { get: () => height })
  Object.defineProperties(window.document.documentElement, { clientWidth: { value: 1024 }, clientHeight: { value: 768 } })
  prototype.getBoundingClientRect = function () { return this.className === 'board-chip' ? place : { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 } }
}).then(async window => {
  window.document.querySelector('.board-chip').click()
  await delay(60)
  return window
})

test('a card is outside everything that could cut it off', async t => {
  const { document } = await open(t, 300)
  const sheet = document.querySelector('.board-sheet')
  assert.ok(sheet)
  assert.equal(sheet.closest('#root'), null)
  assert.equal(sheet.getAttribute('role'), 'dialog')
  assert.equal(sheet.getAttribute('aria-label'), 'Models')
})

test('a card opens upwards, or downwards where only that side has room', async t => {
  assert.equal((await open(t, 300)).document.querySelector('.board-sheet').dataset.side, 'top')
  assert.equal((await open(t, 300, { ...chip, top: 100, bottom: 132, y: 100 })).document.querySelector('.board-sheet').dataset.side, 'bottom')
})

test('Escape and a choice close the card and give the chip its focus back', async t => {
  const window = await open(t, 300)
  const { document } = window
  document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  await delay(60)
  assert.equal(document.querySelector('.board-sheet'), null)
  assert.equal(document.activeElement.className, 'board-chip')
  document.querySelector('.board-chip').click()
  await delay(60)
  document.querySelector('#choice').click()
  await delay(60)
  assert.equal(document.querySelector('.board-sheet'), null)
  assert.equal(document.activeElement.className, 'board-chip')
})
