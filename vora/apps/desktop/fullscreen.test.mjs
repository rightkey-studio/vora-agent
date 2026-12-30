import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import { followFullScreen } from './fullscreen.mjs'

test('A page that loads into a window already in full screen is told so', () => {
  const told = []
  let page = 'startup', full = false
  const window = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isFullScreen: () => full })
  // As in main.mjs, the startup page is told nothing.
  followFullScreen(window, event => { if (page === 'index') told.push(event) })
  window.webContents.emit('dom-ready')
  full = true
  window.emit('enter-full-screen')
  assert.deepEqual(told, [])
  page = 'index'
  window.webContents.emit('dom-ready')
  assert.deepEqual(told, [{ type: 'desktop.fullscreen', fullscreen: true }])
  full = false
  window.emit('leave-full-screen')
  assert.deepEqual(told.at(-1), { type: 'desktop.fullscreen', fullscreen: false })
})
