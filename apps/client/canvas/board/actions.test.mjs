import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { createActions } from './actions.mjs'
import { createDocument } from './document.mjs'
import { commandOf } from './keys.mjs'
import { edgeOf } from './links.mjs'
import { createStore } from './store.mjs'

mock.timers.enable({ apis: ['setTimeout'] })

const text = (id, x, more = {}) => ({ id, type: 'text', position: { x, y: 0 }, width: 320, height: 200, data: { title: id, text: '' }, ...more })
const image = (id, x, data = {}) => ({ id, type: 'generate', position: { x, y: 0 }, width: 320, height: 200, data })

async function board({ nodes = [], edges = [], canvasId = 'c1' }) {
  const said = [], asked = []
  let revision = 1
  const document = createDocument({ canvasId, untitled: '文本', view: () => null, still: () => true, notify: kind => said.push(kind),
    async request(operation, payload) {
      if (operation === 'canvas/board/read') return structuredClone({ canvas: { id: canvasId }, revision, nodes, edges, viewport: null, history: '' })
      if (operation === 'canvas/board/commit') return { event: { revision: ++revision, kind: 'ops', changes: [] } }
      if (operation === 'canvas/board/text') return { text: { id: 't-' + payload.nodeId, title: payload.title, body: payload.body } }
      return operation === 'canvas/board/models' ? { settings: {} } : { generations: [], tasks: [] }
    } })
  await document.open()
  const act = createActions({ document, view: createStore({ flashes: {} }), preferences: { get: () => ({ sizing: 'uniform', tidyMode: 'flow' }) }, center: () => ({ x: 0, y: 0 }),
    reveal() {}, nameOf: node => node.data.title || node.type, say: kind => said.push(kind), ask: question => asked.push(question) })
  return { document, act, said, asked, links: () => document.edges.map(edge => edge.source + '>' + edge.target) }
}

test('a link is made once, never into a loop, and never into a file', async () => {
  const { act, said, links } = await board({ nodes: [text('a', 0), image('b', 500), image('c', 1000), { id: 'm', type: 'media', position: { x: 0, y: 500 }, data: { asset: { kind: 'upload', id: 'u' } } }], edges: [{ id: 'e', source: 'b', target: 'c' }] })
  assert.equal(act.connect({ source: 'a', target: 'b' }), true)
  assert.equal(act.connect({ source: 'a', target: 'b' }), false)
  assert.equal(act.connect({ source: 'c', target: 'b' }), false)
  assert.equal(act.connect({ source: 'a', target: 'm' }), false)
  assert.deepEqual(links(), ['b>c', 'a>b'])
  assert.deepEqual(said, ['canvas.invalidConnection', 'canvas.invalidConnection', 'canvas.mediaTakesNoInput'])
})

test('several nodes are linked into one, and what it will not take is counted', async () => {
  const { act, said, links } = await board({ nodes: [text('a', 0), text('b', 400), { id: 'v', type: 'media', position: { x: 0, y: 500 }, data: { video: true, asset: { kind: 'upload', id: 'u' } } }, image('t', 900)] })
  assert.equal(act.countInto(['a', 'b', 'v'], 't'), 2)
  act.connectAll(['a', 'b', 'v'], 't')
  assert.deepEqual([links(), said], [['a>t', 'b>t'], ['linkedSome']])
})

test('a node added from a port stands beside its node and is linked to it', async () => {
  const { act, document, links } = await board({ nodes: [text('a', 0)] })
  const made = act.addNode('image', { nodeId: 'a', side: 'right' })
  assert(document.node(made.id).position.x >= 320)
  assert.deepEqual(links(), ['a>' + made.id])
  assert.deepEqual(act.chosenIds(), [made.id])
})

test('a group with members asks before it goes, and takes them with it', async () => {
  const { act, document, asked } = await board({ nodes: [text('a', 0), text('b', 400), text('c', 800)] })
  act.group(['a', 'b'])
  const [group] = document.nodes.filter(node => node.type === 'group')
  act.remove([group.id], [])
  assert.deepEqual([asked[0].kind, asked[0].count, document.nodes.length], ['removeGroup', 2, 4])
  act.removeNow(asked[0].ids)
  mock.timers.tick(500)
  assert.deepEqual(document.nodes.map(node => node.id), ['c'])
})

test('tidying can be taken back as soon as it is done', async () => {
  const { act, document } = await board({ nodes: [text('a', 0), text('b', 13), text('c', 40)] })
  act.tidy()
  assert.equal(document.getSnapshot().undo, true)
  document.travel(-1)
  assert.deepEqual(document.nodes.map(node => node.position.x), [0, 13, 40])
})

test('the clipboard brings back the nodes copied last, on another canvas too, and other words as a text', async () => {
  const one = await board({ nodes: [text('a', 0), image('b', 500)], edges: [{ id: 'e', source: 'a', target: 'b' }] })
  const words = one.act.copy(['a', 'b'])
  assert.equal(words, 'a\ngenerate')
  one.act.pasteWords(words)
  assert.deepEqual([one.document.nodes.length, one.document.edges.length], [4, 2])
  const two = await board({ canvasId: 'c2', nodes: [text('x', 0)] })
  two.act.pasteWords(words)
  assert.deepEqual([two.document.nodes.length, two.document.edges.length], [3, 1])
  two.act.pasteWords('一段话')
  assert.equal(two.document.nodes.at(-1).data.text, '一段话')
})

test('a link carries what its target gives it a place for', () => {
  assert.deepEqual(Object.keys(edgeOf('a', 'b')), ['id', 'source', 'target'])
  const { mode, slot } = edgeOf('a', 'b', { mode: 'frames', slot: 'first' })
  assert.deepEqual([mode, slot], ['frames', 'first'])
})

test('keys are read by their place on the keyboard, and other modifiers leave them alone', () => {
  const press = (code, more = {}) => ({ code, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...more })
  assert.equal(commandOf(press('KeyZ', { metaKey: true, shiftKey: true }), true), 'redo')
  assert.equal(commandOf(press('KeyZ', { ctrlKey: true }), false), 'undo')
  assert.equal(commandOf(press('KeyZ', { ctrlKey: true }), true), undefined)
  assert.equal(commandOf(press('KeyV', { altKey: true }), true), undefined)
  assert.equal(commandOf(press('Delete'), false), 'remove')
})
