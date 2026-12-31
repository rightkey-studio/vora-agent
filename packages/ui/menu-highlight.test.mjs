import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { attachMenuHighlight } from './menu-highlight.mjs'

// Two 32px rows in a 200 × 64 panel; jsdom has no layout of its own.
function open() {
  const { window } = new JSDOM('<div id="panel"><span id="layer"></span><button id="a" data-menu-row></button><button id="b" data-menu-row data-state="closed"></button></div><p id="other"></p>', { pretendToBeVisual: true })
  const find = id => window.document.getElementById(id)
  const box = (element, top, height) => { element.getBoundingClientRect = () => ({ left: 0, right: 200, width: 200, top, bottom: top + height, height }) }
  box(find('panel'), 0, 64); box(find('a'), 0, 32); box(find('b'), 32, 32)
  const detach = attachMenuHighlight(find('panel'), find('layer'))
  const settle = () => new Promise(done => window.requestAnimationFrame(() => window.requestAnimationFrame(done)))
  return {
    window, find, settle, close: () => { detach(); window.close() },
    async point(type, target, x, y) { target.dispatchEvent(new window.MouseEvent(type, { bubbles: type !== 'pointerleave', clientX: x, clientY: y })); await settle() },
    on: () => find('layer').style.opacity === '1' ? window.document.querySelector('[data-menu-active]').id : null,
  }
}

/** Open the menu of row b the way a modal one does: the state changes, then the panel loses the pointer. */
async function openMenu(menu) {
  await menu.point('pointermove', menu.find('b'), 20, 40)
  menu.find('b').dataset.state = 'open'
  await menu.point('pointerleave', menu.find('panel'), 20, 40)
}

test('a row keeps the highlight while its menu is open, and after it when the pointer has not moved', async () => {
  const menu = open()
  await openMenu(menu)
  assert.equal(menu.on(), 'b')
  menu.find('b').dataset.state = 'closed'
  await menu.settle()
  assert.equal(menu.on(), 'b')
  await menu.point('pointermove', menu.find('other'), 20, 300)
  assert.equal(menu.on(), null)
  menu.close()
})

test('the highlight goes with the menu once the pointer has moved off the row', async () => {
  const menu = open()
  await openMenu(menu)
  await menu.point('pointermove', menu.find('other'), 300, 40)
  assert.equal(menu.on(), 'b')
  menu.find('b').dataset.state = 'closed'
  await menu.settle()
  assert.equal(menu.on(), null)
  menu.close()
})

test('leaving without an open menu hides the highlight', async () => {
  const menu = open()
  await menu.point('pointermove', menu.find('a'), 20, 10)
  assert.equal(menu.on(), 'a')
  await menu.point('pointerleave', menu.find('panel'), 300, 10)
  assert.equal(menu.on(), null)
  menu.close()
})
