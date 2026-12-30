import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { alive, piInstallation, programLog, until } from './program-stub.mjs'

// An API key moved between DSH and Pi on a real Web Host, through the settings operations the page calls, against the
// scripted `pi`: refused while Pi is not installed; then its models are Pi's and no longer DSH's, the default model and
// the last choice go along, and new conversations run on Pi with that key; a removed key leaves no choice behind.
const script = fileURLToPath(import.meta.url)
if (process.argv[2] === 'host') await host(process.argv[3])
else {
  const isolation = createCheckEnvironment('check-partner-pi-switch')
  try {
    const child = spawnSync(process.execPath, [script, 'host', isolation.root], { stdio: 'inherit', env: process.env, timeout: 120_000 })
    assert.equal(child.status, 0, 'host phase failed')
    for (const { pid } of programLog(join(isolation.root, 'stub.log'), { keep: true }).spawned()) await until(() => !alive(pid), `pi ${pid} to exit`)
  } finally { isolation.remove() }
  console.log('check-partner-pi-switch: ok')
}

async function host(root) {
  const { startPartnerHost } = await import('./partner-host.mjs')
  const { createPartnerRpc } = await import('../packages/partners/partner-rpc.js')
  const { createPreferences } = await import('../apps/host/preferences.mjs')
  const bin = join(root, 'pi-bin')
  mkdirSync(bin)
  const log = programLog(join(root, 'stub.log'))
  process.env.HOME = process.env.USERPROFILE = root
  const installation = piInstallation(bin)
  const runtime = await startPartnerHost({ pi: { env: { ...installation.env, VORA_STUB_LOG: join(root, 'stub.log') }, locations: [join(bin, 'pi')] } })
  const { ctx, registry, conductor, feed, settings, engines, partners } = runtime
  const rpc = createPartnerRpc({ registry, conductor, feed, settings, engines })
  // The web profile has no DeepSeek account service; signed out is all that matters here.
  delete process.env.DEEPSEEK_BASE_URL
  const deepseekAccount = { getState: async () => ({ status: 'signed-out', attempt: null }) }
  const { settings: values, credentials, llm, agentPresets } = ctx
  const preferences = createPreferences({ ctx: { settings: values, credentials, llm, agentPresets, deepseekAccount }, partners })
  try {
    const listed = async () => {
      const { sources, failures } = await settings.catalog()
      return { of: engine => sources.filter(source => source.engine === engine && source.id === 'mine').map(source => source.models.map(model => model.id)), failures: failures.filter(row => row.engine === 'pi').map(row => row.code) }
    }
    const status = () => rpc('partners/engines/pi', {})
    const engineOf = view => view.entries.find(entry => entry.name === 'mine')?.engine
    const move = engine => preferences('preferences/provider/engine', { name: 'mine', engine })
    const { revision } = await preferences('preferences/models', {})
    const add = at => preferences('preferences/provider/add', { name: 'mine', url: 'https://m.test/v1', api: 'openai-completions', key: 'hx-key', models: ['m1', 'm2'], revision: at })

    // DSH's settings of DeepSeek's own key are found; without a key it offers no engine.
    assert.deepEqual(partners.keys.movable(), ['deepseek-official'])

    // Not installed: nothing to show about it, and no key can be moved to it.
    const added = await add(revision)
    assert.equal(engineOf(added), 'dsh')
    assert.equal((await status()).state, 'missing')
    assert.deepEqual([(await listed()).of('dsh'), (await listed()).failures], [[['m1', 'm2']], []])
    await assert.rejects(move('pi'), { code: 'invalid-argument' })
    assert.equal(engineOf(await preferences('preferences/models', {})), 'dsh')
    await assert.rejects(rpc('partners/engines/pi/disconnect', {}))

    // A default model the user never chose goes along, there and back.
    installation.install()
    assert.equal((await status()).state, 'connected')
    await conductor.engine('dsh').setDefaultModel({ provider: 'mine', model: 'm2' })
    assert.equal((await preferences('preferences/default-model', {})).chosen, null)
    // The settings page and the model menu of a conversation share one set of starred models.
    await rpc('partners/model/favorite', { engine: 'dsh', provider: 'mine', model: 'm1', favorite: true })
    assert.deepEqual((await preferences('preferences/default-model', {})).favorites, [{ engine: 'dsh', provider: 'mine', model: 'm1' }])
    for (const engine of ['pi', 'dsh']) {
      await move(engine)
      assert.deepEqual((await preferences('preferences/default-model', {})).current, { engine, provider: 'mine', model: 'm2' })
    }

    // Moved with the default model and the last choice.
    await preferences('preferences/model/select', { engine: 'dsh', provider: 'mine', model: 'm2' })
    const moved = await move('pi')
    assert.deepEqual([engineOf(moved), moved.chosen], ['pi', { engine: 'pi', provider: 'mine', model: 'm2' }])
    assert.deepEqual([(await listed()).of('dsh'), (await listed()).of('pi')], [[], [['m1', 'm2']]])
    assert.deepEqual((await preferences('preferences/default-model', {})).current, { engine: 'pi', provider: 'mine', model: 'm2' })
    assert.ok(!readFileSync(join(registry.root, 'key-engines.json'), 'utf8').includes('hx-key'))
    await assert.rejects(preferences('preferences/provider/remove', { name: 'mine', revision: moved.revision }), { code: 'access-denied' }, 'the default model’s source')

    // A new conversation runs on it, with the user's key.
    const task = await rpc('tasks/draft', {})
    const events = []
    conductor.subscribe(task.id, event => events.push(event))
    await rpc('partners/send', { chatId: task.id, clientId: 'hx-1', text: 'hx 第一句' })
    await until(() => events.some(event => event.type === 'turn-end'), 'the turn', 30_000)
    assert.deepEqual([registry.session(task.id).engine, registry.messages(task.id).at(-1).content.text], ['pi', '收到：hx 第一句'])
    assert.equal(log.entries().findLast(entry => entry.turn).turn.model, 'vora-mine/m2')
    const { apiKey, models } = log.entries().findLast(entry => entry.loaded).loaded.providers['vora-mine']
    assert.deepEqual([apiKey, models[0].contextWindow > 0, models[0].input], ['hx-key', true, ['text']])

    // Back to DSH, and to Pi again: removing the key forgets that.
    const back = await move('dsh')
    assert.deepEqual([engineOf(back), back.chosen, (await listed()).of('dsh'), (await listed()).of('pi')], ['dsh', { engine: 'dsh', provider: 'mine', model: 'm2' }, [['m1', 'm2']], []])
    await move('pi')
    await preferences('preferences/model/select', { engine: 'dsh', provider: 'hx-stub', model: 'hx-stub-model' })
    const removed = await preferences('preferences/provider/remove', { name: 'mine', revision: back.revision })
    assert.equal(engineOf(removed), undefined)
    assert.equal(engineOf(await add(removed.revision)), 'dsh')
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    await runtime.stop()
  }
}
