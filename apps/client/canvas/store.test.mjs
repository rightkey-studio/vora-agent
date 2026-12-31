/** The project store against a scripted Host. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createProjects } from './store.mjs'

const project = (id, canvasIds = ['c-' + id]) => ({ id, name: id, updatedAt: 1, canvasIds, cover: [], system: false })
const canvas = (id, projectId) => ({ id, projectId, name: id, cover: [] })
const refusal = code => Object.assign(new Error(code), { code })
const turn = () => new Promise(resolve => setImmediate(resolve))

/** `answers` maps an operation to a function; every request is recorded. */
function setup(answers) {
  const asked = []
  const store = createProjects(async (operation, payload) => {
    asked.push([operation, payload])
    return answers[operation](payload)
  })
  return { store, asked, answers, of: name => asked.filter(([operation]) => operation === name).map(([, payload]) => payload) }
}

test('Nothing is read for a guest, and signing in reads the projects', async () => {
  const { store, asked } = setup({ 'canvas/projects/list': () => ({ projects: [project('a')] }) })
  store.setAccount(null)
  assert.equal(store.getSnapshot().phase, 'guest')
  assert.equal(asked.length, 0)
  store.setAccount('u1')
  assert.equal(store.getSnapshot().phase, 'loading')
  await turn()
  assert.deepEqual([store.getSnapshot().phase, store.getSnapshot().projects.length], ['ready', 1])
})

test('A failed refresh keeps the projects on screen; a first failure can be retried; lost access says so', async () => {
  const { store, answers } = setup({ 'canvas/projects/list': () => { throw refusal('offline') } })
  store.setAccount('u1'); await turn()
  assert.equal(store.getSnapshot().phase, 'failed')
  answers['canvas/projects/list'] = () => ({ projects: [project('a')] })
  await store.retry()
  answers['canvas/projects/list'] = () => { throw refusal('offline') }
  await store.refresh()
  assert.deepEqual([store.getSnapshot().phase, store.getSnapshot().projects.length], ['ready', 1])
  answers['canvas/projects/list'] = () => { throw refusal('signed-out') }
  await store.refresh()
  assert.deepEqual([store.getSnapshot().phase, store.getSnapshot().projects.length], ['expired', 0])
  answers['canvas/projects/list'] = () => { throw refusal('locked') }
  await store.refresh()
  assert.equal(store.getSnapshot().phase, 'locked')
})

test('An answer asked for by an earlier account never shows', async () => {
  const waiting = []
  const { store } = setup({ 'canvas/projects/list': () => new Promise(resolve => waiting.push(resolve)) })
  store.setAccount('u1')
  store.setAccount('u2')
  waiting[1]({ projects: [project('second')] }); await turn()
  waiting[0]({ projects: [project('first')] }); await turn()
  assert.deepEqual(store.getSnapshot().projects.map(item => item.id), ['second'])
})

test('A list read that began before a change does not undo it', async () => {
  let release
  const lists = [{ projects: [] }, new Promise(resolve => { release = resolve }), { projects: [project('new')] }]
  const { store, of } = setup({
    'canvas/projects/list': () => lists.shift(),
    'canvas/projects/create': () => ({ project: project('new'), canvas: canvas('c-new', 'new') }),
    'canvas/canvases/list': () => ({ canvases: [canvas('c-new', 'new')] }),
  })
  store.setAccount('u1'); await turn()
  const refreshed = store.refresh()
  assert.equal((await store.createProject('未命名项目', '画布 1')).id, 'c-new')
  release({ projects: [] })
  await refreshed
  assert.deepEqual(store.getSnapshot().projects.map(item => item.id), ['new'])
  assert.equal(of('canvas/projects/list').length, 3)
})

test('Making something again after a lost answer uses the same token, and a new thing gets its own', async () => {
  let lost = true
  const { store, of } = setup({
    'canvas/projects/list': () => ({ projects: [project('a')] }),
    'canvas/canvases/create': ({ projectId }) => { if (lost) throw refusal('offline'); return { canvas: canvas('c2', projectId) } },
  })
  store.setAccount('u1'); await turn()
  await assert.rejects(store.createCanvas('a', '画布 2'), { code: 'offline' })
  lost = false
  await store.createCanvas('a', '画布 2')
  await store.createCanvas('a', '画布 3')
  const [first, second, third] = of('canvas/canvases/create').map(item => item.clientToken)
  assert.equal(first, second)
  assert.notEqual(second, third)
  assert.deepEqual(store.getSnapshot().projects[0].canvasIds, ['c-a', 'c2'])
})

test('Renaming shows at once in the project and among its canvases', async () => {
  const { store } = setup({
    'canvas/projects/list': () => ({ projects: [project('a')] }),
    'canvas/canvases/list': () => ({ canvases: [canvas('c-a', 'a')] }),
    'canvas/projects/rename': ({ name }) => ({ project: { ...project('a'), name } }),
    'canvas/canvases/rename': ({ name }) => ({ canvas: { ...canvas('c-a', 'a'), name } }),
  })
  store.setAccount('u1'); await turn()
  await store.readCanvases('a')
  await store.renameProject('a', '夏季大片')
  await store.renameCanvas('a', 'c-a', '主视觉')
  const { projects, canvases } = store.getSnapshot()
  assert.deepEqual([projects[0].name, canvases.a.items[0].name], ['夏季大片', '主视觉'])
})

test('A deleted canvas is gone from its project at once', async () => {
  const { store } = setup({
    'canvas/projects/list': () => ({ projects: [project('a')] }),
    'canvas/canvases/list': () => ({ canvases: [canvas('c-a', 'a')] }),
    'canvas/canvases/delete': ({ canvasId }) => { assert.equal(canvasId, 'c-a'); return {} },
  })
  store.setAccount('u1'); await turn()
  await store.readCanvases('a')
  await store.removeCanvas('a', 'c-a')
  const { projects, canvases } = store.getSnapshot()
  assert.deepEqual([projects[0].canvasIds, canvases.a.items], [[], []])
})
