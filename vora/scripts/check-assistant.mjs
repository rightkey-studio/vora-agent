import { readAssistantRules } from '../packages/dsh-assistant/dsh/context.js'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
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
  readAssistantState,
  readNavigationState,
  readPinnedWorkspaceState,
  retiredMainSessionIds,
  rewriteAssistantComposition,
  validateAssistantState,
  validateNavigationState,
  validatePinnedWorkspaceState,
  writeNavigationState,
  writePinnedWorkspaceState,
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
  // The retired Main's state file is only read: it names the DSH Sessions hidden with Eva's own.
  await inTemporaryDirectory('dsh-assistant-state-', async (root) => {
    const path = join(root, 'state.json')
    assert.deepEqual(await readAssistantState(path), assistantTest.INITIAL_STATE)
    assert.deepEqual(await retiredMainSessionIds(path), [])
    await writeFile(path, JSON.stringify({ version: 1, activeSessionId: 'active', candidateSessionId: 'candidate', retiringSessionId: null, generation: 4, ignored: true }))
    assert.deepEqual(await readAssistantState(path), { version: 1, activeSessionId: 'active', candidateSessionId: 'candidate', retiringSessionId: null, generation: 4 })
    assert.deepEqual(await retiredMainSessionIds(path), ['active', 'candidate'])
    const before = await readFile(path, 'utf8')
    await writeFile(path, '{broken json', { mode: 0o600 })
    await assert.rejects(readAssistantState(path), /invalid; refusing to overwrite/)
    assert.deepEqual(await retiredMainSessionIds(path), [], 'an unreadable state file hides nothing and breaks nothing')
    assert.notEqual(before, await readFile(path, 'utf8'))
  })

  await inTemporaryDirectory('dsh-assistant-pins-', async (root) => {
    const parent = join(root, 'private')
    const path = join(parent, 'pins.json')
    await mkdir(parent, { mode: 0o755 })
    assert.deepEqual(await readPinnedWorkspaceState(path), { version: 1, workspaceIds: [] })
    await writePinnedWorkspaceState({ version: 1, workspaceIds: ['workspace-a', 'workspace-b'], ignored: true }, path)
    assert.deepEqual(await readPinnedWorkspaceState(path), {
      version: 1,
      workspaceIds: ['workspace-a', 'workspace-b'],
    })
    assert.equal((await lstat(parent)).mode & 0o777, 0o700)
    assert.equal((await lstat(path)).mode & 0o777, 0o600)
    assert.deepEqual((await readdir(parent)).sort(), ['pins.json'])
    const before = await readFile(path, 'utf8')
    await assert.rejects(
      writePinnedWorkspaceState({ version: 1, workspaceIds: ['duplicate', 'duplicate'] }, path),
      /unique/,
    )
    assert.equal(await readFile(path, 'utf8'), before)
    await writeFile(path, '{broken json', { mode: 0o600 })
    const broken = await readFile(path, 'utf8')
    await assert.rejects(readPinnedWorkspaceState(path), /invalid; refusing to overwrite/)
    const preferences = new HiEvaPreferences({ pinsFile: path, navigationFile: join(parent, 'navigation.json') })
    await assert.rejects(preferences.setPinnedWorkspaces(['workspace-c']), /invalid; refusing to overwrite/)
    assert.equal(await readFile(path, 'utf8'), broken)
  })

  await inTemporaryDirectory('dsh-assistant-navigation-', async (root) => {
    const parent = join(root, 'private')
    const path = join(parent, 'navigation.json')
    await mkdir(parent, { mode: 0o755 })
    const empty = { order: [], placement: {} }
    const moved = { order: ['dsh-news', 'dsh-workbench'], placement: { 'dsh-news': 'more', 'dsh-health': 'top' } }
    assert.deepEqual(await readNavigationState(path), { version: 2, collapsed: { partners: false }, apps: empty })
    await writeNavigationState({ version: 2, collapsed: { partners: true }, apps: moved }, path)
    assert.deepEqual(await readNavigationState(path), { version: 2, collapsed: { partners: true }, apps: moved })
    assert.equal((await lstat(path)).mode & 0o777, 0o600)
    const preferences = new HiEvaPreferences({ pinsFile: join(parent, 'pins.json'), navigationFile: path })
    assert.deepEqual(await preferences.setNavigation({ collapsed: { partners: false }, apps: moved }), { collapsed: { partners: false }, apps: moved })
    assert.deepEqual(await preferences.navigation(), { collapsed: { partners: false }, apps: moved })
    const before = await readFile(path, 'utf8')
    for (const [state, field] of [
      [{ collapsed: { partners: 'yes' }, apps: empty }, /collapsed/],
      [{ collapsed: { partners: true, apps: false }, apps: empty }, /collapsed/],
      [{ collapsed: { partners: true }, apps: { order: ['Not An Id'], placement: {} } }, /apps\.order/],
      [{ collapsed: { partners: true }, apps: { order: ['dsh-news', 'dsh-news'], placement: {} } }, /apps\.order/],
      [{ collapsed: { partners: true }, apps: { order: [], placement: { 'dsh-news': 'side' } } }, /apps\.placement/],
      [{ collapsed: { partners: true }, apps: { order: [] } }, /apps must contain exactly order and placement/],
    ]) {
      await assert.rejects(preferences.setNavigation(state), field)
    }
    assert.equal(await readFile(path, 'utf8'), before)
    // Damaged content and earlier layouts (the product grid's version 1, the older app navigation) read as the
    // defaults and are replaced by the next write.
    for (const stale of [
      '{broken json',
      JSON.stringify({ version: 1, collapsed: { partners: true, apps: false } }),
      JSON.stringify({ version: 1, pinnedAppIds: ['dsh-workbench'], collapsed: false, recent: { 'dsh-workbench': 1 } }),
    ]) {
      await writeFile(path, stale, { mode: 0o600 })
      assert.deepEqual(await preferences.navigation(), { collapsed: { partners: false }, apps: empty })
      assert.deepEqual(await preferences.setNavigation({ collapsed: { partners: true }, apps: moved }), { collapsed: { partners: true }, apps: moved })
      assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), { version: 2, collapsed: { partners: true }, apps: moved })
      assert.equal((await lstat(path)).mode & 0o777, 0o600)
    }
    await rm(path)
    await mkdir(path)
    await assert.rejects(preferences.navigation(), /cannot read Assistant navigation state/)
  })
  for (const state of [
    null,
    { version: 2, collapsed: { partners: true, apps: true } },
    { version: 1, collapsed: null },
    { version: 1, collapsed: { partners: true } },
    { version: 1, collapsed: { partners: true, apps: true, extra: true } },
    { version: 1, collapsed: { partners: 1, apps: true } },
  ]) assert.throws(() => validateNavigationState(state))

  const invalidStates = [
    null,
    [],
    { ...assistantTest.INITIAL_STATE, version: 2 },
    { ...assistantTest.INITIAL_STATE, activeSessionId: '' },
    { ...assistantTest.INITIAL_STATE, generation: -1 },
    { ...assistantTest.INITIAL_STATE, generation: 1 },
    { ...assistantTest.INITIAL_STATE, activeSessionId: 'active', generation: 0 },
    { ...assistantTest.INITIAL_STATE, retiringSessionId: 'retiring' },
    { ...assistantTest.INITIAL_STATE, candidateSessionId: 'same', retiringSessionId: 'other' },
    { ...assistantTest.INITIAL_STATE, activeSessionId: 'same', candidateSessionId: 'same' },
  ]
  for (const [index, state] of invalidStates.entries()) assert.throws(() => validateAssistantState(state), `invalid state case ${index + 1} was accepted`)

  const invalidPinsStates = [
    null,
    [],
    { version: 2, workspaceIds: [] },
    { version: 1, workspaceIds: 'workspace-a' },
    { version: 1, workspaceIds: [''] },
    { version: 1, workspaceIds: ['same', 'same'] },
    { version: 1, workspaceIds: Array.from({ length: 101 }, (_, index) => `workspace-${index}`) },
  ]
  for (const state of invalidPinsStates) assert.throws(() => validatePinnedWorkspaceState(state))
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

// The retired Main's preset loads this plugin alone: every turn refuses with the way to Eva.
async function checkRetiredMainAgent() {
  assert.deepEqual(retiredMainAgentInject, ['systemPrompt'])
  const sections = []
  applyRetiredMainAgent({ effect(register) { register() }, systemPrompt: { section(value) { sections.push(value) } } })
  assert.equal(sections.length, 1)
  assert.throws(() => sections[0].text({ agent: { session: { header: { cwd: '/anywhere' } } } }), (error) => error.message === RETIRED_MAIN_MESSAGE)
  assert.match(RETIRED_MAIN_MESSAGE, /HiEva/)
  assert.match(RETIRED_MAIN_MESSAGE, /Eva/)
}

async function checkRpcContract() {
  const values = {
    pins: { workspaceIds: ['workspace-a'] },
    navigation: { collapsed: { partners: true }, apps: { order: [], placement: {} } },
    partners: { partners: [{ id: 'partner-a', name: 'hx-test-甲' }], engineSessionIds: ['native-a'] },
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
      const state = validateNavigationState({ version: 2, collapsed, apps })
      return { collapsed: state.collapsed, apps: state.apps }
    },
    async pinnedWorkspaces() { return values.pins },
    async setPinnedWorkspaces(workspaceIds) {
      return { workspaceIds: validatePinnedWorkspaceState({ version: 1, workspaceIds }).workspaceIds }
    },
  }
  // Context preview and usage read the DSH Session Eva's canonical session runs on, when it is open.
  let session = null
  const handler = createAssistantRpcHandler({ preferences, partners, mainSession: () => session, settings: () => resolveAssistantSettings({}) })
  assert.deepEqual(await handler('navigation/get', {}), { ok: true, value: values.navigation })
  assert.deepEqual(await handler('navigation/set', { collapsed: { partners: false }, apps: { order: ['dsh-news'], placement: { 'dsh-news': 'more' } } }), {
    ok: true,
    value: { collapsed: { partners: false }, apps: { order: ['dsh-news'], placement: { 'dsh-news': 'more' } } },
  })
  assert.deepEqual(await handler('partners/list', {}, new AbortController().signal), { ok: true, value: values.partners })
  assert.deepEqual(await handler('partners/send', { partnerId: 'partner-a', clientId: 'c' }, new AbortController().signal), {
    ok: false,
    error: { code: 'partner-unavailable', message: '伙伴已暂停，恢复后才能发送', details: {} },
  })
  assert.deepEqual(partnerCalls, [['partners/list', {}, true], ['partners/send', { partnerId: 'partner-a', clientId: 'c' }, true]])
  // The preset-based partner endpoints are gone: HiEva reads the partner store only.
  assert.equal((await handler('partners/resolve', { presetId: 'standard', title: '标准模式' })).error.code, 'bad-request')
  assert.deepEqual(await handler('pins/list', {}), { ok: true, value: values.pins })
  assert.deepEqual(await handler('pins/set', { workspaceIds: ['workspace-b'] }), {
    ok: true,
    value: { workspaceIds: ['workspace-b'] },
  })
  const closed = (await handler('context/preview', {})).value
  assert.equal(closed.sent, null, 'nothing was sent while Eva\'s session is not open')
  assert.deepEqual(closed.preview.blocks.map(block => [block.id, block.target]), [
    ['agentRules', 'DSH 伙伴引擎 · Eva 主任务'], ['recordDestination', 'DSH 伙伴引擎 · Eva 主任务'],
    ['partnerPersona', 'DSH 伙伴引擎'], ['partnerMemory', 'DSH 伙伴引擎'],
    ['timeContext', 'DSH 伙伴引擎 · 每个模型步骤（所有伙伴）'],
  ])
  session = { snapshotEvents: () => [
    { type: 'system/message', data: { message: { content: [{ type: 'text', text: 'hx-Eva 的系统提示' }] } } },
    { type: 'request/header', data: { header: { tools: [], config: { model: 'hx-model' } } } },
    { type: 'user/message', data: { role: 'user', source: { kind: 'plugin', plugin: 'time-context', form: 'snapshot' }, content: [{ type: 'text', text: 'hx-较早的时间快照' }] } },
    { type: 'user/message', data: { role: 'user', source: { kind: 'plugin', plugin: 'time-context', form: 'snapshot' }, content: [{ type: 'text', text: 'hx-最近的时间快照' }] } },
    { type: 'assistant/message', seq: 3, time: 0, data: { usage: { inputTokens: 5, cacheReadTokens: 1, outputTokens: 2 } } },
  ] }
  const sent = (await handler('context/preview', {})).value.sent
  assert.equal(sent.blocks[0].text, 'hx-Eva 的系统提示')
  assert.deepEqual(sent.blocks.filter(block => block.slot === 'partner.time').map(block => [block.text, block.editable]), [['hx-最近的时间快照', false]], 'the clock reading of her latest step')
  assert.equal((await handler('context/usage', {})).value.requests, 1)
  const invalidCalls = [
    ['status', {}],
    ['main/resolve', {}],
    ['main/history', {}],
    ['main/new', { sessionId: 'main', generation: 1 }],
    ['context/preview', { extra: true }],
    ['pins/list', null],
    ['pins/list', { extra: true }],
    ['pins/set', null],
    ['pins/set', {}],
    ['pins/set', { workspaceIds: 'workspace-a' }],
    ['pins/set', { workspaceIds: ['same', 'same'] }],
    ['pins/set', { workspaceIds: [], extra: true }],
    ['navigation/get', { extra: true }],
    ['navigation/set', null],
    ['navigation/set', {}],
    ['navigation/set', { collapsed: { partners: true } }],
    ['navigation/set', { collapsed: { partners: 'yes' }, apps: { order: [], placement: {} } }],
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

  const failed = createAssistantRpcHandler({ preferences: { async pinnedWorkspaces() { throw new Error('broken state') } }, partners, mainSession: () => null })
  assert.deepEqual(await failed('pins/list', {}), {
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
  assert.match(source, /function mainIcon\(h\)/)
  assert.match(source, /M14\.1706 20\.8905C18\.3536 20\.6125/)
  assert.doesNotMatch(source, /function houseIcon\(h\)/)
  assert.match(source, /slots\.inject\('sidebar\.workspaces', installWorkspaceBrowserComposition\)/)
  assert.match(source, /scope\.slots\.entries\('sidebar\.workspaces'\)/)
  assert.match(source, /return entry && entry\.component !== undefined/)
  assert.match(source, /mapReactElements\(OriginalBrowser\(browserProps\)/)
  assert.match(source, /element\.type !== primitives\.Menu/)
  assert.match(source, /label: pinned \? '取消置顶' : '置顶'/)
  assert.match(source, /element\.props\.onClose\(\)/)
  assert.match(source, /name !== 'sidebar\.workspaces\.directoryFlow'/)
  assert.match(source, /h\(entry\.component, Object\.assign\(\{\}, injected, owner\)\)/)
  assert.match(source, /group\.dataset\.dshpPinned = workspace && pinnedIds\.has\(workspace\.workspaceId\) \? 'true' : 'false'/)
  assert.match(source, /var observer = new MutationObserver\(arrange\)/)
  assert.match(source, /officialRoot\.insertBefore\(header, officialRoot\.firstElementChild\)/)
  assert.equal((source.match(/OriginalBrowser\(browserProps\)/g) ?? []).length, 1)
  assert.match(source, /'置顶'/)
  assert.doesNotMatch(source, /管理置顶项目/)
  assert.doesNotMatch(source, /dshp-assistant-pinned-manage/)
  assert.doesNotMatch(source, /dshp-assistant-pins-modal/)
  assert.match(source, /workspaces\.list\.subscribe/)
  assert.match(source, /call\('pins\/list', \{\}\)/)
  assert.match(source, /call\('pins\/set', \{ workspaceIds: workspaceIds \}\)/)
  assert.doesNotMatch(source, /dshp-assistant-project-row/)
  assert.doesNotMatch(source, /dshp-assistant-session/)
  assert.match(source, /slots\.inject\('conversation\.hero\.agentPreset'/)
  assert.match(source, /name: 'conversation\.hero\.agentPreset', id: 'assistant-hero-context', priority: -10/)
  // The branch chip reads and switches only through the Host, and a refused switch lands on the chip (DESIGN.md §6.9).
  assert.match(source, /call\('git\/branches', \{ path: path \}\)/)
  assert.match(source, /call\('git\/switch', \{ path: path, branch: branch \}\)/)
  assert.match(source, /'aria-describedby': error \? 'dshp-hero-branch-error'/)
  assert.doesNotMatch(source, /h\(primitives\.Toast, \{ text: error/)
  assert.match(source, /preset\.id !== ASSISTANT_PRESET/)
  assert.match(source, /scope\.remote\.agentPresets\.list/)
  assert.match(source, /scope\.remote\.agentPresets\.select/)
  // The retired Main has no entry on the page: no status, resolve or history call, no conversation decorations for it.
  assert.doesNotMatch(source, /call\('status'|main\/resolve|main\/history|main\/new|newClaim|rotateMain|inputTriggers/)
  assert.doesNotMatch(source, /conversation\.session\.header\.actions|conversation\.chat\.commandview|conversation\.chat\.contextPresentation|main\.conversation\.presentation|remote\.session/)
  assert.doesNotMatch(source, /dshp-assistant-history|dshp-assistant-new-context|data-dshp-assistant-glass|openSession\(/)
  // Product pages sit in the HiEva panel over Eva; the companion is her chat.
  assert.match(source, /function AppStage\(props\)/)
  assert.match(source, /h\(PartnerChat, \{ store: chatStore, partnerId: eva\.id, partner: eva, settings: props\.settings \}\)/)
  assert.doesNotMatch(source, /assistantMainView/, 'no client service for the voice assistant to open Eva (A-123)')
  assert.match(source, /\[data-dshp-assistant-conversation-companion="true"\] \.pc-bar\{padding-inline-end:100px\}/)
  assert.match(source, /connection\.rpc\.call\(CHANNEL, endpoint, payload, signal\)/)
  assert.doesNotMatch(source, /dshp-assistant-home|appsExpanded|dshp-assistant-app-more/)
  assert.match(source, /call\('partners\/list', \{\}\)/)
  // AC3: HiEva lists the partner store; nothing in the sidebar is built from the preset roster.
  assert.doesNotMatch(source, /partners\/resolve|presetId/)
  assert.match(source, /scope\.slots\.register\(\{ name: 'main', key: PARTNER_PANEL, label: 'HiEva 伙伴' \}, PartnerPanel\)/)
  assert.match(source, /scope\.layout\.selectPanel\(PARTNER_PANEL\)/)
  assert.match(source, /call\('navigation\/set', \{ collapsed: next\.collapsed, apps: next\.apps \}\)/)
  assert.match(source, /scope\.locale\.bind\('settings\.agentPreset'\)/)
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
  assert.match(source, /backdrop-filter:var\(--sdsh-page-filter,none\)/)
  assert.match(source, /box-shadow:var\(--sdsh-page-shadow,none\)/)
  assert.doesNotMatch(source, /var\(--dshp-glass-base\) 58%/, 'the header shares the page surface')
  assert.doesNotMatch(source, /@supports not \(\(backdrop-filter|prefers-reduced-transparency/)
  assert.match(source, /@media\(forced-colors:active\)/)
  assert.doesNotMatch(source, /document\.querySelector\('\[data-slot="(?:main\.)?conversation"\]'/)
  assert.doesNotMatch(source, /scope\.layout\.selectPanel\(null\)/)
  assert.match(source, /'data-dshp-assistant-preset': true/)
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
    useEffect() {},
    useLayoutEffect() {},
    useRef(value) { return { current: value } },
    useState(value) { return [hookStateQueue.length > 0 ? hookStateQueue.shift() : value, () => {}] },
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
  let rejectNextPinSave = false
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
  const officialSessionSnapshot = {
    ids: ['main', 'partner-standard', 'workspace-session'],
    current: 'main',
    byId: {
      main: { id: 'main', blank: false },
      'partner-standard': { id: 'partner-standard', blank: false },
      'workspace-session': { id: 'workspace-session', blank: false },
    },
  }
  const hiddenSessionSnapshots = []
  const officialUseSessions = (selector) => selector(officialSessionSnapshot)
  let renamedWorkspace = 0
  let deletedWorkspace = 0
  let closedWorkspaceMenu = 0
  function ProjectRowItem(props) {
    return react.createElement(
      'div',
      { role: 'treeitem' },
      react.createElement('Menu', {
        open: true,
        items: [
          { id: 'rename', label: '重命名' },
          { id: 'delete', label: '删除工作区', danger: true },
        ],
        onClose() { closedWorkspaceMenu += 1 },
        onSelect(id) {
          if (id === 'rename') props.actions.rename()
          if (id === 'delete') props.actions.delete()
        },
      }),
    )
  }
  function WorkspaceTree(props) {
    hiddenSessionSnapshots.push(props.list)
    return react.createElement(
      'div',
      { role: 'tree' },
      react.createElement(ProjectRowItem, {
        group: { workspaceId: 'workspace-a', label: 'Workspace A' },
        actions: {
          rename() { renamedWorkspace += 1 },
          delete() { deletedWorkspace += 1 },
        },
        onToggle() {},
        onCreate() {},
      }),
    )
  }
  // DSH 0.2.1: the browser reads useSessions once and hands the tree a derived list.
  function WorkspaceBrowser(props) {
    const list = props.useSessions((snapshot) => snapshot)
    return react.createElement(
      'div',
      null,
      react.createElement(WorkspaceTree, {
        workspaces: [{ workspaceId: 'workspace-a' }],
        list,
        onRenameRequest() {},
        onDeleteRequest() {},
        setGroupExpanded() {},
      }),
    )
  }
  const registrations = []
  const provided = {}
  const rpcPayloads = []
  const officialWorkspaceEntry = {
    component: WorkspaceBrowser,
    options: { registrant: '@deepseek-ai/dsh-client-ui-workspace' },
    children: { 'sidebar.workspaces.directoryFlow': { kind: 'single', scope: 'root' } },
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
  module.apply({
    provide(name, value) { provided[name] = value },
    inject(_dependencies, activate) {
      activate({
        connection: {
          rpc: {
            async call(_channel, endpoint, payload) {
              rpcCalls.push(endpoint)
              rpcPayloads.push({ endpoint, payload })
              if (endpoint === 'pins/list') {
                return { ok: true, value: { workspaceIds: [] } }
              }
              if (endpoint === 'pins/set') {
                if (rejectNextPinSave) {
                  rejectNextPinSave = false
                  return { ok: false, error: { message: 'pins write failed' } }
                }
                return { ok: true, value: { workspaceIds: payload.workspaceIds } }
              }
              if (endpoint === 'partners/list') {
                return {
                  ok: true,
                  value: {
                    partners: [
                      { id: 'partner-eva', kind: 'default', name: 'Eva', description: '', running: false, updatedAt: 1, preview: null },
                      { id: 'partner-b', kind: 'custom', name: 'hx-test-乙', description: '', running: true, updatedAt: 1, preview: { role: 'assistant', text: '**你好**\n\n- 世界', images: 0 } },
                    ],
                    engineSessionIds: ['partner-standard', 'main'],
                  },
                }
              }
              if (endpoint === 'navigation/get') return { ok: true, value: { collapsed: { partners: false }, apps: { order: [], placement: {} } } }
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
        get(name) {
          if (name === 'uiWorkspace') return { openSession(sessionId) { opened.push(sessionId) } }
          return undefined
        },
        locale: { bind(namespace) { return (key) => namespace + ':' + key } },
        sessions,
        layout: { beginNavigation() { return new AbortController().signal }, selectPanel(id) { selectedPanels.push(id) } },
        workspaces: {
          list: {
            getSnapshot() { return { items: [], archivedSessionIds: [], phase: 'ready' } },
            subscribe() { return () => {} },
          },
        },
        slots,
      })
    },
  })
  assert.equal(typeof provided.assistantApps?.register, 'function')
  assert.equal(typeof provided.assistantApps?.open, 'function')
  assert.deepEqual(Object.keys(provided), ['assistantApps', 'assistantEvaChat'], 'the Assistant client provides the product page registry and Eva\'s chat for another plugin to mount')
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

  assert.deepEqual(registrations.map((entry) => entry.options.name).sort(), ['conversation.hero.agentPreset', 'main', 'sidebar.session.action', 'sidebar.workspaces'])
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

  function renderWorkspaceMenu() {
    const rendered = renderClientElement(workspaceRegistration.component({ wide: true, useSessions: officialUseSessions }))
    return findClientElement(rendered, (element) => (
      element.type === 'Menu'
      && Array.isArray(element.props.items)
      && element.props.items.some((item) => item.id === 'delete')
    ))
  }

  renderWorkspaceMenu()
  renderWorkspaceMenu()
  assert.deepEqual(hiddenSessionSnapshots.at(-1).ids, ['workspace-session'])
  assert.equal(hiddenSessionSnapshots.at(-1), hiddenSessionSnapshots.at(-2), 'one store snapshot must map to one filtered list')
  assert.equal(hiddenSessionSnapshots.at(-1).byId['partner-standard'].id, 'partner-standard')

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
  const wideSidebar = renderClientElement(workspaceRegistration.component({ wide: true, useSessions: officialUseSessions }))
  const groups = findClientElements(wideSidebar, (element) => element.props['data-dshp-assistant-group'] !== undefined)
  assert.deepEqual(groups.map((group) => [group.props['data-dshp-assistant-group'], group.props['aria-label'], group.props['data-expanded']]), [
    ['partners', '伙伴', 'true'],
  ])
  // Products sit in 更多 above the partners; none is placed out on its own.
  const productRows = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-nav-row')
  assert.deepEqual(productRows.map((row) => row.props['data-dshp-assistant-app'] ?? (row.props['data-more'] === '' ? 'more' : null)), ['more'])
  assert.ok(findClientElement(wideSidebar, (element) => element.props.className === 'dshp-nav-rows') !== undefined)
  // The rows' gliding hover lives in its own list, so it never answers for 新对话 above it.
  const glideList = findClientElement(wideSidebar, (element) => element.props.className === 'dshp-nav-rows-list')
  assert.ok(glideList !== undefined && findClientElement(glideList, (element) => element.props.className === 'dshp-nav-glide') !== undefined)
  // AC3: HiEva lists exactly the partner store's roster.
  const partnerRows = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-assistant-partner')
  assert.deepEqual(partnerRows.map((row) => row.props['data-dshp-assistant-partner']), ['partner-eva', 'partner-b'])
  const partnerNames = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-assistant-partner-name')
  assert.deepEqual(partnerNames.map((element) => element.props.children), ['Eva', 'hx-test-乙'])
  const avatarTones = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-assistant-avatar')
  assert.deepEqual([...new Set(avatarTones.map((element) => element.props['data-tone']))], ['eva', 'placeholder'])
  const previews = findClientElements(wideSidebar, (element) => element.props.className === 'dshp-assistant-partner-preview')
  assert.deepEqual(previews.map((element) => element.props.children), ['', '你好 - 世界'], 'previews read as plain words')
  assert.equal(findClientElements(wideSidebar, (element) => element.props['aria-label'] === '正在回复').length, 1, 'a running partner shows the lamp')
  assert.equal(findClientElements(wideSidebar, (element) => element.props.title !== undefined && element.props.className?.startsWith?.('dshp-nav')).length, 0)

  // A partner opens in the plugin's own main panel; no DSH session is selected for it.
  partnerRows[1].props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(selectedPanels, ['assistant-partner'])
  assert.deepEqual(opened, [])
  assert.ok(registrations.some((entry) => entry.options.name === 'main' && entry.options.key === 'assistant-partner'))

  // A product page opens from 更多 in the same panel, over Eva; no DSH session is resolved or opened for it, and 更多
  // shows as current while the open product sits in it.
  const workbenchItem = findClientElement(wideSidebar, (element) => element.props['data-dshp-assistant-app'] === 'workbench')
  workbenchItem.props.onSelect({ currentTarget: {} })
  assert.equal(provided.assistantApps.getSnapshot().activeId, 'workbench')
  assert.deepEqual(selectedPanels, ['assistant-partner', 'assistant-partner'])
  const withApp = renderClientElement(workspaceRegistration.component({ wide: true, useSessions: officialUseSessions }))
  assert.equal(findClientElement(withApp, (element) => element.props['data-more'] === '').props['data-active'], true)
  assert.deepEqual(opened, [])

  function groupToggle(surface, id) {
    const group = findClientElement(surface, (element) => element.props['data-dshp-assistant-group'] === id)
    const body = findClientElement(group, (element) => element.props.id === 'dshp-assistant-group-' + id)
    body.props.ref.current = { offsetHeight: 120 }
    return findClientElement(group, (element) => element.props.className === 'dshp-assistant-group-toggle')
  }
  let toggle = groupToggle(renderClientElement(workspaceRegistration.component({ wide: true, useSessions: officialUseSessions })), 'partners')
  assert.equal(toggle.props['aria-expanded'], true)
  assert.equal(toggle.props['aria-controls'], 'dshp-assistant-group-partners')
  toggle.props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(JSON.parse(JSON.stringify(rpcPayloads.findLast((entry) => entry.endpoint === 'navigation/set')?.payload)), {
    collapsed: { partners: true },
    apps: { order: [], placement: {} },
  })
  const collapsedSurface = renderClientElement(workspaceRegistration.component({ wide: true, useSessions: officialUseSessions }))
  assert.equal(findClientElement(collapsedSurface, (element) => element.props['data-dshp-assistant-group'] === 'partners').props['data-expanded'], 'false')
  const avatarButtons = findClientElements(collapsedSurface, (element) => element.props.className === 'dshp-assistant-avatar-button')
  assert.deepEqual(avatarButtons.map((element) => element.props['aria-label']), ['Eva', 'hx-test-乙'])

  function navigationView() {
    const surface = renderClientElement(workspaceRegistration.component({ wide: true, useSessions: officialUseSessions }))
    const expanded = findClientElement(surface, (element) => element.props['data-dshp-assistant-group'] === 'partners').props['data-expanded']
    const notice = findClientElements(surface, (element) => element.props.className === 'dshp-assistant-error')[0]
    return { partners: expanded, error: notice?.props.children ?? null }
  }
  function toggleGroup(id) {
    groupToggle(renderClientElement(workspaceRegistration.component({ wide: true, useSessions: officialUseSessions })), id).props.onClick()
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

  // The 56px rail shows 更多 for the products, then Eva.
  const railSurface = renderClientElement(workspaceRegistration.component({ wide: false, useSessions: officialUseSessions }))
  assert.equal(findClientElements(railSurface, (element) => element.props['data-dshp-assistant-group'] !== undefined).length, 0)
  assert.deepEqual(
    findClientElements(railSurface, (element) => element.type === 'button').map((element) => element.props['data-dshp-assistant-partner'] ?? element.props['data-dshp-assistant-app'] ?? element.props['aria-label']),
    ['更多', 'partner-eva'],
  )
  assert.equal(hiddenSessionSnapshots.at(-1).byId.main.id, 'main')

  let workspaceMenu = renderWorkspaceMenu()
  assert.deepEqual(workspaceMenu.props.items.map((item) => item.id), [
    'rename',
    'assistant.workspace.pin',
    'delete',
  ])
  assert.equal(workspaceMenu.props.items[1].label, '置顶')
  workspaceMenu.props.onSelect('rename')
  workspaceMenu.props.onSelect('delete')
  assert.equal(renamedWorkspace, 1)
  assert.equal(deletedWorkspace, 1)
  workspaceMenu.props.onSelect('assistant.workspace.pin')
  workspaceMenu = renderWorkspaceMenu()
  assert.equal(workspaceMenu.props.items[1].disabled, true)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(closedWorkspaceMenu, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(rpcPayloads.findLast((entry) => entry.endpoint === 'pins/set')?.payload)), {
    workspaceIds: ['workspace-a'],
  })

  workspaceMenu = renderWorkspaceMenu()
  assert.equal(workspaceMenu.props.items[1].label, '取消置顶')
  workspaceMenu.props.onSelect('assistant.workspace.pin')
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(closedWorkspaceMenu, 2)
  assert.deepEqual(JSON.parse(JSON.stringify(rpcPayloads.findLast((entry) => entry.endpoint === 'pins/set')?.payload)), {
    workspaceIds: [],
  })

  rejectNextPinSave = true
  workspaceMenu = renderWorkspaceMenu()
  workspaceMenu.props.onSelect('assistant.workspace.pin')
  await new Promise((resolve) => setImmediate(resolve))
  const failedSurface = renderClientElement(workspaceRegistration.component({ wide: true, useSessions: officialUseSessions }))
  const failedMenu = findClientElement(failedSurface, (element) => (
    element.type === 'Menu'
    && Array.isArray(element.props.items)
    && element.props.items.some((item) => item.id === 'assistant.workspace.pin')
  ))
  const pinFailureToast = findClientElement(failedSurface, (element) => element.type === 'Toast')
  assert.equal(failedMenu.props.items[1].label, '置顶')
  assert.equal(pinFailureToast.props.text, 'pins write failed')
  pinFailureToast.props.onDone()

  assert.deepEqual(rpcCalls.slice(0, 3), [
    'pins/list',
    'partners/list',
    'navigation/get',
  ])
  assert.deepEqual(rpcCalls.filter((endpoint) => endpoint === 'pins/set').length, 3)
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
  ['retired Main state reading and HiEva preferences', checkStatePersistence],
  ['retired Main preset provisioning and ownership conflicts', checkPresetProvisioning],
  ['retired Main preset refusing turns', checkRetiredMainAgent],
  ['RPC payload and error contract', checkRpcContract],
  ['product entry placement and customize rules', checkAppNavigationRules],
  ['Client slots, product pages over Eva, and navigation contract', checkClientContract],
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
