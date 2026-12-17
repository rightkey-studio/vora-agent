import { readAssistantRules } from '../packages/dsh-assistant/dsh/context.js'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { customizedNavigation, orderedEntries, splitEntries } from '../packages/dsh-assistant/dsh/ui/app-nav-model.js'

import {
  ASSISTANT_PRESET,
  HiEvaPreferences,
  createAssistantRpcHandler,
  provisionAssistantPreset,
  readNavigationState,
  rewriteAssistantComposition,
  validateNavigationState,
  writeNavigationState,
  __test as assistantTest,
} from '../packages/dsh-assistant/dsh/index.js'
import {
  apply as applyRetiredMainAgent,
  inject as retiredMainAgentInject,
  RETIRED_MAIN_MESSAGE,
} from '../packages/dsh-assistant/dsh/agent.js'
import {
  resolveAssistantSettings,
} from '../packages/dsh-assistant/dsh/config.js'
import { PartnerError } from '../packages/dsh-assistant/core/partners/errors.js'

const NO_SHORTCUTS = Object.freeze([])

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const ASSISTANT_DIR = join(ROOT, 'packages', 'dsh-assistant')
const CONFIG_MODULE_URL = pathToFileURL(join(ASSISTANT_DIR, 'dsh', 'config.js')).href

const STANDARD_COMPOSITION = [
  '- id: tools',
  "  name: '@deepseek-ai/dsh-tools'",
  '- id: persona',
  "  name: '@deepseek-ai/dsh-persona'",
  '  config:',
  '    role: coding',
  '- id: compaction',
  "  name: '@deepseek-ai/dsh-compaction-basic'",
  '',
].join('\n')

const MANAGED_COMPOSITION = rewriteAssistantComposition(STANDARD_COMPOSITION)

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

async function createPresetDouble(root, options = {}) {
  const directory = join(root, 'presets', ASSISTANT_PRESET)
  const path = join(directory, 'agent.cordis.yml')
  const state = {
    copyCalls: 0,
    row: options.exists === false
      ? undefined
      : {
          id: ASSISTANT_PRESET,
          path,
          trust: options.trust ?? 'user',
          ...(options.broken === undefined ? {} : { broken: options.broken }),
        },
  }
  if (state.row !== undefined) {
    await mkdir(directory, { recursive: true })
    await writeFile(path, options.content ?? MANAGED_COMPOSITION)
  }
  const api = {
    async read(id) {
      if (id === 'standard') return STANDARD_COMPOSITION
      if (id !== ASSISTANT_PRESET || state.row === undefined) throw new Error('preset not found: ' + id)
      return readFile(path, 'utf8')
    },
    async list() {
      return state.row === undefined ? [] : [{ ...state.row }]
    },
    async copy(source, target, name) {
      assert.equal(source, 'standard')
      assert.equal(target, ASSISTANT_PRESET)
      assert.equal(name, 'Assistant')
      state.copyCalls += 1
      await mkdir(directory, { recursive: true })
      await writeFile(path, STANDARD_COMPOSITION)
      if (options.metadataObstacle === true) await mkdir(join(directory, 'preset.yml'))
      state.row = { id: ASSISTANT_PRESET, path, trust: 'user' }
    },
  }
  return { api, path, state }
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

async function checkStatePersistence() {
  await inTemporaryDirectory('dsh-assistant-navigation-', async (root) => {
    const parent = join(root, 'private')
    const path = join(parent, 'navigation.json')
    await mkdir(parent, { mode: 0o755 })
    const empty = { order: [], placement: {} }
    const moved = { order: ['dsh-news', 'dsh-workbench'], placement: { 'dsh-news': 'more', 'dsh-health': 'top' } }
    const initial = { version: 3, collapsed: { partners: false, projects: false, dialogues: false }, apps: empty }
    assert.deepEqual(await readNavigationState(path), initial)
    // Version 2 (the Codex group and the Vora | Codex home) migrates: the partners' folding and the products carry over.
    await writeFile(path, JSON.stringify({ version: 2, collapsed: { partners: true, codex: true }, apps: moved, home: 'codex' }), { mode: 0o600 })
    assert.deepEqual(await readNavigationState(path), { version: 3, collapsed: { partners: true, projects: false, dialogues: false }, apps: moved })
    await writeFile(path, JSON.stringify({ version: 2, collapsed: {}, apps: moved }), { mode: 0o600 })
    assert.deepEqual(await readNavigationState(path), { version: 3, collapsed: { partners: false, projects: false, dialogues: false }, apps: moved })
    // A file from before a group existed reads with that group expanded.
    await writeFile(path, JSON.stringify({ version: 3, collapsed: { dialogues: true }, apps: moved }), { mode: 0o600 })
    assert.deepEqual(await readNavigationState(path), { version: 3, collapsed: { partners: false, projects: false, dialogues: true }, apps: moved })
    await writeNavigationState({ version: 3, collapsed: { partners: true, projects: true, dialogues: false }, apps: moved }, path)
    assert.deepEqual(await readNavigationState(path), { version: 3, collapsed: { partners: true, projects: true, dialogues: false }, apps: moved })
    assert.equal((await lstat(path)).mode & 0o777, 0o600)
    const preferences = new HiEvaPreferences({ navigationFile: path })
    assert.deepEqual(await preferences.setNavigation({ collapsed: { partners: false, projects: true }, apps: moved }), { collapsed: { partners: false, projects: true, dialogues: false }, apps: moved })
    assert.deepEqual(await preferences.navigation(), { collapsed: { partners: false, projects: true, dialogues: false }, apps: moved })
    const entries = [
      { id: 'panel:plugins', placement: 'top' },
      { id: 'panel:schedules', placement: 'top' },
      { id: 'dsh-news', placement: 'more' },
    ]
    const ids = entries.map(entry => entry.id)
    const placement = Object.fromEntries(ids.map(id => [id, 'more']))
    for (const order of [ids, [...ids].reverse()]) {
      const apps = customizedNavigation(empty, entries, { order, placement })
      await preferences.setNavigation({ collapsed: initial.collapsed, apps })
      const saved = await preferences.navigation()
      assert.deepEqual(saved.apps, apps)
      const groups = splitEntries(entries, saved.apps)
      assert.deepEqual(groups.top, [])
      assert.deepEqual(groups.more.map(entry => entry.id), order)
    }
    const before = await readFile(path, 'utf8')
    for (const [state, field] of [
      [{ collapsed: { partners: 'yes' }, apps: empty }, /collapsed/],
      [{ collapsed: { partners: true, apps: false }, apps: empty }, /collapsed/],
      [{ collapsed: { partners: true, codex: true }, apps: empty }, /collapsed/],
      [{ collapsed: { partners: true, projects: 'no' }, apps: empty }, /collapsed/],
      [{ collapsed: {}, apps: { order: ['panel:'], placement: {} } }, /apps\.order/],
      [{ collapsed: {}, apps: { order: [], placement: { 'other:plugins': 'more' } } }, /apps\.placement/],
      [{ collapsed: { partners: true }, apps: { order: ['Not An Id'], placement: {} } }, /apps\.order/],
      [{ collapsed: { partners: true }, apps: { order: ['dsh-news', 'dsh-news'], placement: {} } }, /apps\.order/],
      [{ collapsed: { partners: true }, apps: { order: [], placement: { 'dsh-news': 'side' } } }, /apps\.placement/],
      [{ collapsed: { partners: true }, apps: { order: [] } }, /apps must contain exactly order and placement/],
    ]) {
      await assert.rejects(preferences.setNavigation(state), field)
    }
    assert.equal(await readFile(path, 'utf8'), before)
    // Damaged content and earlier layouts (the product grid's version 1, the older app navigation, a version 2 file
    // that is not one) read as the defaults and are replaced by the next write.
    for (const stale of [
      '{broken json',
      JSON.stringify({ version: 1, collapsed: { partners: true, apps: false } }),
      JSON.stringify({ version: 1, pinnedAppIds: ['dsh-workbench'], collapsed: false, recent: { 'dsh-workbench': 1 } }),
      JSON.stringify({ version: 2, collapsed: { partners: true } }),
    ]) {
      await writeFile(path, stale, { mode: 0o600 })
      assert.deepEqual(await preferences.navigation(), { collapsed: initial.collapsed, apps: empty })
      assert.deepEqual(await preferences.setNavigation({ collapsed: { partners: true }, apps: moved }), { collapsed: { partners: true, projects: false, dialogues: false }, apps: moved })
      assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), { version: 3, collapsed: { partners: true, projects: false, dialogues: false }, apps: moved })
      assert.equal((await lstat(path)).mode & 0o777, 0o600)
    }
    await rm(path)
    await mkdir(path)
    await assert.rejects(preferences.navigation(), /cannot read Assistant navigation state/)
  })
  for (const state of [
    null,
    { version: 3, collapsed: { partners: true, apps: true } },
    { version: 2, collapsed: { partners: true }, apps: { order: [], placement: {} } },
    { version: 1, collapsed: null },
    { version: 1, collapsed: { partners: true } },
    { version: 1, collapsed: { partners: true, apps: true, extra: true } },
    { version: 1, collapsed: { partners: 1, apps: true } },
  ]) assert.throws(() => validateNavigationState(state))
}

async function checkPresetProvisioning() {
  const failures = []
  const run = async (label, operation) => {
    try {
      await operation()
    } catch (error) {
      failures.push(new Error(`${label}: ${error.message}`, { cause: error }))
    }
  }

  await run('composition ownership', async () => {
    assert.equal(rewriteAssistantComposition(MANAGED_COMPOSITION), MANAGED_COMPOSITION)
    const legacy = MANAGED_COMPOSITION.replace('@dsh-plugins/dsh-assistant/agent', '@dsh-plugins/assistant/agent')
    assert.equal(rewriteAssistantComposition(legacy), MANAGED_COMPOSITION)
    assert.throws(() => rewriteAssistantComposition(legacy.replace("  name: '@dsh-plugins/assistant/agent'", "  name: '@dsh-plugins/assistant/agent'\n  disabled: true")), /unsupported/)
    assert.throws(() => rewriteAssistantComposition(legacy + "\n- id: duplicate\n  name: '@dsh-plugins/dsh-assistant/agent'\n"), /exactly one/)
    assert.match(MANAGED_COMPOSITION, /- id: assistant-identity\n  name: '@dsh-plugins\/dsh-assistant\/agent'/)
    assert.match(MANAGED_COMPOSITION, /- id: assistant-time-context\n  name: '@deepseek-ai\/dsh-time-context'\n  config:\n    refreshIntervalMs: 0/)
    assert.doesNotMatch(MANAGED_COMPOSITION, /- id: persona/)
    assert.throws(
      () => rewriteAssistantComposition("- id: assistant-identity\n  name: '@example/not-assistant'\n"),
      /not owned/,
    )
    assert.throws(
      () => rewriteAssistantComposition(MANAGED_COMPOSITION.replace(
        "  name: '@dsh-plugins/dsh-assistant/agent'",
        "  name: '@dsh-plugins/dsh-assistant/agent'\n  disabled: true",
      )),
    )
    assert.throws(() => rewriteAssistantComposition("- id: persona\n  name: '@example/persona'\n"), /expected DSH/)
    assert.throws(
      () => rewriteAssistantComposition(MANAGED_COMPOSITION.replace('    refreshIntervalMs: 0', '    refreshIntervalMs: 1000')),
      /unsupported/,
    )
    assert.throws(
      () => rewriteAssistantComposition(MANAGED_COMPOSITION + "- id: duplicate-time\n  name: '@deepseek-ai/dsh-time-context'\n"),
      /exactly one managed/,
    )
  })

  await run('disabled identity with an inline YAML comment', async () => {
    assert.throws(
      () => rewriteAssistantComposition(MANAGED_COMPOSITION.replace(
        "  name: '@dsh-plugins/dsh-assistant/agent'",
        "  name: '@dsh-plugins/dsh-assistant/agent'\n  disabled: true # still disabled",
      )),
    )
  })

  await run('duplicate persona with an intervening YAML comment', async () => {
    assert.throws(
      () => rewriteAssistantComposition(MANAGED_COMPOSITION + [
        '- id: persona',
        '  # comments do not change the row identity',
        "  name: '@deepseek-ai/dsh-persona'",
        '',
      ].join('\n')),
    )
  })

  await run('duplicate identity plugin with an intervening YAML comment', async () => {
    assert.throws(
      () => rewriteAssistantComposition(MANAGED_COMPOSITION + [
        '- id: second-identity',
        '  # name remains part of this top-level row',
        "  name: '@dsh-plugins/dsh-assistant/agent'",
        '',
      ].join('\n')),
    )
  })

  await run('fresh provisioning and idempotence', () => inTemporaryDirectory('dsh-assistant-preset-', async (root) => {
    const preset = await createPresetDouble(root, { exists: false })
    const path = await provisionAssistantPreset(preset.api)
    assert.equal(path, preset.path)
    assert.equal(preset.state.copyCalls, 1)
    assert.equal(await readFile(path, 'utf8'), MANAGED_COMPOSITION)
    assert.equal((await lstat(path)).mode & 0o777, 0o600)
    assert.match(await readFile(join(dirname(path), 'preset.yml'), 'utf8'), /^name: Assistant\n/)
    await provisionAssistantPreset(preset.api)
    assert.equal(preset.state.copyCalls, 1)
    assert.equal(await readFile(path, 'utf8'), MANAGED_COMPOSITION)
  }))

  await run('preset ownership conflicts', () => inTemporaryDirectory('dsh-assistant-preset-conflict-', async (root) => {
    const system = await createPresetDouble(join(root, 'system'), { trust: 'system' })
    await assert.rejects(provisionAssistantPreset(system.api), /occupied by a non-user preset/)

    const unmanaged = await createPresetDouble(join(root, 'unmanaged'), {
      content: STANDARD_COMPOSITION + '# user-owned change\n',
    })
    await assert.rejects(provisionAssistantPreset(unmanaged.api), /not managed/)

    const broken = await createPresetDouble(join(root, 'broken'), { broken: 'parse failed' })
    await assert.rejects(provisionAssistantPreset(broken.api), /Assistant preset is broken/)

    const misleading = await createPresetDouble(join(root, 'misleading'), {
      content: STANDARD_COMPOSITION + [
        '- id: unrelated-row',
        "  name: '@dsh-plugins/dsh-assistant/agent'",
        '',
      ].join('\n'),
    })
    await assert.rejects(provisionAssistantPreset(misleading.api), /not managed/)

    const duplicatePersona = await createPresetDouble(join(root, 'duplicate-persona'), {
      content: MANAGED_COMPOSITION + [
        '- id: persona',
        "  name: '@deepseek-ai/dsh-persona'",
        '',
      ].join('\n'),
    })
    await assert.rejects(provisionAssistantPreset(duplicatePersona.api), /not managed/)
  }))

  // Web 0.1.5 reads preset documents but cannot register plugin presets; a fresh Home copies the standard one (KB-145).
  await run('fresh Web 0.1.5 Home without preset registration', () => inTemporaryDirectory('dsh-assistant-preset-web-', async (root) => {
    const preset = await createPresetDouble(root, { exists: false })
    preset.api.readDocument = async id => ({ content: await preset.api.read(id) })
    await provisionAssistantPreset(preset.api)
    assert.equal(preset.state.copyCalls, 1)
    assert.equal(await readFile(preset.path, 'utf8'), MANAGED_COMPOSITION)
  }))

  await run('partial provisioning recovery', () => inTemporaryDirectory('dsh-assistant-preset-recovery-', async (root) => {
    const preset = await createPresetDouble(root, { exists: false, metadataObstacle: true })
    const metadataPath = join(dirname(preset.path), 'preset.yml')
    await assert.rejects(provisionAssistantPreset(preset.api), /not a regular file/)
    await rm(metadataPath, { recursive: true, force: true })
    await provisionAssistantPreset(preset.api)
    assert.match(await readFile(metadataPath, 'utf8'), /^name: Assistant\n/)
  }))

  if (failures.length > 0) {
    throw new AggregateError(failures, `${failures.length} Assistant preset cases failed`)
  }
}

// The retired Main's preset loads this plugin alone: every turn refuses with the way to Vora.
async function checkRetiredMainAgent() {
  assert.deepEqual(retiredMainAgentInject, ['systemPrompt'])
  const sections = []
  applyRetiredMainAgent({ effect(register) { register() }, systemPrompt: { section(value) { sections.push(value) } } })
  assert.equal(sections.length, 1)
  assert.throws(() => sections[0].text({ agent: { session: { header: { cwd: '/anywhere' } } } }), (error) => error.message === RETIRED_MAIN_MESSAGE)
  assert.match(RETIRED_MAIN_MESSAGE, /Vora/)
  assert.match(RETIRED_MAIN_MESSAGE, /Vora/)
}

async function checkRpcContract() {
  const values = {
    navigation: { collapsed: { partners: true }, apps: { order: [], placement: {} } },
    partners: { partners: [{ id: 'partner-a', name: 'hx-test-甲' }] },
  }
  // Partner chat endpoints go to the partner runtime's handler, with the payload and the request signal.
  const partnerCalls = []
  const partners = () => async (endpoint, payload, signal) => {
    partnerCalls.push([endpoint, payload, signal instanceof AbortSignal])
    if (endpoint === 'partners/send') throw new PartnerError('partner-unavailable', '伙伴已暂停，恢复后才能发送')
    return values.partners
  }
  const preferences = {
    async navigation() { return values.navigation },
    async setNavigation({ collapsed, apps }) {
      const state = validateNavigationState({ version: 3, collapsed, apps })
      return { collapsed: state.collapsed, apps: state.apps }
    },
  }
  // Context preview and usage read the DSH Session Vora's canonical session runs on, when it is open.
  let session = null
  const handler = createAssistantRpcHandler({ preferences, partners, mainSession: () => session, settings: () => resolveAssistantSettings({}) })
  assert.deepEqual(await handler('navigation/get', {}), { ok: true, value: values.navigation })
  assert.deepEqual(await handler('navigation/set', { collapsed: { partners: false }, apps: { order: ['dsh-news'], placement: { 'dsh-news': 'more' } } }), {
    ok: true,
    value: { collapsed: { partners: false, projects: false, dialogues: false }, apps: { order: ['dsh-news'], placement: { 'dsh-news': 'more' } } },
  })
  assert.deepEqual(await handler('partners/list', {}, new AbortController().signal), { ok: true, value: values.partners })
  assert.deepEqual(await handler('partners/send', { chatId: 'partner-a', clientId: 'c' }, new AbortController().signal), {
    ok: false,
    error: { code: 'partner-unavailable', message: '伙伴已暂停，恢复后才能发送', details: {} },
  })
  assert.deepEqual(partnerCalls, [['partners/list', {}, true], ['partners/send', { chatId: 'partner-a', clientId: 'c' }, true]])
  // The preset-based partner endpoints are gone: Vora reads the partner store only.
  assert.equal((await handler('partners/resolve', { presetId: 'standard', title: '标准模式' })).error.code, 'bad-request')
  const closed = (await handler('context/preview', {})).value
  assert.equal(closed.sent, null, 'nothing was sent while Vora\'s session is not open')
  assert.deepEqual(closed.preview.blocks.map(block => [block.id, block.target]), [
    ['agentRules', 'DSH 伙伴引擎 · Vora 主任务'], ['recordDestination', 'DSH 伙伴引擎 · Vora 主任务'],
    ['partnerPersona', 'DSH 伙伴引擎'], ['partnerMemory', 'DSH 伙伴引擎'],
    ['timeContext', 'DSH 伙伴引擎 · 每个模型步骤（所有伙伴）'],
  ])
  session = { snapshotEvents: () => [
    { type: 'system/message', data: { message: { content: [{ type: 'text', text: 'hx-Vora 的系统提示' }] } } },
    { type: 'request/header', data: { header: { tools: [], config: { model: 'hx-model' } } } },
    { type: 'user/message', data: { role: 'user', source: { kind: 'plugin', plugin: 'time-context', form: 'snapshot' }, content: [{ type: 'text', text: 'hx-较早的时间快照' }] } },
    { type: 'user/message', data: { role: 'user', source: { kind: 'plugin', plugin: 'time-context', form: 'snapshot' }, content: [{ type: 'text', text: 'hx-最近的时间快照' }] } },
    { type: 'assistant/message', seq: 3, time: 0, data: { usage: { inputTokens: 5, cacheReadTokens: 1, outputTokens: 2 } } },
  ] }
  const sent = (await handler('context/preview', {})).value.sent
  assert.equal(sent.blocks[0].text, 'hx-Vora 的系统提示')
  assert.deepEqual(sent.blocks.filter(block => block.slot === 'partner.time').map(block => [block.text, block.editable]), [['hx-最近的时间快照', false]], 'the clock reading of her latest step')
  assert.equal((await handler('context/usage', {})).value.requests, 1)
  const invalidCalls = [
    ['status', {}],
    ['main/resolve', {}],
    ['main/history', {}],
    ['main/new', { sessionId: 'main', generation: 1 }],
    ['context/preview', { extra: true }],
    ['navigation/get', { extra: true }],
    ['navigation/set', null],
    ['navigation/set', {}],
    ['navigation/set', { collapsed: { partners: true } }],
    // The home choice is gone with version 2: a payload still carrying it is refused.
    ['navigation/set', { collapsed: { partners: true }, apps: { order: [], placement: {} }, home: 'vora' }],
    ['navigation/set', { collapsed: { partners: 'yes' }, apps: { order: [], placement: {} } }],
    ['navigation/set', { collapsed: { codex: true }, apps: { order: [], placement: {} } }],
    ['navigation/set', { collapsed: { partners: true }, apps: { order: ['dsh-news'], placement: { 'dsh-news': 'pinned' } } }],
    ['navigation/set', { collapsed: { partners: true }, apps: { order: [], placement: {} }, extra: true }],
    ['unknown', {}],
  ]
  for (const [endpoint, payload] of invalidCalls) {
    const response = await handler(endpoint, payload)
    assert.equal(response.ok, false, endpoint)
    assert.equal(response.error.code, 'bad-request', endpoint)
    assert.deepEqual(response.error.details, { issues: [] })
    assert.equal(typeof response.error.message, 'string')
  }
  assert.equal((await handler('context/usage', { date: 'yesterday' })).error.code, 'command-error')

  const failed = createAssistantRpcHandler({ preferences: { async navigation() { throw new Error('broken state') } }, partners, mainSession: () => null })
  assert.deepEqual(await failed('navigation/get', {}), {
    ok: false,
    error: { code: 'command-error', message: 'broken state', details: {} },
  })
}

// Where navigation entries sit (DESIGN §7.1): each entry starts at its default (host panels at the top level, products in
// 更多), and 自定义导航 stores only what differs from those defaults.
function checkAppNavigationRules() {
  const workbench = { id: 'dsh-workbench', order: 10, placement: 'top' }
  const content = { id: 'dsh-content', order: 20, placement: 'top' }
  const health = { id: 'dsh-health', order: 30, placement: 'more' }
  const entries = [workbench, content, health]
  const ids = (list) => list.map((entry) => entry.id)
  const none = { order: [], placement: {} }

  assert.deepEqual(Object.fromEntries(Object.entries(splitEntries(entries, none)).map(([where, list]) => [where, ids(list)])), {
    top: ['dsh-workbench', 'dsh-content'],
    more: ['dsh-health'],
  })
  // A saved order leads; products never ordered (a new install) follow in registration order, and ids of products not
  // registered now are skipped.
  assert.deepEqual(ids(orderedEntries(entries, { order: ['dsh-content', 'dsh-gone', 'dsh-workbench'], placement: {} })), ['dsh-content', 'dsh-workbench', 'dsh-health'])
  assert.deepEqual(ids(splitEntries(entries, { order: [], placement: { 'dsh-health': 'top', 'dsh-content': 'more' } }).top), ['dsh-workbench', 'dsh-health'])

  // Only the moved product is stored; an untouched order is stored as none, so later products keep their own order.
  assert.deepEqual(customizedNavigation(none, entries, {
    order: ['dsh-workbench', 'dsh-content', 'dsh-health'],
    placement: { 'dsh-workbench': 'top', 'dsh-content': 'top', 'dsh-health': 'top' },
  }), { order: [], placement: { 'dsh-health': 'top' } })
  // Putting a product back where it declares drops its override.
  assert.deepEqual(customizedNavigation({ order: [], placement: { 'dsh-health': 'top' } }, entries, {
    order: ['dsh-workbench', 'dsh-content', 'dsh-health'],
    placement: { 'dsh-workbench': 'top', 'dsh-content': 'top', 'dsh-health': 'more' },
  }), { order: [], placement: {} })
  // A product absent from the panel keeps its saved place and placement.
  assert.deepEqual(customizedNavigation({ order: ['dsh-news', 'dsh-content', 'dsh-workbench'], placement: { 'dsh-news': 'more' } }, entries, {
    order: ['dsh-health', 'dsh-content', 'dsh-workbench'],
    placement: { 'dsh-workbench': 'top', 'dsh-content': 'top', 'dsh-health': 'more' },
  }), { order: ['dsh-news', 'dsh-health', 'dsh-content', 'dsh-workbench'], placement: { 'dsh-news': 'more' } })
}

async function checkClientContract() {
  // Text contracts read the source; the generated bundle runs in the sandbox below.
  const source = await readFile(join(ASSISTANT_DIR, 'dsh', 'client.source.js'), 'utf8')
  const bundle = await readFile(join(ASSISTANT_DIR, 'dsh', 'client.js'), 'utf8')
  assert.doesNotMatch(source, /function houseIcon\(h\)/)
  // The host's workspace tree gives way to this navigation; the projects are the host's workspaces, listed with their
  // tasks, and the host's own sessions are listed nowhere (partners-plan §4.3).
  assert.match(source, /slots\.inject\('sidebar\.workspaces', installWorkspaceBrowserComposition\)/)
  assert.match(source, /scope\.slots\.entries\('sidebar\.workspaces'\)/)
  assert.match(source, /return entry && entry\.component !== undefined/)
  assert.match(source, /scope\.slots\.register\(workspaceBrowserOptions\(next\), AssistantNavigation\)/)
  assert.doesNotMatch(source, /OfficialBrowser|hiddenSessionIds|sidebar\.workspaces\.directoryFlow|engineSessionIds/)
  assert.match(source, /workspaces\.list\.subscribe/)
  assert.match(source, /workspaces\.create\(\{ path: path \}\)/)
  assert.doesNotMatch(source, /dshp-assistant-session/)
  // The new conversation is a task's draft: the host's composer and its preset menu never show.
  assert.doesNotMatch(source, /conversation\.hero\.agentPreset|agentPresets|settings\.agentPreset|ASSISTANT_PRESET/)
  assert.match(source, /name: 'conversation\.hero\.options', id: 'assistant-new-task'/)
  assert.match(source, /call\('tasks\/draft', payload\)/)
  assert.doesNotMatch(source, /direct\/|assistantCodex|chooseHome|home: next\.home/)
  // The branch chip reads and switches only through the Host, and a refused switch lands on the chip (DESIGN.md §6.9).
  assert.match(source, /call\('git\/branches', \{ path: path \}\)/)
  assert.match(source, /call\('git\/switch', \{ path: path, branch: branch \}\)/)
  assert.match(source, /'aria-describedby': error \? 'dshp-hero-branch-error'/)
  assert.doesNotMatch(source, /h\(primitives\.Toast, \{ text: error/)
  // The retired Main has no entry on the page: no status, resolve or history call, no conversation decorations for it.
  assert.doesNotMatch(source, /call\('status'|main\/resolve|main\/history|main\/new|newClaim|rotateMain|inputTriggers/)
  assert.doesNotMatch(source, /conversation\.session\.header\.actions|conversation\.chat\.commandview|conversation\.chat\.contextPresentation|main\.conversation\.presentation|remote\.session/)
  assert.doesNotMatch(source, /dshp-assistant-history|dshp-assistant-new-context|data-dshp-assistant-glass|openSession\(/)
  // Product pages sit in the Vora panel over Vora; the companion is her chat.
  assert.match(source, /function AppStage\(props\)/)
  assert.match(source, /h\(PartnerChat, \{ store: chatStore, chatId: eva\.id, partner: eva, settings: props\.settings \}\)/)
  assert.doesNotMatch(source, /assistantMainView/, 'no client service for the voice assistant to open Vora (A-123)')
  assert.match(source, /\[data-dshp-assistant-conversation-companion="true"\] \.pc-bar\{padding-inline-end:100px\}/)
  assert.match(source, /connection\.rpc\.call\(CHANNEL, endpoint, payload, signal\)/)
  assert.doesNotMatch(source, /dshp-assistant-home|appsExpanded|dshp-assistant-app-more/)
  assert.match(source, /call\('partners\/list', \{\}\)/)
  // AC3: Vora lists the partner store; nothing in the sidebar is built from the preset roster.
  assert.doesNotMatch(source, /partners\/resolve|presetId/)
  assert.match(source, /scope\.slots\.register\(\{ name: 'main', key: PARTNER_PANEL, label: 'Vora 伙伴' \}, PartnerPanel\)/)
  assert.match(source, /scope\.layout\.selectPanel\(PARTNER_PANEL\)/)
  assert.match(source, /call\('navigation\/set', \{ collapsed: next\.collapsed, apps: next\.apps \}\)/)
  assert.doesNotMatch(source, /code: \['PTC 模式'/)
  assert.doesNotMatch(source, /sessions\.open\(/)
  assert.match(source, /@media\(prefers-reduced-motion:reduce\)\{\.dshp-assistant-group-toggle/)
  assert.match(source, /'data-dshp-ui-effect': 'glass'/)
  assert.match(source, /--dshp-glass-surface:/)
  assert.match(source, /\.dshp-assistant-browser,\.dshp-assistant-app-host,\[data-dshp-assistant-conversation-companion="true"\]\{--dshp-glass-base:/)
  assert.doesNotMatch(source, /:root\{--dshp-glass-base:/)
  assert.match(source, /backdrop-filter:var\(--dshp-glass-filter\)/)
  // Glass strength comes from dsh-theme's contract; without the theme the shell is the official solid surface, and the
  // theme owns the unsupported/reduced-transparency fallbacks.
  assert.match(source, /--dshp-glass-filter:var\(--sdsh-shell-filter,none\)/)
  assert.match(source, /var\(--sdsh-shell-opacity,100%\)/)
  // DESIGN.md §7.2: a product page has no band of the Assistant's own; its top bar is the transparent band row and only
  // the body it marks carries the stage material, so the product's title and tools share one row.
  assert.doesNotMatch(source, /dshp-stage-band/)
  assert.match(source, /\.dshp-assistant-app-surface\{[^}]*background:transparent/)
  assert.match(source, /\.dshp-assistant-app-surface \[data-vora-band\]\{[^}]*align-items:center;[^}]*height:var\(--vora-band,50px\);[^}]*padding-block:0;[^}]*background:transparent/)
  // The view tabs are the band's one segmented control (§6.4): a track on the row, the selected block its ::before,
  // clipped to the current tab the host tracks, sliding with clip-path; products draw no tab look of their own.
  assert.match(source, /\[data-vora-band-tabs\]\{position:relative;isolation:isolate;[^}]*padding:2px;[^}]*background:color-mix\(in srgb,var\(--vora-ink,[^)]*\)\) 6%,transparent\)\}/)
  assert.match(source, /\[data-vora-band-tabs\]::before\{[^}]*clip-path:inset\(2px calc\(var\(--dshp-band-track,100%\) - var\(--dshp-band-thumb-x,0px\) - var\(--dshp-band-thumb-w,0px\)\) 2px var\(--dshp-band-thumb-x,0px\)/)
  assert.match(source, /\[data-dshp-band-current="sliding"\]::before\{transition:clip-path /)
  assert.match(source, /function trackBandTabs\(root\)/)
  assert.match(source, /trackBandTabs\(hostRef\.current\)/)
  assert.match(source, /\.dshp-assistant-app-surface \[data-vora-stage-panel\]\{[^}]*background:var\(--vora-stage,/)
  // KB-306: body > :not(#root) carries ID-specificity no-drag on macOS and Windows; the full-viewport hero portal
  // layer must reset to initial !important so it contributes no region, while its direct children stay no-drag.
  assert.match(source, /\.dshp-partner-panel\.dshp-hero-layer\{[^}]*-webkit-app-region:initial!important/)
  assert.match(source, /\.dshp-hero-layer>\*\{[^}]*-webkit-app-region:no-drag/)
  assert.doesNotMatch(source, /var\(--dshp-glass-base\) 58%/, 'the header shares the page surface')
  assert.doesNotMatch(source, /@supports not \(\(backdrop-filter|prefers-reduced-transparency/)
  assert.match(source, /@media\(forced-colors:active\)/)
  assert.doesNotMatch(source, /document\.querySelector\('\[data-slot="(?:main\.)?conversation"\]'/)
  assert.doesNotMatch(source, /scope\.layout\.selectPanel\(null\)/)
  assert.match(source, /window\.removeEventListener\('focus', onFocus\)/)
  assert.match(source, /removeCss\(\)/)
  assert.doesNotMatch(source, /New conversation/)
  assert.doesNotMatch(source, /\bfetch\s*\(/)
  assert.doesNotMatch(source, /\b(?:window\.)?alert\s*\(/)
  assert.doesNotMatch(source, /slots\.inject\('conversation\.session'/)

  let definition
  const rpcCalls = []
  const sandbox = {
    console: { error() {} },
    document: {
      createElement() { return { dataset: {}, remove() {} } },
      head: { appendChild() {} },
      querySelector() { return null },
      addEventListener() {},
      removeEventListener() {},
    },
    setTimeout,
    // The bundled drag-and-drop library (motion) schedules its frame loop through these at load time.
    queueMicrotask,
    HTMLElement: class {},
    AbortController,
    AbortSignal,
    clearTimeout,
    // The roster's slow poll never fires within a check.
    setInterval() { return 0 },
    clearInterval() {},
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      addEventListener() {},
      removeEventListener() {},
    },
  }
  runInNewContext(bundle, sandbox, { filename: 'assistant-client.js' })
  assert.notEqual(definition, undefined)

  const hookStateQueue = []
  // Effects run only while a check asks for them: the client keeps its own reference to useEffect.
  let runningEffects = false
  const react = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) {
      const nextProps = { ...(props ?? {}) }
      const key = nextProps.key ?? null
      delete nextProps.key
      if (children.length === 1) nextProps.children = children[0]
      else if (children.length > 1) nextProps.children = children
      return { type, key, props: nextProps }
    },
    cloneElement(element, props, ...children) {
      const nextProps = { ...element.props, ...(props ?? {}) }
      const key = nextProps.key ?? element.key ?? null
      delete nextProps.key
      if (children.length === 1) nextProps.children = children[0]
      else if (children.length > 1) nextProps.children = children
      return { type: element.type, key, props: nextProps }
    },
    isValidElement(value) {
      return value !== null && typeof value === 'object' && Object.hasOwn(value, 'type') && Object.hasOwn(value, 'props')
    },
    useEffect(effect) { if (runningEffects) effect() },
    useLayoutEffect() {},
    useRef(value) { return { current: value } },
    useState(value) { return [hookStateQueue.length > 0 ? hookStateQueue.shift() : typeof value === 'function' ? value() : value, () => {}] },
    useSyncExternalStore(_subscribe, snapshot) { return snapshot() },
    // The bundled chat controls (Radix, Hugeicons) and the navigation's drag library (motion) only define components at load time.
    Component: class {},
    PureComponent: class {},
    createContext(value) { return { Provider: 'ContextProvider', Consumer: 'ContextConsumer', _currentValue: value } },
    forwardRef(render) { return render },
    memo(component) { return component },
    useContext(context) { return context._currentValue },
    useCallback(callback) { return callback },
    useMemo(factory) { return factory() },
    Children: { map: (children, visit) => [].concat(children ?? []).map(visit), toArray: children => [].concat(children ?? []), only: child => child, count: children => [].concat(children ?? []).length },
  }
  const jsx = (type, { children, ...props } = {}, key) => react.createElement(type, key === undefined ? props : { ...props, key }, ...(children === undefined ? [] : [].concat(children)))
  const module = definition.factory((id) => {
    if (id === 'react') return react
    if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: react.Fragment }
    if (id === 'react-dom') return { createPortal(children) { return children } }
    if (id === '@deepseek-ai/dsh-client-ui-primitives') {
      return {
        Menu: 'Menu',
        Modal: 'Modal',
        Toast: 'Toast',
        Tooltip: 'Tooltip',
        MarkdownText: 'MarkdownText',
        IconAgentPresetOutline16: 'IconAgentPresetOutline16',
        IconChevronDownOutline14: 'IconChevronDownOutline14',
        IconWarningOutline16: 'IconWarningOutline16',
      }
    }
    throw new Error('unexpected client dependency: ' + id)
  })
  let rejectNextNavigationSave = false
  // While an array, each navigation/set waits until the test settles it with 'ok' or 'fail', in the order sent.
  let heldNavigationSaves = null
  const opened = []
  const selectedPanels = []
  const sessions = {
    list: {
      getSnapshot() { return { byId: { main: {}, 'partner-standard': {}, 'partner-reviewer': {} } } },
      subscribe() { return () => {} },
    },
    async refresh() {},
    async refreshProjections() {},
  }
  const officialStore = {}
  const officialInject = () => ({})
  function WorkspaceBrowser() { return null }
  const uiWorkspace = {
    openSession(sessionId) { opened.push(sessionId) },
    startSession() { startedSessions += 1 },
    async pickDirectory() { return pickedDirectory },
  }
  let pickedDirectory = null
  const createdWorkspaces = []
  const projects = [{ workspaceId: 'workspace-a', path: '/tmp/hx-project', title: 'hx-项目' }]
  const registrations = []
  const provided = {}
  const rpcPayloads = []
  const officialWorkspaceEntry = {
    component: WorkspaceBrowser,
    options: { registrant: '@deepseek-ai/dsh-client-ui-workspace' },
    store: officialStore,
    inject: officialInject,
    locale: 'workspace',
  }
  const slots = {
    entries(name) { return name === 'sidebar.workspaces' ? [officialWorkspaceEntry] : [] },
    inject(_name, install) {
      const result = install()
      if (result && typeof result[Symbol.iterator] === 'function') {
        for (const _cleanup of result) {}
      }
    },
    register(options, component) {
      registrations.push({ options, component })
      return () => {}
    },
    subscribe() { return () => {} },
  }
  // Another plugin asking for a new task before the page may start one is refused, not queued.
  let earlyTask
  let startedSessions = 0
  module.apply({
    provide(name, value) {
      provided[name] = value
      if (name === 'assistantTasks') earlyTask = value.startNew({ engine: 'codex' }).then(() => 'resolved', (error) => error.message)
    },
    inject(_dependencies, activate) {
      activate({
        connection: {
          rpc: {
            async call(_channel, endpoint, payload) {
              rpcCalls.push(endpoint)
              rpcPayloads.push({ endpoint, payload })
              if (endpoint === 'partners/list') {
                return {
                  ok: true,
                  value: {
                    partners: [
                      { id: 'partner-eva', kind: 'default', name: 'Vora', description: '', running: false, updatedAt: 1, preview: null },
                      { id: 'partner-b', kind: 'custom', name: 'hx-test-乙', description: '', running: true, updatedAt: 1, preview: { role: 'assistant', text: '**你好**\n\n- 世界', images: 0 } },
                    ],
                  },
                }
              }
              if (endpoint === 'tasks/list') {
                return {
                  ok: true,
                  value: {
                    tasks: [
                      { id: 'task-dialogue', kind: 'dialogue', title: 'hx-对话任务', project: null, running: false, engine: 'dsh', updatedAt: 3, preview: null },
                      { id: 'task-project', kind: 'project', title: 'hx-项目任务', project: { name: 'hx-project', path: '/tmp/hx-project' }, running: false, engine: 'codex', updatedAt: 2, preview: null },
                      { id: 'task-gone', kind: 'project', title: '', project: { name: 'hx-gone', path: '/tmp/hx-gone' }, running: true, engine: 'dsh', updatedAt: 1, preview: null },
                    ],
                  },
                }
              }
              if (endpoint === 'tasks/draft') return { ok: true, value: { id: 'draft-1', kind: payload.workingDir ? 'project' : 'dialogue', title: '', project: null, running: false, engine: 'dsh', updatedAt: 0, preview: null } }
              if (endpoint === 'navigation/get') return { ok: true, value: { collapsed: { partners: false, projects: false, dialogues: false }, apps: { order: [], placement: {} } } }
              if (endpoint === 'navigation/set') {
                if (heldNavigationSaves !== null) {
                  const outcome = await new Promise((resolve) => heldNavigationSaves.push(resolve))
                  return outcome === 'fail'
                    ? { ok: false, error: { message: 'navigation write failed' } }
                    : { ok: true, value: { collapsed: payload.collapsed, apps: payload.apps } }
                }
                if (rejectNextNavigationSave) {
                  rejectNextNavigationSave = false
                  return { ok: false, error: { message: 'navigation write failed' } }
                }
                return { ok: true, value: { collapsed: payload.collapsed, apps: payload.apps } }
              }
              throw new Error('unexpected endpoint: ' + endpoint)
            },
          },
        },
        shortcuts: { catalog: { subscribe() { return () => {} }, getSnapshot() { return NO_SHORTCUTS } } },
        effect(register) { register() },
        locale: { bind(namespace) { return (key) => namespace + ':' + key } },
        sessions,
        uiWorkspace,
        layout: { beginNavigation() { return new AbortController().signal }, selectPanel(id) { selectedPanels.push(id) } },
        workspaces: {
          list: {
            getSnapshot() { return { items: projects, archivedSessionIds: [], phase: 'ready' } },
            subscribe() { return () => {} },
          },
          async create(input) {
            createdWorkspaces.push(input)
            return { workspaceId: 'workspace-new', path: input.path }
          },
        },
        slots,
      })
    },
  })
  assert.equal(typeof provided.assistantApps?.register, 'function')
  assert.equal(typeof provided.assistantApps?.open, 'function')
  assert.deepEqual(Object.keys(provided), ['assistantApps', 'assistantEvaChat', 'assistantTasks'], 'the Assistant client provides the product page registry, Vora\'s chat and new tasks for another plugin to use')
  assert.equal(provided.assistantTasks.version, 1)
  assert.deepEqual(Object.keys(provided.assistantTasks), ['version', 'startNew'])
  assert.equal(await earlyTask, '现在不能新建对话')
  await assert.rejects(provided.assistantTasks.startNew({ engine: 7 }), /engine 必须是引擎 ID/)
  assert.equal(provided.assistantEvaChat.version, 1)
  assert.equal(typeof provided.assistantEvaChat.getSnapshot(), 'function', 'the chat is a component while the partner UI runs')
  assert.equal(typeof provided.assistantEvaChat.subscribe(() => {}), 'function')
  const workspaceRegistration = registrations.find((entry) => entry.options.name === 'sidebar.workspaces')
  assert.notEqual(workspaceRegistration, undefined)
  assert.equal(workspaceRegistration.options.store, officialStore)
  assert.equal(workspaceRegistration.options.inject, officialInject)
  assert.equal(workspaceRegistration.options.locale, 'workspace')
  assert.equal(workspaceRegistration.options.children, undefined)
  assert.notEqual(workspaceRegistration.component, WorkspaceBrowser)
  await new Promise((resolve) => setImmediate(resolve))

  assert.deepEqual(registrations.map((entry) => entry.options.name).sort(), ['conversation.hero.options', 'main', 'sidebar.session.action', 'sidebar.workspaces', 'vora.models.sources'])
  // The new conversation is a task's draft, drawn over the hero in place of the host's composer.
  const heroRegistration = registrations.find((entry) => entry.options.name === 'conversation.hero.options')
  assert.equal(heroRegistration.options.id, 'assistant-new-task')
  // The official 新会话 button gives way to the 新对话 row: the outermost layer empties its seat, and mounting is the
  // host's word that this page may start sessions.
  const newChatSeat = registrations.find((entry) => entry.options.name === 'sidebar.session.action')
  assert.ok(newChatSeat.options.order < 0, 'the outermost layer, above any other plugin\'s wrapper')

  // Radix primitives need their own React context, which this renderer does not run: they stay opaque nodes named
  // after the primitive, and only their children are rendered.
  const primitiveName = (type) => (typeof type === 'function' && /^(DropdownMenu|Checkbox)/.test(type.displayName ?? type.name) ? type.displayName ?? type.name : null)

  function renderClientElement(value) {
    if (Array.isArray(value)) return value.map(renderClientElement)
    if (!react.isValidElement(value)) return value
    if (primitiveName(value.type)) return { type: primitiveName(value.type), key: value.key, props: { ...value.props, children: renderClientElement(value.props.children) } }
    if (typeof value.type === 'function') return renderClientElement(value.type(value.props))
    const props = {}
    for (const [name, property] of Object.entries(value.props)) props[name] = renderClientElement(property)
    return { type: value.type, key: value.key, props }
  }

  function findClientElement(value, predicate) {
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = findClientElement(item, predicate)
        if (found !== undefined) return found
      }
      return undefined
    }
    if (!react.isValidElement(value)) return undefined
    if (predicate(value)) return value
    for (const property of Object.values(value.props)) {
      const found = findClientElement(property, predicate)
      if (found !== undefined) return found
    }
    return undefined
  }

  function findClientElements(value, predicate, found = []) {
    if (Array.isArray(value)) {
      for (const item of value) findClientElements(item, predicate, found)
      return found
    }
    if (!react.isValidElement(value)) return found
    if (predicate(value)) found.push(value)
    for (const property of Object.values(value.props)) findClientElements(property, predicate, found)
    return found
  }

  const sidebar = (wide = true) => renderClientElement(workspaceRegistration.component({ wide }))

  // Every product starts in 更多, even one that asks for the top level; only 自定义导航 brings a product out.
  provided.assistantApps.register({ id: 'workbench', label: '工作台', order: 10, placement: 'top', component() { return null } })
  provided.assistantApps.register({ id: 'news', label: '资讯热点', order: 40, component() { return null } })
  // An action entry (连接手机) opens its own surface: it is placed like a product but never becomes the active page.
  let actionTrigger
  const disposeAction = provided.assistantApps.register({ id: 'phone', label: '连接手机', order: 90, select(options) { actionTrigger = options } })
  assert.equal(provided.assistantApps.getSnapshot().entries.find((entry) => entry.id === 'phone').placement, 'more')
  assert.throws(() => provided.assistantApps.open('phone'), /page is not registered/)
  assert.throws(() => provided.assistantApps.register({ id: 'both', label: 'x', component() { return null }, select() {} }), /exactly one/)
  assert.equal(actionTrigger, undefined)
  disposeAction()
  const wideSidebar = sidebar()
  const groups = findClientElements(wideSidebar, (element) => element.props['data-dshp-assistant-group'] !== undefined)
  assert.deepEqual(groups.map((group) => [group.props['data-dshp-assistant-group'], group.props['aria-label'], group.props['data-expanded']]), [
    ['partners', '伙伴', 'true'],
    ['projects', '项目', 'true'],
    ['dialogues', '对话', 'true'],
  ])
  // 项目 lists the host's projects, then the folders of tasks whose project is gone, each with its tasks; 对话 lists
  // the tasks with no folder. An untitled task reads as 新任务, a running one shows the lamp.
  const projectRows = findClientElements(wideSidebar, (element) => element.props['data-dshp-assistant-project'] !== undefined)
  assert.deepEqual(projectRows.map((row) => row.props['data-dshp-assistant-project']), ['/tmp/hx-project', '/tmp/hx-gone'])
  assert.deepEqual(projectRows.map((row) => findClientElements(row, (element) => element.props['data-dshp-assistant-task'] !== undefined).map((task) => task.props['data-dshp-assistant-task'])), [['task-project'], ['task-gone']])
  assert.deepEqual(findClientElements(projectRows[1], (element) => element.props.className === 'dshp-assistant-task-title').map((element) => element.props.children), ['新任务'])
  assert.equal(findClientElements(projectRows[1], (element) => element.props['aria-label'] === '正在回复').length, 1)
  const dialogueGroup = findClientElement(wideSidebar, (element) => element.props['data-dshp-assistant-group'] === 'dialogues')
  assert.deepEqual(findClientElements(dialogueGroup, (element) => element.props['data-dshp-assistant-task'] !== undefined).map((task) => task.props['data-dshp-assistant-task']), ['task-dialogue'])
  // The host's own sessions are no task: nothing of the host's tree is drawn.
  assert.equal(findClientElements(wideSidebar, (element) => element.type === WorkspaceBrowser).length, 0)
  // Products sit in 更多 above the partners; none is placed out on its own.
  const productRows = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-nav-row')
  assert.deepEqual(productRows.map((row) => row.props['data-dshp-assistant-app'] ?? (row.props['data-more'] === '' ? 'more' : null)), ['more'])
  assert.ok(findClientElement(wideSidebar, (element) => element.props.className === 'dshp-nav-rows') !== undefined)
  // The rows' gliding hover lives in its own list, so it never answers for 新对话 above it.
  const glideList = findClientElement(wideSidebar, (element) => element.props.className === 'dshp-nav-rows-list')
  assert.ok(glideList !== undefined && findClientElement(glideList, (element) => element.props.className === 'dshp-nav-glide') !== undefined)
  // AC3: Vora lists exactly the partner store's roster.
  const partnerRows = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-assistant-partner')
  assert.deepEqual(partnerRows.map((row) => row.props['data-dshp-assistant-partner']), ['partner-eva', 'partner-b'])
  const partnerNames = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-assistant-partner-name')
  assert.deepEqual(partnerNames.map((element) => element.props.children), ['Vora', 'hx-test-乙'])
  const avatarTones = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-assistant-avatar')
  assert.deepEqual([...new Set(avatarTones.map((element) => element.props['data-tone']))], ['eva', 'placeholder'])
  const previews = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-assistant-partner-preview')
  assert.deepEqual(previews.map((element) => element.props.children), ['', '你好 - 世界'], 'previews read as plain words')
  const partnerGroup = findClientElement(wideSidebar, (element) => element.props['data-dshp-assistant-group'] === 'partners')
  assert.equal(findClientElements(partnerGroup, (element) => element.props['aria-label'] === '正在回复').length, 1, 'a running partner shows the lamp')
  assert.equal(findClientElements(wideSidebar, (element) => element.props.title !== undefined && element.props.className?.startsWith?.('dshp-nav')).length, 0)

  // A partner opens in the plugin's own main panel; no DSH session is selected for it.
  partnerRows[1].props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(selectedPanels, ['assistant-partner'])
  assert.deepEqual(opened, [])
  assert.ok(registrations.some((entry) => entry.options.name === 'main' && entry.options.key === 'assistant-partner'))

  // A product page opens from 更多 in the same panel, over Vora; no DSH session is resolved or opened for it, and 更多
  // shows as current while the open product sits in it.
  const workbenchItem = findClientElement(wideSidebar, (element) => element.props['data-dshp-assistant-app'] === 'workbench')
  workbenchItem.props.onSelect({ currentTarget: {} })
  assert.equal(provided.assistantApps.getSnapshot().activeId, 'workbench')
  assert.deepEqual(selectedPanels, ['assistant-partner', 'assistant-partner'])
  const withApp = sidebar()
  assert.equal(findClientElement(withApp, (element) => element.props['data-more'] === '').props['data-active'], true)
  assert.deepEqual(opened, [])

  function groupToggle(surface, id) {
    const group = findClientElement(surface, (element) => element.props['data-dshp-assistant-group'] === id)
    const body = findClientElement(group, (element) => element.props.id === 'dshp-assistant-group-' + id)
    body.props.ref.current = { offsetHeight: 120 }
    return findClientElement(group, (element) => element.props.className === 'dshp-assistant-group-toggle')
  }
  let toggle = groupToggle(sidebar(), 'partners')
  assert.equal(toggle.props['aria-expanded'], true)
  assert.equal(toggle.props['aria-controls'], 'dshp-assistant-group-partners')
  toggle.props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(JSON.parse(JSON.stringify(rpcPayloads.findLast((entry) => entry.endpoint === 'navigation/set')?.payload)), {
    collapsed: { partners: true, projects: false, dialogues: false },
    apps: { order: [], placement: {} },
  })
  const collapsedSurface = sidebar()
  assert.equal(findClientElement(collapsedSurface, (element) => element.props['data-dshp-assistant-group'] === 'partners').props['data-expanded'], 'false')
  const avatarButtons = findClientElements(collapsedSurface, (element) => element.props.className === 'dshp-assistant-avatar-button')
  assert.deepEqual(avatarButtons.map((element) => element.props['aria-label']), ['Vora', 'hx-test-乙'])

  function navigationView() {
    const surface = sidebar()
    const expanded = findClientElement(surface, (element) => element.props['data-dshp-assistant-group'] === 'partners').props['data-expanded']
    const notice = findClientElements(surface, (element) => element.props.className === 'dshp-assistant-error')[0]
    return { partners: expanded, error: notice?.props.children ?? null }
  }
  function toggleGroup(id) {
    groupToggle(sidebar(), id).props.onClick()
  }
  async function settleNavigationSave(outcome) {
    while (heldNavigationSaves.length === 0) await new Promise((resolve) => setImmediate(resolve))
    heldNavigationSaves.shift()(outcome)
    await new Promise((resolve) => setImmediate(resolve))
  }

  // A failed write reverts the group to the last state the Host confirmed and surfaces the error.
  rejectNextNavigationSave = true
  toggleGroup('partners')
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(navigationView(), { partners: 'false', error: 'navigation write failed' })

  // The next confirmed write clears the failure it supersedes.
  toggleGroup('partners')
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(navigationView(), { partners: 'true', error: null })

  // Every write carries the whole state, so an older failure is covered by the newer write still in flight.
  heldNavigationSaves = []
  toggleGroup('partners')
  toggleGroup('partners')
  await settleNavigationSave('fail')
  assert.deepEqual(navigationView(), { partners: 'true', error: null })
  await settleNavigationSave('ok')
  assert.deepEqual(navigationView(), { partners: 'true', error: null })

  // When the newest write fails, the view returns to the last write the Host confirmed (the folded group).
  toggleGroup('partners')
  toggleGroup('partners')
  await settleNavigationSave('ok')
  assert.deepEqual(navigationView(), { partners: 'true', error: null })
  await settleNavigationSave('fail')
  assert.deepEqual(navigationView(), { partners: 'false', error: 'navigation write failed' })
  heldNavigationSaves = null
  toggleGroup('partners')
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(navigationView(), { partners: 'true', error: null })

  // The 56px rail shows 更多 for the products, then Vora.
  const railSurface = sidebar(false)
  assert.equal(findClientElements(railSurface, (element) => element.props['data-dshp-assistant-group'] !== undefined).length, 0)
  assert.deepEqual(
    findClientElements(railSurface, (element) => element.type === 'button').map((element) => element.props['data-dshp-assistant-partner'] ?? element.props['data-dshp-assistant-app'] ?? element.props['aria-label']),
    ['更多', 'partner-eva'],
  )

  // The new conversation's target: where its draft works and on which engine it starts.
  function heroTarget() {
    hookStateQueue.push({ fake: 'composer stack' })
    const fragment = heroRegistration.component({})
    const heroTask = [].concat(fragment.props.children).find((child) => child?.props?.target !== undefined)
    hookStateQueue.length = 0
    return heroTask
  }
  const target = () => { const { workingDir, engine } = heroTarget().props.target; return JSON.parse(JSON.stringify({ workingDir, engine })) }
  // Starting a task waits for the host's word that sessions may start; before it, every way to start one does nothing.
  const actionButton = (label) => findClientElement(sidebar(), (element) => element.type === 'button' && element.props['aria-label'] === label)
  assert.equal(actionButton('新对话'), undefined)
  assert.equal(actionButton('在 hx-项目 里新建任务'), undefined)
  assert.equal(startedSessions, 0)
  runningEffects = true
  newChatSeat.component({})
  runningEffects = false
  // 对话's 「+」 starts a dialogue, a project's 「+」 a task in that folder; dsh-vora's 用本机 Codex starts one on Codex.
  actionButton('新对话').props.onClick()
  assert.equal(startedSessions, 1)
  assert.deepEqual(target(), { workingDir: null, engine: null })
  actionButton('在 hx-项目 里新建任务').props.onClick()
  assert.equal(startedSessions, 2)
  assert.deepEqual(target(), { workingDir: '/tmp/hx-project', engine: null })
  await provided.assistantTasks.startNew({ engine: 'codex' })
  assert.equal(startedSessions, 3)
  assert.deepEqual(target(), { workingDir: null, engine: 'codex' })
  const requests = new Set([heroTarget().key])
  actionButton('新对话').props.onClick()
  requests.add(heroTarget().key)
  assert.equal(requests.size, 2, 'every request to start a task remounts the draft')
  // 添加文件夹 registers the chosen folder with the host and starts a task there; a cancelled chooser does nothing.
  pickedDirectory = null
  actionButton('添加文件夹').props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(startedSessions, 4)
  pickedDirectory = '/tmp/hx-new'
  actionButton('添加文件夹').props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(JSON.parse(JSON.stringify(createdWorkspaces)), [{ path: '/tmp/hx-new' }])
  assert.equal(startedSessions, 5)
  assert.deepEqual(target(), { workingDir: '/tmp/hx-new', engine: null })

  // The draft asks the Host for the chosen folder's draft task, on the requested engine; its composer heads with the
  // folder picker: 对话, the host's projects, 添加文件夹….
  await provided.assistantTasks.startNew({ engine: 'codex' })
  const heroTask = heroTarget()
  runningEffects = true
  hookStateQueue.push('/tmp/hx-project', null, '')
  heroTask.type(heroTask.props)
  runningEffects = false
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(JSON.parse(JSON.stringify(rpcPayloads.findLast((entry) => entry.endpoint === 'tasks/draft').payload)), { workingDir: '/tmp/hx-project', engine: 'codex' })
  hookStateQueue.push('/tmp/hx-project', { path: '/tmp/hx-project', task: { id: 'draft-1' }, error: '' }, '')
  const ready = heroTask.type(heroTask.props)
  const composer = findClientElement(ready, (element) => element.props.chatId === 'draft-1')
  assert.notEqual(composer, undefined)
  // The draft's dialogs and menus open over the whole window: the hero hands the composer a portal layer in the
  // document's body, not the composer strip, which would clip a dialog and leave its scrim a band across the page.
  const layer = findClientElement(ready, (element) => element.props.className === 'dshp-partner-panel dshp-hero-layer')
  assert.notEqual(layer, undefined, 'the hero portals its overlays into a window-wide layer')
  const picker = findClientElement(composer.props.head, (element) => element.props.path === '/tmp/hx-project' && Array.isArray(element.props.projects))
  const menu = picker.type(picker.props)
  assert.deepEqual(JSON.parse(JSON.stringify(menu.props.items.map((item) => [item.id, item.label, item.note ?? null]))), [
    ['dshp-dialogue', '对话', null],
    ['/tmp/hx-project', 'hx-项目', '当前'],
    ['dshp-add-folder', '添加文件夹…', null],
  ])
  // A draft the Host refuses says why and leads to the models.
  hookStateQueue.push(null, { path: null, task: null, error: 'hx-没有可用模型' }, '')
  const refused = renderClientElement(heroTask.type(heroTask.props))
  assert.ok(findClientElement(refused, (element) => element.props.children === '没能准备新任务：hx-没有可用模型') !== undefined)
  hookStateQueue.length = 0

  // A task opens in the partner panel; the host's session is never opened for it.
  findClientElement(sidebar(), (element) => element.props['data-dshp-assistant-task'] === 'task-dialogue').props.onClick()
  assert.equal(selectedPanels.at(-1), 'assistant-partner')
  assert.equal(provided.assistantApps.getSnapshot().activeId, null, 'a task opens over the product page')
  assert.deepEqual(opened, [])
  assert.ok(!rpcCalls.some((endpoint) => endpoint.startsWith('direct/')), 'the Codex sessions are gone')

  assert.deepEqual(rpcCalls.slice(0, 3), [
    'partners/list',
    'tasks/list',
    'navigation/get',
  ])
}

async function checkPackageContract() {
  const packageJson = JSON.parse(await readFile(join(ASSISTANT_DIR, 'package.json'), 'utf8'))
  assert.equal(packageJson.name, '@dsh-plugins/dsh-assistant')
  assert.equal(packageJson.type, 'module')
  assert.deepEqual(packageJson.exports, {
    '.': './dsh/index.js',
    './dsh': './dsh/index.js',
    './agent': './dsh/agent.js',
    './client': './dsh/client.js',
    './package.json': './package.json',
  })
  assert.deepEqual(packageJson.dsh.bundle, { patch: './cordis.patch.yml' })
  assert.deepEqual(packageJson.dsh.client, { inject: [], platform: 'web', immediately: true })
  assert.equal(packageJson.dsh.meta.id, 'assistant')
  assert.equal(packageJson.dsh.meta.name, 'dsh-assistant')
  assert.deepEqual(
    packageJson.dsh.meta.configSchema.fields.map((field) => ({ key: field.key, type: field.type })),
    [{ key: 'thinkingSuggestions', type: 'boolean' }, { key: 'agentRules', type: 'textarea' }, { key: 'recordDestination', type: 'textarea' }, { key: 'partnerPersona', type: 'textarea' }, { key: 'partnerMemory', type: 'textarea' }],
  )

  const patch = await readFile(join(ASSISTANT_DIR, 'cordis.patch.yml'), 'utf8')
  const patchLines = patch.split('\n').filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'))
  assert.deepEqual(patchLines, [
    '- insert:',
    '    - id: dsh-assistant',
    "      name: '@dsh-plugins/dsh-assistant'",
  ])

  for (const file of ['index.js', 'client.js', 'config.js', 'agent.js']) {
    const result = spawnSync(process.execPath, ['--check', join(ASSISTANT_DIR, 'dsh', file)], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    assert.equal(result.status, 0, result.stderr)
  }
}

const checks = [
  ['configuration defaults and fail-closed parsing', checkConfiguration],
  ['Vora preferences', checkStatePersistence],
  ['retired Main preset provisioning and ownership conflicts', checkPresetProvisioning],
  ['retired Main preset refusing turns', checkRetiredMainAgent],
  ['RPC payload and error contract', checkRpcContract],
  ['product entry placement and customize rules', checkAppNavigationRules],
  ['Client slots, product pages over Vora, and navigation contract', checkClientContract],
  ['package metadata, exports, and Cordis patch', checkPackageContract],
]

const failures = []
for (const [label, check] of checks) {
  try {
    await check()
    console.log('assistant check ok: ' + label)
  } catch (error) {
    failures.push(error)
    console.error('assistant check failed: ' + label)
    console.error(error)
  }
}

if (failures.length > 0) {
  throw new AggregateError(failures, `${failures.length} Assistant check group(s) failed`)
}

console.log('assistant checks passed')
