import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAssistantSettings } from '../packages/partners/config.js'
import { assistantContext, readAssistantRules } from '../packages/partners/context.js'

// Vora's settings (the rules of prompts/rules.json with the user's overrides) and
// the context preview built from them.
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CONFIG_MODULE_URL = new URL('../packages/partners/config.js', import.meta.url).href

async function inTemporaryDirectory(prefix, operation) {
  const path = await mkdtemp(join(tmpdir(), prefix))
  try {
    return await operation(path)
  } finally {
    await rm(path, { recursive: true, force: true })
  }
}

async function isolatedSettings(setup) {
  return inTemporaryDirectory('dsh-assistant-settings-', async (root) => {
    const home = join(root, 'home')
    await mkdir(home, { recursive: true, mode: 0o700 })
    await setup?.(home)
    const source = [
      `const config = await import(${JSON.stringify(CONFIG_MODULE_URL)})`,
      'process.stdout.write(JSON.stringify(config.cachedAssistantSettings()))',
    ].join('\n')
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval', source], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, HOME: home, DSH_PLUGINS_HOME: join(home, '.dsh-plugins') },
    })
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout)
  })
}

async function writeIsolatedConfig(home, value) {
  const directory = join(home, '.dsh-plugins')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  await writeFile(join(directory, 'config.json'), value, { mode: 0o600 })
}

async function checkConfiguration() {
  const defaults = () => ({ enabled: true, agentRules: readAssistantRules().find(r => r.key === 'agentRules').text, recordDestination: readAssistantRules().find(r => r.key === 'recordDestination').text, partnerPersona: readAssistantRules().find(r => r.key === 'partnerPersona').text, partnerMemory: readAssistantRules().find(r => r.key === 'partnerMemory').text, thinkingSuggestions: true })
  assert.deepEqual(resolveAssistantSettings({}), defaults())
  // Keys no rule declares are ignored: the retired persona and profile, an old switch for the plugin.
  assert.deepEqual(resolveAssistantSettings({
    plugins: { assistant: { enabled: false } },
    assistant: { persona: '  calm  ', userProfile: '\n user \t', partnerPersona: '  hx-身份  ', thinkingSuggestions: false },
  }), { ...defaults(), partnerPersona: 'hx-身份', thinkingSuggestions: false })
  assert.equal(resolveAssistantSettings({ assistant: { partnerPersona: 'x'.repeat(1000) } }).partnerPersona.length, 1000)
  assert.throws(
    () => resolveAssistantSettings({ assistant: { partnerPersona: 'x'.repeat(1001) } }),
    /不能超过 1000 字/,
  )
  assert.equal(resolveAssistantSettings({ plugins: { assistant: { enabled: 'yes' } } }).enabled, true)

  assert.deepEqual(await isolatedSettings(), defaults())
  assert.deepEqual(await isolatedSettings(async (home) => {
    await writeIsolatedConfig(home, JSON.stringify({
      assistant: { persona: '  patient  ', partnerMemory: '  hx-记忆  ' },
    }))
  }), { ...defaults(), partnerMemory: 'hx-记忆' })
  assert.deepEqual(await isolatedSettings(async (home) => {
    await writeIsolatedConfig(home, '{not json')
  }), { enabled: false, thinkingSuggestions: false })
  assert.deepEqual(await isolatedSettings(async (home) => {
    await writeIsolatedConfig(home, JSON.stringify({ assistant: { partnerPersona: 'x'.repeat(1001) } }))
  }), { enabled: false, thinkingSuggestions: false })
}

function checkContextPreview() {
  // Preview without an open session: nothing was sent yet, and every block names where it goes.
  const closed = assistantContext(resolveAssistantSettings({}), null)
  assert.equal(closed.sent, null)
  assert.deepEqual(closed.preview.blocks.map(block => [block.id, block.target]), [
    ['agentRules', 'DSH 伙伴引擎 · Vora 主任务'], ['recordDestination', 'DSH 伙伴引擎 · Vora 主任务'],
    ['partnerPersona', 'DSH 伙伴引擎'], ['partnerMemory', 'DSH 伙伴引擎'],
    ['timeContext', 'DSH 伙伴引擎 · 每个模型步骤（所有伙伴）'],
  ])
  const session = { snapshotEvents: () => [
    { type: 'system/message', data: { message: { content: [{ type: 'text', text: 'hx-Vora 的系统提示' }] } } },
    { type: 'request/header', data: { header: { tools: [], config: { model: 'hx-model' } } } },
    { type: 'user/message', data: { role: 'user', source: { kind: 'plugin', plugin: 'time-context', form: 'snapshot' }, content: [{ type: 'text', text: 'hx-较早的时间快照' }] } },
    { type: 'user/message', data: { role: 'user', source: { kind: 'plugin', plugin: 'time-context', form: 'snapshot' }, content: [{ type: 'text', text: 'hx-最近的时间快照' }] } },
  ] }
  const { sent } = assistantContext(resolveAssistantSettings({}), session)
  assert.equal(sent.blocks[0].text, 'hx-Vora 的系统提示')
  assert.deepEqual(sent.blocks.filter(block => block.slot === 'partner.time').map(block => [block.text, block.editable]), [['hx-最近的时间快照', false]], 'the clock reading of her latest step')
}

await checkConfiguration()
checkContextPreview()
console.log('assistant passed: rule defaults, user overrides, length limits and unreadable settings failing closed; the context preview with and without an open session')
