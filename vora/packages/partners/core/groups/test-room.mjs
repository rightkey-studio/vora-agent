// A group with its coordinator for the tests: ports that answer from a script, a clock that moves only when told, files in a temporary directory.
import { PartnerRegistry } from '../partners/registry.js'
import { GroupCoordinator } from './coordinator.js'
import { AccountLimiter } from './limiter.js'
import { GroupStore } from './store.js'
import { fakeClock, settled, TEAM, temporary } from './test-kit.mjs'

/** A judgement in the words of the model: `{ 林一: 'mine' }`, everybody else `no`. */
export const levels = (system, by = {}) => JSON.stringify(Object.fromEntries([...system.matchAll(/(p\d+) 是([^，。]+)/g)].map(([, key, name]) => [key, { level: by[name] ?? 'no', reason: `${name}的理由` }])))

/**
 * Ports that answer from what a test sets: `judge(request)` and `speak(request)` return the model's answer or throw; without them
 * nobody speaks. `hold` keeps every reply until `replies[n].say(draft)`.
 */
export function scriptedPorts() {
  const script = {
    judged: [], rechecked: [], replies: [], started: [], resumed: [], changed: [], stopped: [], end() {}, inspected: [], busy: new Set(), idle: new Set(), hold: false,
    judge: request => levels(request.system), recheck: () => '{"level":"send","reason":""}', speak: request => ({ text: `${request.partnerId}说` }), start: async () => {}, inspect: () => null, accounts: {},
  }
  const ports = {
    voice: {
      account: id => script.accounts[id] ?? 'deepseek',
      speak(request) {
        const reply = { ...request, seq: request.messages.at(-1)?.seq }
        script.replies.push(reply)
        if (!script.hold) return Promise.resolve().then(() => script.speak(request))
        return new Promise((resolve, reject) => Object.assign(reply, { say: draft => resolve(typeof draft === 'string' ? { text: draft } : draft), fail: reject }))
      },
    },
    judge: {
      account: () => script.accounts.judge ?? 'judge',
      async complete(request) {
        const again = request.system.includes('再看一眼群里')
        script[again ? 'rechecked' : 'judged'].push(request)
        return again ? script.recheck(request) : script.judge(request)
      },
    },
    work: {
      async start(request) { script.started.push(request); return { sessionId: await script.start(request) ?? null } },
      async resume(request) { script.resumed.push(request) },
      reported() {},
      async stop(workId) { script.stopped.push(workId); script.end(workId) },
      changed(work) { script.changed.push([work.id, work.state]) },
      async inspect(work) { script.inspected.push(work.id); return script.inspect(work) },
    },
    presence: {
      busy: id => script.busy.has(id),
      onIdle(listener) { script.idle.add(listener); return () => script.idle.delete(listener) },
    },
  }
  return { script, ports }
}

/** A group of five with its coordinator. `reopen` starts the app again on the same files. */
export function room(t, settings = {}, options = {}) {
  const root = temporary(t)
  const clock = fakeClock()
  const { script, ports } = scriptedPorts()
  const errors = []
  const open = () => {
    const registry = new PartnerRegistry(root, { now: () => clock.now() })
    const store = new GroupStore(registry)
    const limiter = new AccountLimiter({ clock })
    const coordinator = new GroupCoordinator({ store, ...ports, clock, limiter, report: (error, what) => errors.push(`${what}：${error.message}`), ...options })
    return { registry, store, limiter, coordinator }
  }
  const app = open()
  const people = Object.fromEntries(TEAM.map(([name, description]) => [name, app.registry.create({ name, description, soul: `你负责${description}。` }).id]))
  const group = app.store.create({ name: '平台功能测试', members: Object.values(people), ...settings })
  const nameOf = id => Object.keys(people).find(name => people[name] === id)
  script.end = workId => talk.coordinator.workEnded(workId, { outcome: 'stopped' })
  const talk = {
    ...app, script, clock, errors, people, group, nameOf, root,
    count: 0,
    async say(text, input = {}) { const message = talk.coordinator.send(group.id, { clientId: `say-${talk.count += 1}`, text, ...input }); await settled(); return message },
    /** The timeline as `名字：文字`. */
    lines: () => talk.store.page(group.id).messages.map(row => `${row.author.kind === 'user' ? '用户' : row.author.name ?? '宿主'}：${row.content.text ?? row.content.kind}`),
    /** Where each partner stands with a message. */
    reads: message => Object.fromEntries(talk.store.page(group.id).messages.find(row => row.id === message.id).reads.map(read => [nameOf(read.partnerId), read.state])),
    read: (message, name) => talk.store.read(message.id, people[name]),
    async free(name) { script.busy.delete(people[name]); for (const listener of [...script.idle]) listener(people[name]); await settled() },
    async leave() { await talk.coordinator.close(); talk.registry.close() },
    async reopen() { Object.assign(talk, open()); talk.coordinator.recover(); await settled() },
  }
  t.after(async () => { await talk.coordinator.close(); try { talk.registry.close() } catch { /* Closed by the test already. */ } })
  return talk
}
