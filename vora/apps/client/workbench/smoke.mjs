/** Render the actual workbench page, call the plugin's Assistant tools, then reopen the same isolated SQLite store. */
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { createSupervisor } from '../../host/supervisor.mjs'
import { workbenchOperations } from '../../../packages/client-api/workbench.mjs'
import { mount } from './ui-test.mjs'

const runtime = process.argv[2] && realpathSync(process.argv[2])
const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-workbench-')))
const home = join(root, 'home')
mkdirSync(home)
for (const key of Object.keys(process.env)) if (!/^(PATH|SYSTEMROOT|WINDIR|PATHEXT|COMSPEC)$/iu.test(key)) delete process.env[key]
Object.assign(process.env, { HOME: root, USERPROFILE: root, APPDATA: root, LOCALAPPDATA: root, TMPDIR: root, TMP: root,
  TEMP: root, CODEX_HOME: join(root, 'codex'), DSH_HOME: home, DSH_PLUGINS_HOME: join(home, 'plugins') })
const base = runtime ? join(runtime, 'profile/node_modules/@dsh-plugins/dsh-workbench/dsh') : resolve(import.meta.dirname, '../../../packages/dsh-workbench/dsh')
const load = name => import(pathToFileURL(join(base, name + '.js')))
const { Workbench } = await load('model/workbench')
const { WorkbenchStore } = await load('model/store')
const { WORKBENCH_DB, ensureWorkbenchRoot } = await load('model/location')
const { createAssistantTools } = await load('tools')
const { WorkbenchCoordinator } = await load('coordinator')
const { createRpcHandler, WorkbenchRpc } = await load('rpc')
const host = runtime && createSupervisor({ runtime, home, testMode: true })
let store, coordinator, page, tools, rpc, model
async function open() {
  if (host) await host.start()
  else ensureWorkbenchRoot()
  store = new WorkbenchStore(WORKBENCH_DB)
  model = new Workbench(store)
  tools = new Map(createAssistantTools(model).map(tool => [tool.name, tool]))
  if (!host) {
    coordinator = new WorkbenchCoordinator({ agents: { list: () => [] }, get: () => undefined }, model)
    rpc = createRpcHandler(new WorkbenchRpc(model, coordinator))
  }
}
async function close() {
  page?.close()
  page = undefined
  await coordinator?.close()
  store?.close()
  coordinator = store = undefined
  if (host) await host.stop()
}
async function agent(operation, args, authorized = true) {
  const input = { text: '建立迭代项目，记录工作。第一项已完成。', grants: { userTask: authorized, todo: authorized } }
  return tools.get('organizer_' + operation).execute(args, { callId: randomUUID(), sessionId: 'main',
    signal: AbortSignal.timeout(5000), turn: { id: 'main:1', inputs: [input] } })
}
const pending = new Map()
async function request(operation, payload = {}, id = randomUUID()) {
  if (operation === 'desktop/cancel') { pending.get(payload.id)?.abort(); return true }
  assert(workbenchOperations[operation]?.(payload), operation)
  const controller = new AbortController()
  pending.set(id, controller)
  try {
    return await (host ? host.request(operation, payload, controller.signal) : rpc(operation.slice('workbench/'.length), payload, controller.signal))
  } finally { pending.delete(id) }
}
async function verifyPartnerRead() {
  const { partners } = await host.request('partners/list', {})
  const chatId = partners[0].id
  await host.request('partners/send', { chatId, clientId: randomUUID(), text: '#工作台' })
  for (let i = 0; i < 80; i++) {
    const state = await host.request('partners/chat', { chatId })
    if (state.interactions.length) throw Error('Unexpected interaction in read-only tool')
    if (!state.partner.running && state.messages.some(row => row.content.text === 'offline-ok')) {
      const tool = state.messages.find(row => row.role === 'tool_use')
      assert.equal(tool?.content.name, 'organizer_get_item')
      const result = state.messages.find(row => row.role === 'tool_result')
      assert.match(result?.content.text, /第一项/u)
      assert.match(result?.content.text, /检查资料/u)
      return
    }
    await delay(125)
  }
  throw Error('Partner tool read timed out')
}
try {
  ensureWorkbenchRoot()
  const initial = new WorkbenchStore(WORKBENCH_DB)
  try {
    new Workbench(initial, { now: () => Date.now() - 90 * 86400000 }).ensureCurrentCycle()
  } finally { initial.close() }
  await open()
  page = await mount(request)
  const { waitFor, tab, button, find, fill } = page
  await tab('回顾')
  const { cycle: plan, awaitingConfirmation } = (await request('workbench/cycle/get')).value
  assert(awaitingConfirmation)
  const goal = '整理演练资料'
  fill(await waitFor(() => find('#wb-cycle-goal'), 'review goal'), goal)
  await waitFor(() => model.getCycle().draft?.goal === goal, 'saved draft')
  const conflict = await request('workbench/cycle/save-draft', { cycleId: plan.id, expectedVersion: plan.version,
    expectedRevision: 0, goal: '过时的草稿', decisions: [] })
  assert.equal(conflict.error.details.draft.goal, goal)
  assert.equal(conflict.error.details.actualRevision, 1)
  button('确认第 ' + plan.number + ' 期计划').click()
  await waitFor(() => find('.wb-review-goal')?.textContent.includes(goal), 'confirmed goal')
  await tab('空间')
  ;(await waitFor(() => button('新建空间'), 'empty space')).click()
  fill(await waitFor(() => find('.wb-dialog input'), 'space form'), '演练空间')
  fill(find('.wb-input-key'), 'DEMO')
  fill(find('.wb-dialog textarea'), '保留资料')
  ;(await waitFor(() => find('.wb-dialog button[type=submit]:not([disabled])'), 'submit space')).click()
  await waitFor(() => find('.wb-switcher')?.textContent.includes('演练空间'), 'created space')
  const definitions = await agent('list_definitions', {})
  const space = definitions.spaces.find(row => row.key === 'DEMO')
  assert.equal(space.name, '演练空间')
  const { space: uiSpace, cycle, date } = (await request('workbench/space/get', { spaceId: space.id })).value
  assert.equal(uiSpace.id, space.id)
  await assert.rejects(agent('create_project', { spaceId: space.id, title: '无权写入' }, false))
  const { project } = await agent('create_project', { spaceId: space.id, title: '迭代项目', status: 'active' })
  const { item } = await agent('create_item', { spaceId: space.id, projectId: project.id, title: '第一项',
    plannedDate: date, cycleId: cycle.id })
  await agent('edit_checklist', { itemId: item.id, expectedVersion: item.version, action: 'add', text: '检查资料' })
  ;(await waitFor(() => find('.wb-row-main'), 'tool-created work item')).click()
  ;(await waitFor(() => find('.wb-step .wb-checkbox'), 'checklist')).click()
  await waitFor(() => find('.wb-step[data-done=true]'), 'UI checked step')
  const current = (await agent('get_item', { itemId: item.id })).item
  assert.equal(current.checklist[0].done, true)
  if (host) await verifyPartnerRead()
  const stale = await request('workbench/items/set-priority', { itemId: item.id, expectedVersion: item.version, priority: 2 })
  assert.equal(stale.error.details.domainCode, 'conflict')
  const closed = await agent('set_status', { itemId: item.id, expectedVersion: current.version, status: 'done',
    resolutionId: 'done', reason: '收到完成确认', quote: '第一项已完成' })
  assert.equal(closed.item.status, 'done')
  await tab('回顾')
  await waitFor(() => find('.wb-stage')?.textContent.includes('第一项'), 'review after tool completion')
  const today = (await request('workbench/today/get')).value
  assert(today)
  await close()
  await open()
  const reopened = (await request('workbench/items/get', { itemId: item.id })).value
  assert.equal((await request('workbench/cycle/get')).value.cycle.goal, goal)
  assert.equal(reopened.item.projectId, project.id)
  assert.equal(reopened.item.plannedDate, date)
  assert.equal(reopened.item.status, 'done')
  assert.equal(reopened.item.cycleId, cycle.id)
  assert.equal(reopened.item.checklist[0].done, true)
  assert(reopened.activity.length >= 3)
  assert.equal((await agent('get_item', { itemId: item.id })).item.version, reopened.item.version)
  console.log('Workbench UI, authorized tools, conflict, review and restart passed', runtime ? 'with packaged Host' : 'with source plugin')
} finally {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
}
