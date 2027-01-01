/** The words of a message are read once, however often the conversation around them is drawn. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { page } from './test-page.mjs'

test('a message is read again only when its words change', { timeout: 20_000 }, async t => {
  const window = await page(t, `
    import { UIProvider } from '../../../packages/ui/index.jsx'
    import { ReplyContext } from './ReplyFile.jsx'
    import { MarkdownText } from './Text.jsx'
    const root = createRoot(document.getElementById('root')), plugins = [() => () => { window.read++ }], t = {}
    window.draw = (text, revision) => root.render(<UIProvider><ReplyContext.Provider value={{ t, notify() {}, revision }}><MarkdownText messageId="a" text={text} plugins={plugins} /></ReplyContext.Provider></UIProvider>)
    window.draw('**在**', 1)
  `, window => { window.read = 0 })
  assert.equal(window.read, 1)
  window.draw('**在**', 2)
  await delay(30)
  assert.equal(window.read, 1)
  window.draw('**在的**', 2)
  await delay(30)
  assert.deepEqual([window.read, window.document.querySelector('strong').textContent], [2, '在的'])
})
