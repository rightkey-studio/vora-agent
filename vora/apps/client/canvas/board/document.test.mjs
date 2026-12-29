import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { applyOps } from './model/ops.mjs'
import { createDocument } from './document.mjs'

const settle = async () => { for (let turn = 0; turn < 40; turn++) await Promise.resolve() }
const media = (id, x = 0, more = {}) => ({ id, type: 'media', position: { x, y: 0 }, data: { title: id, asset: { kind: 'upload', id: 'u-' + id }, width: 640, height: 480 }, ...more })
const strange = { id: 'odd', type: 'recording', position: { x: 900, y: 0 }, width: 200, height: 90, data: { title: 'odd', tracks: [{ at: 3, gain: 0.5 }], preset: { deep: true } } }

/** A canvas on a server that speaks the same operations, and a stream of what happened to it. */
function vora({ nodes = [], edges = [] } = {}) {
  const server = { board: { nodes, edges }, revision: 7, history: '', commits: [], events: [], texts: new Map(), fail: [], runs: new Map(), reads: 0, following: [] }
  let page = null
  const tell = (kind, changes) => {
    const event = { revision: ++server.revision, kind, changes, actor: { kind: 'person' } }
    server.events.push(event)
    return event
  }
  const changesOf = ops => ops.flatMap(op => {
    const node = id => server.board.nodes.find(item => item.id === id)
    const edge = id => server.board.edges.find(item => item.id === id)
    if (op.op === 'put_node') return { op: 'put_node', node: node(op.node.id) }
    if (op.op === 'patch_node' || op.op === 'update_node') return node(op.node_id) ? { op: 'put_node', node: node(op.node_id) } : []
    if (op.op === 'add_edge' || op.op === 'update_edge') return edge(op.edge_id) ? { op: 'put_edge', edge: edge(op.edge_id) } : []
    return op
  })
  Object.assign(server, {
    async request(operation, payload) {
      const failure = server.fail.length && operation === 'canvas/board/commit' ? server.fail.shift() : null
      if (failure) throw Object.assign(new Error(failure), { code: failure })
      if (operation === 'canvas/board/read') { server.reads++; return structuredClone({ canvas: { id: 'c1' }, revision: server.revision, ...server.board, viewport: null, history: server.history }) }
      if (operation === 'canvas/board/commit') {
        server.commits.push(structuredClone(payload.ops))
        server.board = applyOps(server.board, structuredClone(payload.ops))
        return { event: structuredClone(tell('ops', changesOf(payload.ops))) }
      }
      if (operation.endsWith('follow')) { server.following.push(operation.split('/').at(-1)); return {} }
      if (operation === 'canvas/board/history') { server.history = payload.history; return {} }
      if (operation === 'canvas/board/text') { const text = { id: 't-' + payload.nodeId, title: payload.title, body: payload.body }; server.texts.set(text.id, text); return { text: { ...text } } }
      if (operation === 'canvas/board/results') return { generations: payload.generations.map(id => server.runs.get(id)).filter(Boolean), tasks: [] }
      if (operation === 'canvas/board/models') return { settings: {} }
      if (operation === 'canvas/texts/read') return { text: server.texts.get(payload.textId)?.body ?? '' }
      return {}
    },
    /** Someone else's write. */
    elsewhere(ops) { server.board = applyOps(server.board, structuredClone(ops)); return tell('ops', changesOf(ops)) },
    deliver() { for (const event of server.events.splice(0)) page.receive({ canvasId: 'c1', kind: 'event', event: structuredClone(event) }) },
    attach(value) { page = value },
  })
  return server
}

async function open(server) {
  const said = []
  const page = createDocument({ canvasId: 'c1', untitled: '文本', request: server.request, notify: (kind, values) => said.push(values ? [kind, values] : kind), view: () => null, still: () => true })
  server.attach(page)
  await page.open()
  return { page, said }
}
const pause = async () => { mock.timers.tick(700); await settle() }
const move = (page, id, x) => page.setNodes(old => old.map(node => node.id === id ? { ...node, position: { x, y: 0 } } : node))
const at = (page, id) => page.node(id)?.position.x

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }))
afterEach(() => mock.timers.reset())

test('only what changed is written, after a pause, and selecting writes nothing', async () => {
  const server = vora({ nodes: [media('a'), media('b', 400), strange] })
  const { page } = await open(server)
  page.select(['a'])
  await pause()
  assert.equal(server.commits.length, 0)
  move(page, 'a', 10)
  move(page, 'a', 20)
  await pause()
  assert.equal(server.commits.length, 1)
  assert.deepEqual(server.commits[0].map(op => [op.op, op.node_id, op.fields]), [['patch_node', 'a', ['position']]])
  assert.deepEqual(server.board.nodes.find(node => node.id === 'odd'), strange)
})

test('a node of an unknown type comes back whole after it was removed and the removal undone', async () => {
  const server = vora({ nodes: [strange, media('a')], edges: [{ id: 'e1', source: 'a', target: 'odd' }] })
  const { page } = await open(server)
  page.remove(['odd'])
  await pause()
  assert.deepEqual(server.board.nodes.map(node => node.id), ['a'])
  server.deliver()
  page.travel(-1)
  await pause()
  assert.deepEqual(server.board.nodes.find(node => node.id === 'odd'), strange)
  assert.equal(server.board.edges.length, 1)
})

test('what someone else changed arrives, and what is being changed here stays', async () => {
  const server = vora({ nodes: [media('a'), media('b', 400)] })
  const { page } = await open(server)
  move(page, 'a', 55)
  server.elsewhere([{ op: 'patch_node', node_id: 'a', fields: ['position', 'data.title'], node: { ...media('a', 999), data: { title: '改名' } } }, { op: 'put_node', node: media('c', 800) }])
  server.deliver()
  assert.equal(at(page, 'a'), 55)
  assert.equal(page.node('a').data.title, '改名')
  assert.ok(page.node('c'))
  await pause()
  assert.equal(server.board.nodes.find(node => node.id === 'a').position.x, 55)
  assert.equal(server.board.nodes.find(node => node.id === 'a').data.title, '改名')
})

test('undo takes back only one’s own steps', async () => {
  const server = vora({ nodes: [media('a'), media('b', 400)] })
  const { page } = await open(server)
  move(page, 'a', 30)
  await pause()
  server.deliver()
  server.elsewhere([{ op: 'patch_node', node_id: 'b', fields: ['position'], node: media('b', 700) }])
  server.deliver()
  page.travel(-1)
  assert.equal(at(page, 'a'), 0)
  assert.equal(at(page, 'b'), 700)
  await pause()
  assert.equal(server.board.nodes.find(node => node.id === 'b').position.x, 700)
  page.travel(1)
  assert.equal(at(page, 'a'), 30)
})

test('after a gap the canvas is read again and an unwritten change is still written', async () => {
  const server = vora({ nodes: [media('a'), media('b', 400)], edges: [{ id: 'e1', source: 'a', target: 'b' }] })
  const { page } = await open(server)
  move(page, 'a', 77)
  server.elsewhere([{ op: 'remove_edge', edge_id: 'e1' }])
  server.elsewhere([{ op: 'put_node', node: media('d', 1200) }])
  server.events.shift()
  server.deliver()
  await settle()
  assert.equal(server.reads, 2)
  assert.equal(at(page, 'a'), 77)
  assert.equal(page.edges.length, 0)
  assert.ok(page.node('d'))
  await pause()
  assert.equal(server.board.nodes.find(node => node.id === 'a').position.x, 77)
  assert.equal(server.board.nodes.length, 3)
})

test('a write that fails is tried again; when it keeps failing the change stays and says so', async () => {
  const server = vora({ nodes: [media('a')] })
  server.fail = ['offline', 'offline', 'offline', 'offline']
  const { page } = await open(server)
  move(page, 'a', 12)
  await pause()
  assert.equal(page.getSnapshot().save, 'retrying')
  for (const wait of [1000, 2000, 4000]) { mock.timers.tick(wait); await settle() }
  assert.equal(page.getSnapshot().save, 'failed')
  assert.equal(at(page, 'a'), 12)
  await page.flush()
  assert.equal(page.getSnapshot().save, 'saved')
  assert.equal(server.board.nodes[0].position.x, 12)
})

test('a change in a group that is running goes back to what Vora has', async () => {
  const server = vora({ nodes: [media('a')] })
  server.fail = ['group-running']
  const { page, said } = await open(server)
  move(page, 'a', 12)
  await pause()
  assert.equal(at(page, 'a'), 0)
  assert.deepEqual(said, ['locked'])
  assert.equal(server.commits.length, 0)
})

test('leaving writes what is still due', async () => {
  const server = vora({ nodes: [media('a')] })
  const { page } = await open(server)
  move(page, 'a', 5)
  await page.close()
  assert.equal(server.board.nodes[0].position.x, 5)
})

test('a new text node gets a text of its own, and its words are written to it', async () => {
  const server = vora()
  const { page } = await open(server)
  page.add({ nodes: [{ id: 'n1', type: 'text', position: { x: 0, y: 0 }, data: { title: '', text: '' } }] })
  await settle()
  await pause()
  assert.deepEqual(server.board.nodes[0].data, { asset: { kind: 'text', id: 't-n1' } })
  page.editText('n1', { text: '第一' })
  page.editText('n1', { text: '第一句' })
  await pause()
  assert.deepEqual(server.commits.at(-1), [{ op: 'update_node', node_id: 'n1', data: { text: '第一句' } }])
  page.remove(['n1'])
  await pause()
  page.travel(-1)
  assert.equal(page.node('n1').data.text, '第一句')
})

test('words being typed are not replaced by an older copy that arrives meanwhile', async () => {
  const node = { id: 'n1', type: 'text', position: { x: 0, y: 0 }, data: { asset: { kind: 'text', id: 't1' }, title: '稿', text: '旧' } }
  const server = vora({ nodes: [node] })
  const { page } = await open(server)
  page.editText('n1', { text: '新写的' })
  server.elsewhere([{ op: 'patch_node', node_id: 'n1', fields: ['position'], node: { ...node, position: { x: 40, y: 0 } } }])
  server.deliver()
  assert.equal(page.node('n1').data.text, '新写的')
  assert.equal(at(page, 'n1'), 40)
})

test('a running generation is followed until it ends, and none of it is saved', async () => {
  const server = vora({ nodes: [{ id: 'g', type: 'generate', position: { x: 0, y: 0 }, data: { generation_ids: ['r1', 'gone'] } }] })
  server.runs.set('r1', { generation_id: 'r1', status: 'running', images: [] })
  const { page } = await open(server)
  await settle()
  assert.deepEqual(page.node('g').data.tasks.map(task => task.status), ['running'])
  assert.equal(page.node('g').data.reading, undefined)
  server.runs.set('r1', { generation_id: 'r1', status: 'succeeded', images: [{ file_id: 'f1' }] })
  mock.timers.tick(3000)
  await settle()
  assert.equal(page.node('g').data.tasks[0].status, 'succeeded')
  move(page, 'g', 9)
  await pause()
  assert.deepEqual(server.board.nodes[0].data, { generation_ids: ['r1', 'gone'] })
})

test('setting things right as a canvas opens is written and is no step to take back', async () => {
  const server = vora({ nodes: [{ id: 'n1', type: 'text', position: { x: 0, y: 0 }, data: {} }] })
  const { page } = await open(server)
  page.adjust(page.nodes.map(node => ({ ...node, position: { x: 5, y: 0 } })))
  await pause()
  assert.equal(server.board.nodes[0].position.x, 5)
  assert.equal(page.getSnapshot().undo, false)
  move(page, 'n1', 50)
  await pause()
  page.travel(-1)
  await settle()
  assert.equal(at(page, 'n1'), 5)
})

test('a canvas is followed while it is open, and one left before it was read is not', async () => {
  const server = vora()
  const { page } = await open(server)
  await page.close()
  assert.deepEqual(server.following, ['follow', 'unfollow'])
  server.following.length = 0
  const other = createDocument({ canvasId: 'c1', untitled: '文本', request: server.request, notify() {}, view: () => null, still: () => true })
  const opening = other.open()
  await other.close()
  await opening
  assert.deepEqual(server.following, ['unfollow'])
})

test('A generation just made is on its node at once, is the one shown, and is saved', async () => {
  const server = vora({ nodes: [{ id: 'g', type: 'generate', position: { x: 0, y: 0 }, data: { generation_ids: ['old'], selected: 'f' } }] })
  server.runs.set('old', { generation_id: 'old', status: 'succeeded', images: [{ file_id: 'f' }] })
  const { page } = await open(server)
  await settle()
  server.runs.set('new', { generation_id: 'new', status: 'queued', images: [] })
  page.adopt('g', { generation_id: 'new', status: 'queued', images: [] })
  assert.deepEqual([page.node('g').data.tasks.map(task => task.status), page.node('g').data.selected], [['succeeded', 'queued'], undefined])
  // The same answer again, after one was lost, changes nothing.
  page.adopt('g', { generation_id: 'new', status: 'queued', images: [] })
  await pause()
  assert.deepEqual(server.board.nodes[0].data.generation_ids, ['old', 'new'])
  await page.close()
})
