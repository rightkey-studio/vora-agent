/** "Always allow" in one conversation: what it lets through, what it still asks for, and asking again. */
import assert from 'node:assert/strict'
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { createPartnerRpc } from '../../partner-rpc.js'
import { settled, temporary } from '../groups/test-kit.mjs'
import { PartnerRegistry } from '../partners/registry.js'
import { Allowances, placesOf } from './allowances.js'
import { PartnerConductor } from './conductor.js'
import { PartnerFeed } from './feed.js'

async function setup(t) {
  const root = temporary(t, 'allowed-')
  const registry = new PartnerRegistry(root), engine = scriptedEngine({})
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report() {} })
  const feed = new PartnerFeed(conductor)
  const rpc = createPartnerRpc({ registry, conductor, feed, settings: { plan: () => null }, suggestions: {}, engines: {} })
  t.after(async () => { feed.close(); await conductor.close(); registry.close() })
  const { id: chatId } = registry.create({ name: '林舟' }), told = []
  conductor.subscribe(chatId, event => told.push(event))
  await rpc('partners/send', { chatId, clientId: 'c', text: '开始' })
  await settled()
  const handle = engine.handles.findLast(row => !row.spec.chatOnly), answers = []
  // As every engine does: the answer settles what was asked.
  handle.respond = (id, answer) => { answers.push([id, answer.decision]); handle.emit({ type: 'interaction-settled', id, kind: 'approval', outcome: answer.decision === 'allow' ? 'allowed' : 'rejected' }) }
  const ask = (id, name, args) => {
    handle.emit({ type: 'message', role: 'tool_use', clientId: 'u' + id, toolUseId: id, content: { name, arguments: args } })
    handle.emit({ type: 'interaction', interaction: { id, kind: 'approval', toolName: name, reason: '', toolUseId: id } })
  }
  const answer = (interactionId, decision) => rpc('partners/respond', { chatId, interactionId, answer: { decision } })
  return { registry, conductor, rpc, chatId, told, answers, ask, answer, chat: () => rpc('partners/chat', { chatId }), root: conductor.contexts.rootOf(chatId) }
}

test('always allow lets the same kind through, here and after a restart, until the user wants to be asked again', async t => {
  const { chatId, rpc, told, answers, ask, answer, chat, root } = await setup(t)
  ask('a', 'exec', { command: 'npm test' })
  ask('b', 'exec', { command: 'npm run build' })
  ask('c', 'exec', { command: 'git push' })
  const [first] = (await chat()).interactions
  assert.deepEqual([first.call, first.always.kind, first.always.name], [{ name: 'exec', arguments: { command: 'npm test' } }, 'program', 'npm'])
  assert.ok(!JSON.stringify(first.always.keys).includes('npm'))
  await answer('a', 'always')
  assert.deepEqual(answers, [['a', 'allow'], ['b', 'allow']])
  const { interactions, allowed, messages } = await chat()
  assert.deepEqual([interactions.map(row => row.id), allowed], [['c'], first.always.keys])
  const rows = messages.filter(row => row.role === 'approval').map(row => row.content)
  assert.deepEqual(rows.map(({ outcome, always, standing }) => [outcome, always?.name, standing]), [['allowed', 'npm', undefined], ['allowed', undefined, true]])
  assert.deepEqual(new Allowances(root).list(), allowed)

  const before = told.length
  ask('d', 'exec', { command: 'npm ci' })
  assert.ok(!told.slice(before).some(event => event.type === 'interaction'))
  for (const command of ['npm run clean && rm -rf dist', 'npm test; ls']) ask(command, 'exec', { command })
  assert.deepEqual((await chat()).interactions.map(row => [row.id, row.always?.kind]), [['c', 'program'], ['npm run clean && rm -rf dist', undefined], ['npm test; ls', 'command']])

  await rpc('partners/allowed/remove', { chatId, keys: allowed })
  assert.deepEqual([(await chat()).allowed, new Allowances(root).list()], [[], []])
  ask('e', 'exec', { command: 'npm ci' })
  assert.equal((await chat()).interactions.at(-1).id, 'e')
})

test('what must be asked every time cannot be allowed for good, and a cleared chat forgets', async t => {
  const { rpc, chatId, answers, ask, answer, chat, conductor } = await setup(t)
  ask('a', 'exec', { command: 'rm -rf dist' })
  await assert.rejects(async () => answer('a', 'always'), { code: 'invalid-answer' })
  assert.deepEqual([answers, (await chat()).interactions.length], [[], 1])
  await answer('a', 'allow')
  ask('b', 'exec', { command: 'npm test' })
  await answer('b', 'always')
  assert.equal(conductor.allowed(chatId).list().length, 1)
  await rpc('partners/clear', { chatId })
  assert.deepEqual((await chat()).allowed, [])
})

test('files outside the folder and those with settings are told apart, links followed', t => {
  const root = temporary(t, 'places-'), folder = join(root, 'work'), away = join(root, 'away')
  for (const path of [folder, away]) mkdirSync(path)
  writeFileSync(join(away, 'a.txt'), '')
  symlinkSync(away, join(folder, 'link'), process.platform === 'win32' ? 'junction' : 'dir')
  const paths = ['new/deep.js', join(folder, 'b.js'), join('link', 'a.txt'), join(away, 'a.txt'), join('..', 'away', 'new.txt'), '.env', join('.git', 'config')]
  assert.deepEqual(placesOf(paths, [folder]), { outside: [paths[2], paths[3], paths[4]], hidden: [paths[5], paths[6]] })
  assert.deepEqual(placesOf([paths[3]], [folder, away]), { outside: [], hidden: [] })
})
