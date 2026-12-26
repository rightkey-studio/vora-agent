// What the board's tests share: a partner system on a scripted engine, and a small team.
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { createPartnerRpc } from '../../partner-rpc.js'
import { PartnerConductor } from '../engine/conductor.js'
import { PartnerSettings } from '../engine/settings.js'
import { createGroups } from '../groups/index.js'
import { fakeClock, settled, temporary } from '../groups/test-kit.mjs'
import { PartnerRegistry } from '../partners/registry.js'

const route = { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' }

export function open(t, root = temporary(t)) {
  const registry = new PartnerRegistry(root)
  const engine = scriptedEngine({ steer: true })
  engine.reply = () => new Promise(() => {})
  const reports = []
  const report = (error, what) => reports.push(`${what}: ${error.message}`)
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: route, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report })
  const settings = new PartnerSettings({ registry, conductor })
  const clock = fakeClock()
  const groups = createGroups({ registry, conductor, clock, report })
  const rpc = createPartnerRpc({ registry, conductor, settings, groups, feed: groups.feed, suggestions: {}, engines: {} })
  const events = []
  conductor.observe((chatId, event) => events.push([chatId, event]))
  let closed = false
  const close = async () => { if (closed) return; closed = true; await groups.close(); await conductor.close(); registry.close() }
  t.after(close)
  const of = sessionId => engine.handles.filter(handle => !handle.spec.chatOnly).findLast(handle => handle.spec.sessionId === sessionId)
  const call = (handle, name, args, grants = { userTask: true, todo: true }) => handle.spec.tools().find(tool => tool.name === name).execute(args, { callId: 'c', turn: () => ({ id: 't', inputs: [{ text: '', grants }] }) })
  const finish = async (sessionId, outcome, text) => {
    const handle = of(sessionId)
    if (text) handle.spec.onEvent({ type: 'message', clientId: `said:${Math.random()}`, role: 'assistant', content: { text } })
    handle.finish(outcome)
    await settled()
  }
  const { board, store } = groups
  return { root, registry, engine, conductor, settings, clock, groups, board, tasks: store.board, store, coordinator: groups.coordinator, rpc, reports, events, close, of, call, finish,
    row: id => board.shown(id), column: id => board.shown(id).column }
}

export const refused = code => error => error.code === code

export async function setup(t, root) {
  const world = open(t, root)
  const { registry } = world
  const vora = registry.create({ name: 'Vora', kind: 'default' }).id
  const [lin, ming, man] = [['林一', '测试负责人'], ['周明澈', '写用例'], ['小满', '执行']].map(([name, jobTitle]) => registry.create({ name, jobTitle }).id)
  // A group 林一 opened for one matter; whoever is @'ed there is given work by hand, no model involved.
  const team = () => {
    const { group, announce } = world.coordinator.openFor({ partnerId: lin, name: '登录测完', goal: '给出能不能上线的结论', members: [{ id: ming, duty: '写用例' }, { id: man, duty: '执行' }] })
    announce()
    world.coordinator.stop(group.id)
    return group.id
  }
  const give = (groupId, { to = ming, by = lin, title = '写用例', ...more } = {}) => {
    const message = world.store.append(groupId, { clientId: `g:${Math.random()}`, ...(by ? { authorId: by } : {}), text: title }).message
    return world.store.addWork({ groupId, partnerId: to, messageId: message.id, assignedBy: by, title, request: { brief: title, messageIds: [message.id] }, ...more })
  }
  return { ...world, vora, lin, ming, man, team, give }
}
