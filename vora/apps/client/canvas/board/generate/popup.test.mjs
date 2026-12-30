/** Sheets can be positioned against a chip or the whole composer. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { page } from '../../../conversation/test-page.mjs'

test('a sheet aligned to the composer uses the space below it when the chip alone would fit above', async t => {
  const { document } = await page(t, `
    import { Sheet } from '../canvas/board/generate/Popup.jsx'
    createRoot(document.getElementById('root')).render(
      <div className="board-frame"><div className="composer"><div className="chip">
        <Sheet label="Models" />
      </div></div></div>
    )
  `, window => {
    const prototype = window.HTMLElement.prototype
    Object.defineProperty(prototype, 'offsetParent', { get() { return this.closest('.composer') } })
    Object.defineProperty(prototype, 'offsetHeight', { get: () => 300 })
    prototype.getBoundingClientRect = function () {
      if (this.className === 'board-frame') return { top: 0, bottom: 800 }
      if (this.className === 'composer') return { top: 220, bottom: 400 }
      return { top: 350, bottom: 382 }
    }
  })
  const sheet = document.querySelector('.board-sheet')
  assert.equal(sheet.dataset.side, 'bottom')
  assert.equal(sheet.style.getPropertyValue('--room'), '384px')
})
