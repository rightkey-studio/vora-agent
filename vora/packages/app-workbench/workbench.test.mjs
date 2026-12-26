import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  createWorkbenchApp,
  ORGANIZER_SKILL_DIRECTORY,
  resolveWorkbenchPaths,
  TOOL_AUTHORITY_REQUIRED,
} from './index.mjs'

function makeTempPluginsRoot() {
  return realpathSync(mkdtempSync(join(tmpdir(), 'vora-app-workbench-')))
}

function makeTurnCall(text, { todo = true } = {}) {
  return {
    callId: randomUUID(),
    sessionId: 'main-session',
    partner: { id: 'vora', name: 'Vora' },
    signal: AbortSignal.timeout(5000),
    turn: { id: 'main:1', inputs: [{ text, grants: { userTask: todo, todo } }] },
  }
}

test('preserves exact SQLite path, header invariants, POSIX modes, and object IDs across restarts', async () => {
  const pluginsRoot = makeTempPluginsRoot()
  try {
    const { root, db } = resolveWorkbenchPaths(pluginsRoot)
    assert.equal(root, join(pluginsRoot, 'workbench'))
    assert.equal(db, join(pluginsRoot, 'workbench', 'workbench.sqlite'))

    const app1 = createWorkbenchApp({ pluginsRoot })
    let spaceId
    let itemId
    try {
      assert.equal(app1.dbPath, db)
      assert.equal(existsSync(db), true)
      if (process.platform !== 'win32') {
        assert.equal(lstatSync(root).mode & 0o7777, 0o700)
        assert.equal(lstatSync(db).mode & 0o7777, 0o600)
      }
      assert.equal(Number(app1.store.one('PRAGMA application_id').application_id), 0x44535742)
      assert.equal(Number(app1.store.one('PRAGMA user_version').user_version), 6)

      const createdSpace = await app1.dispatch('spaces/create', { key: 'WB', name: '工作台测试' })
      assert.equal(createdSpace.ok, true)
      spaceId = createdSpace.value.space.id

      const captured = app1.capture.submit({
        spaceId,
        originKind: 'connector',
        contentBlocks: [{ type: 'text', text: '保存素材标题\n正文内容' }, { type: 'url', url: 'https://example.com/post/1' }],
        idempotencyKey: 'cap-1',
      })
      itemId = captured.item.id
      assert.equal(captured.item.someday, true)

      // Idempotent capture returns the exact same item ID.
      const dup = app1.capture.submit({
        spaceId,
        originKind: 'connector',
        contentBlocks: [{ type: 'text', text: '保存素材标题\n正文内容' }],
        idempotencyKey: 'cap-1',
      })
      assert.equal(dup.item.id, itemId)
    } finally {
      await app1.close()
    }

    // After close, SQLite WAL is checkpointed into the main file header.
    const header = readFileSync(db).subarray(0, 100)
    assert.equal(header.readInt32BE(68), 0x44535742)
    assert.equal(header.readUInt32BE(60), 6)

    // Closed app rejects further captures.
    assert.throws(() => app1.capture.submit({ spaceId, contentBlocks: [{ type: 'text', text: 'after close' }] }), /已停用/)

    // Reopen reads the exact same database and preserves all IDs.
    const app2 = createWorkbenchApp({ pluginsRoot })
    try {
      const shell = await app2.dispatch('shell/get', {})
      assert.equal(shell.ok, true)
      assert.equal(shell.value.spaces.length, 1)
      assert.equal(shell.value.spaces[0].id, spaceId)
      const fetched = await app2.dispatch('items/get', { itemId })
      assert.equal(fetched.ok, true)
      assert.equal(fetched.value.item.id, itemId)
      assert.equal(fetched.value.item.key, 'WB-1')
    } finally {
      await app2.close()
    }
  } finally {
    rmSync(pluginsRoot, { recursive: true, force: true, maxRetries: 5 })
  }
})

test('rejects symlinked workbench data directory', () => {
  const root = makeTempPluginsRoot()
  try {
    const realTarget = join(root, 'real-target')
    mkdirSync(realTarget, { mode: 0o700 })
    const pluginsRoot = join(root, 'plugins')
    mkdirSync(pluginsRoot, { mode: 0o700 })
    symlinkSync(realTarget, join(pluginsRoot, 'workbench'))
    assert.throws(() => createWorkbenchApp({ pluginsRoot }), /真实目录/)
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  }
})

test('registers and withdraws engine-neutral capabilities and enforces tool turn authorization', async () => {
  const pluginsRoot = makeTempPluginsRoot()
  let registered = null
  let withdrawn = false
  const capabilities = {
    provideCapabilities(owner, bundle) {
      registered = { owner, bundle }
      return () => { withdrawn = true }
    },
  }
  const app = createWorkbenchApp({ pluginsRoot, capabilities })
  try {
    assert.equal(registered.owner, '任务看板')
    assert.equal(registered.bundle.tools.length, 31)
    assert.deepEqual(registered.bundle.skills, [ORGANIZER_SKILL_DIRECTORY])
    assert.equal(existsSync(join(ORGANIZER_SKILL_DIRECTORY, 'SKILL.md')), true)

    const tools = new Map(app.capabilities.tools.map((entry) => [entry.name, entry]))
    const createdSpace = await app.dispatch('spaces/create', { key: 'ENG', name: '工程' })
    const spaceId = createdSpace.value.space.id

    // Unauthorized turn is rejected with TOOL_AUTHORITY_REQUIRED.
    await assert.rejects(
      tools.get('organizer_create_item').execute({ spaceId, title: '未授权项' }, makeTurnCall('未授权', { todo: false })),
      (error) => error.code === TOOL_AUTHORITY_REQUIRED,
    )

    // Authorized turn creates item; UI RPC checks step; Agent closes with verified quote.
    const created = await tools.get('organizer_create_item').execute(
      { spaceId, title: '迁移工作台' },
      makeTurnCall('帮我记录迁移工作台'),
    )
    const item = created.item
    await tools.get('organizer_edit_checklist').execute(
      { itemId: item.id, expectedVersion: item.version, action: 'add', text: '跑单测' },
      makeTurnCall('加个步骤跑单测'),
    )
    const afterAdd = (await app.dispatch('items/get', { itemId: item.id })).value.item
    const checked = await app.dispatch('items/check-step', {
      itemId: item.id,
      expectedVersion: afterAdd.version,
      checklistItemId: afterAdd.checklist[0].id,
      done: true,
    })
    assert.equal(checked.ok, true)
    assert.equal(checked.value.item.checklist[0].done, true)

    const closed = await tools.get('organizer_set_status').execute(
      { itemId: item.id, expectedVersion: checked.value.item.version, status: 'done', resolutionId: 'done', reason: '用户确认完成', quote: '迁移工作台已经完成了' },
      makeTurnCall('迁移工作台已经完成了'),
    )
    assert.equal(closed.item.status, 'done')
  } finally {
    await app.close()
    assert.equal(withdrawn, true)
    rmSync(pluginsRoot, { recursive: true, force: true, maxRetries: 5 })
  }
})

test('single-shot motto and advice work identically across DSH and Codex routes without consuming attempt when unavailable', async () => {
  const pluginsRoot = makeTempPluginsRoot()
  let activeRoute = null
  const calls = []
  const capabilities = {
    resolveMainModel() {
      if (!activeRoute) {
        const err = new Error('Vora 还没有可用的模型')
        err.code = 'model-unavailable'
        throw err
      }
      return activeRoute
    },
    async completeMainText({ system, prompt, maxTokens, temperature, signal }) {
      signal?.throwIfAborted()
      calls.push({ engine: activeRoute.engine, system, prompt, maxTokens, temperature })
      if (system.includes('每日标语生成器')) {
        return { text: '{"motto":"先把核心路径跑通再收尾"}', model: `${activeRoute.provider}/${activeRoute.model}` }
      }
      const input = JSON.parse(prompt)
      const key = input.pool[0]?.key ?? input.items[0]?.key
      return {
        text: JSON.stringify({
          suggestions: key ? [{ category: input.items.length ? 'focus' : 'pick', content: '先完成这项核心任务', relatedKeys: [key] }] : [],
        }),
        model: `${activeRoute.provider}/${activeRoute.model}`,
      }
    },
  }

  const app = createWorkbenchApp({ pluginsRoot, capabilities })
  try {
    const space = (await app.dispatch('spaces/create', { key: 'PAR', name: '引擎一致性' })).value.space
    const createTool = app.capabilities.tools.find((entry) => entry.name === 'organizer_create_item')
    await createTool.execute({ spaceId: space.id, title: '核心任务' }, makeTurnCall('新建核心任务'))

    // 1. Unavailable model: motto returns unavailable WITHOUT burning the day's single attempt.
    const unavailableMotto = await app.dispatch('motto/get', {})
    assert.equal(unavailableMotto.ok, true)
    assert.equal(unavailableMotto.value.status, 'unavailable')
    assert.equal(unavailableMotto.value.text, null)

    const unavailableAdvice = await app.dispatch('advice/generate', {})
    assert.equal(unavailableAdvice.ok, false)
    assert.equal(unavailableAdvice.error.details.domainCode, 'model-unavailable')

    // 2. Switch to Codex route: motto succeeds on the previously unburned attempt, advice succeeds too.
    activeRoute = { engine: 'codex', provider: 'openai', model: 'gpt-5.4' }
    const codexMotto = await app.dispatch('motto/get', {})
    assert.equal(codexMotto.ok, true)
    assert.equal(codexMotto.value.status, 'ready')
    assert.equal(codexMotto.value.text, '先把核心路径跑通再收尾')

    const codexAdvice = await app.dispatch('advice/generate', {})
    assert.equal(codexAdvice.ok, true)
    assert.equal(codexAdvice.value.status, 'ready')
    assert.equal(codexAdvice.value.model, 'openai/gpt-5.4')
    assert.equal(codexAdvice.value.suggestions.length, 1)

    // 3. Switch to DSH route: regenerating advice works identically.
    activeRoute = { engine: 'dsh', provider: 'deepseek', model: 'deepseek-chat' }
    const dshAdvice = await app.dispatch('advice/generate', {})
    assert.equal(dshAdvice.ok, true)
    assert.equal(dshAdvice.value.status, 'ready')
    assert.equal(dshAdvice.value.model, 'deepseek/deepseek-chat')
    assert.equal(dshAdvice.value.suggestions.length, 1)
    assert.equal(calls.filter((entry) => entry.engine === 'codex').length, 2)
    assert.equal(calls.filter((entry) => entry.engine === 'dsh').length, 1)
  } finally {
    await app.close()
    rmSync(pluginsRoot, { recursive: true, force: true, maxRetries: 5 })
  }
})

test('app-workbench source contains zero Cordis or DSH imports', () => {
  const root = new URL('.', import.meta.url).pathname
  const forbidden = /@deepseek-ai\/(?:cordis|dsh-)/u
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules') continue
        walk(full)
      } else if (/\.(?:mjs|js|jsx)$/u.test(entry.name) && !entry.name.endsWith('.test.mjs')) {
        const content = readFileSync(full, 'utf8')
        assert.doesNotMatch(content, forbidden, `Forbidden Cordis/DSH import in ${full}`)
      }
    }
  }
  walk(root)
})
