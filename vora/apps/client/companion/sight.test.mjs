import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM('<div id="root"></div>')
Object.assign(globalThis, { window, document: window.document })
const { createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { useSight } = await import('./sight.mjs')

test('the desktop is told which chats the user sees, each change once', async () => {
  const told = []
  window.vora = { async request(operation, payload) { told.push([operation, payload.chatIds.join()]) } }
  const Place = ({ chatId, visible }) => { useSight(chatId, visible); return null }
  const root = createRoot(document.getElementById('root'))
  const show = async (...places) => {
    root.render(places.map(([chatId, visible], key) => h(Place, { key, chatId, visible })))
    await delay(20)
    return told.splice(0).map(([operation, ids]) => { assert.equal(operation, 'desktop/companion/sight'); return ids })
  }
  assert.deepEqual(await show(['vora', false]), [''], 'nothing in sight is told as well: the page may have been loaded again')
  assert.deepEqual(await show(['vora', true]), ['vora'])
  assert.deepEqual(await show(['vora', true]), [])
  // Another page, settings, or a group stands before it.
  assert.deepEqual(await show(['vora', false]), [''])
  assert.deepEqual((await show(['vora', true], ['p2', true])).at(-1), 'vora,p2')
  // The same chat in the small window stays in sight when the page goes on to another one.
  assert.deepEqual((await show(['p3', true], ['vora', true])).at(-1).split(',').sort(), ['p3', 'vora'])
  assert.deepEqual((await show(['p3', true])).at(-1), 'p3')
  root.unmount()
  await delay(20)
  assert.equal(told.at(-1)[1], '')
})
