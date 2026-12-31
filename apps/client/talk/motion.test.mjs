/** Drive the real page of a group: what it already has shows at once, and only what is said from then on comes in with motion. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { accountClientPlugin } from '../account/build.mjs'
import { appearanceClientPlugin } from '../appearance/build.mjs'
import { checkSource } from '../../../independent/client.mjs'

const result = await build({
  stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
    import React from 'react'
    import { createRoot } from 'react-dom/client'
    import { GroupPage } from '../groups/GroupPage.jsx'
    import { UIProvider } from '../../../packages/ui/index.jsx'
    const root = createRoot(document.getElementById('root')), nothing = () => {}
    window.dispose = () => root.unmount()
    window.show = groupId => root.render(<UIProvider>{groupId && <GroupPage {...{ groupId }} visible lang="zh" notify={nothing} onVisit={nothing} onContext={nothing} onGone={nothing} settingsRequest={0} />}</UIProvider>)
  ` },
  plugins: [accountClientPlugin(checkSource), appearanceClientPlugin(checkSource)], write: false, bundle: true, outdir: 'out',
  platform: 'browser', format: 'iife', minify: true,
  loader: { '.ttf': 'file', '.woff2': 'file', '.webp': 'file', '.svg': 'file' },
})
const script = result.outputFiles.find(file => file.path.endsWith('.js')).text

async function until(check) {
  for (let tries = 0; tries < 400; tries++) {
    if (check()) return
    await delay(10)
  }
  assert.fail('Timeout: ' + check)
}

const lin = { id: 'lin', name: '林一' }
const said = seq => ({ id: 'm' + seq, seq, clientId: 'c' + seq, author: { kind: 'partner', ...lin }, content: { text: '第' + seq + '条' }, mentions: [], answersId: null, quoteId: null, reads: [], createdAt: seq * 1000 })
const upTo = count => Array.from({ length: count }, (_, index) => said(index + 1))

/** A page whose Host has the group `g` with these messages. */
function page(t, messages) {
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.dispose?.(); window.close() })
  window.matchMedia = query => ({ matches: !query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  /** The rows that came in with motion, each with how long it waits unseen before it. */
  const entered = []
  window.Element.prototype.animate = function (frames, options) {
    if (this.dataset.key && frames[0].opacity === 0) entered.push(options.delay)
    return { finished: Promise.resolve() }
  }
  const told = new Set(), host = { messages, waiting: null }
  window.vora = { subscribe: fn => { told.add(fn); return () => told.delete(fn) }, async request(method) {
    switch (method) {
      case 'host/status': return { state: 'ready', generation: 1 }
      case 'groups/open': return { group: { id: 'g', name: '昨日在线', halt: null, answers: 'all', waitMinutes: 5, projectIds: [], members: [lin] }, messages: host.messages, hasMore: false, work: [], reporting: [], asking: null, cursor: { epoch: 'e', seq: 0 } }
      case 'groups/events': return new Promise(resolve => { host.waiting = resolve })
      case 'partners/list': return { partners: [lin] }
      default: throw Error(method)
    }
  } }
  window.eval(script)
  return { document, host, entered, show: window.show, tell: event => { for (const fn of told) fn(event) },
    rows: () => document.querySelectorAll('.gc-talk > [data-key]').length,
    say(...messages) {
      host.messages = [...host.messages, ...messages]
      host.waiting({ cursor: { epoch: 'e', seq: 1 }, events: messages.map((message, seq) => ({ seq, event: { type: 'message', message } })) })
    } }
}

test('a group shows what it has at once, first, again and after the Host was away', async t => {
  const { document, host, entered, show, tell, rows, say } = page(t, upTo(64))
  show('g')
  await until(() => rows() === 64)
  assert.deepEqual(entered, [], 'opened first')
  await until(() => host.waiting)
  say(said(65), said(66))
  await until(() => rows() === 66)
  assert.deepEqual(entered.splice(0), [0, 90], 'said while it is open')
  show(null)
  await until(() => rows() === 0)
  host.messages = upTo(90)
  show('g')
  await until(() => rows() === 90)
  assert.deepEqual(entered, [], 'opened again, with what was said meanwhile')
  tell({ type: 'host.status', state: 'starting', generation: 1 })
  await until(() => document.getElementById('group-draft').disabled)
  host.messages = upTo(100)
  tell({ type: 'host.status', state: 'ready', generation: 2 })
  await until(() => rows() === 100)
  assert.deepEqual(entered, [], 'read again')
})

test('the first message of a group comes in with motion', async t => {
  const { document, host, entered, show, rows, say } = page(t, [])
  show('g')
  await until(() => host.waiting && document.querySelector('.gc-hello'))
  say(said(1))
  await until(() => rows() === 1)
  assert.deepEqual(entered, [0])
})
