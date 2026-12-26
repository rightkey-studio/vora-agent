/** DSH vs Codex engine parity for the built-in Workbench App through PartnerConductor + createAppCapabilities. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createAppCapabilities } from '../app-capabilities.mjs'
import { createWorkbench } from './index.mjs'
import { PartnerConductor } from '../../../packages/partners/core/engine/conductor.js'
import { ProductCapabilities } from '../../../packages/partners/core/engine/products.js'

function makeFakeEngine(id, { auxiliaryDefault, defaultModel } = {}) {
  const calls = []
  return {
    id,
    calls,
    auxiliaryDefault,
    ...(defaultModel ? { defaultModel } : {}),
    capabilities: { steer: true, imageInput: false, nativeCompaction: false, nativeSubagents: false, mcp: true, plan: false },
    async start() { throw new Error('start should not be called in single-shot parity test') },
    async resume() { throw new Error('resume should not be called in single-shot parity test') },
    async catalog() { return { sources: [], fallback: null, failures: [] } },
    async describeModel() { return { efforts: [] } },
    async workModes() { return [] },
    async permissionModes() { return ['ask'] },
    async sharedSkills() { return [] },
    async completeText(request) {
      calls.push(request)
      if (request.system.includes('每日标语生成器')) {
        return '{"motto":"稳扎稳打推进今天的关键交付"}'
      }
      const input = JSON.parse(request.prompt)
      const first = input.items[0] ?? input.pool[0]
      const category = input.items.length > 0 ? 'focus' : 'pick'
      return JSON.stringify({
        suggestions: first ? [{ category, content: '先完成当前最关键的工作项', relatedKeys: [first.key] }] : [],
      })
    },
  }
}

function makeFakeRegistry(initialRoute) {
  const session = { id: 'canon-1', partnerId: 'vora', route: initialRoute, pendingSwitch: null }
  return {
    getDefault: () => ({ id: 'vora', name: 'Vora', canonicalSessionId: 'canon-1', status: 'active' }),
    get: () => ({ id: 'vora', name: 'Vora', canonicalSessionId: 'canon-1', status: 'active' }),
    session: () => session,
    capabilities: () => ({}),
    holdWaitingQueues: () => [],
    home: () => ({ ownSkills: { list: () => [] } }),
    setRoute(next) { session.route = next },
  }
}

function makeConductorHarness(initialRoute) {
  const products = new ProductCapabilities()
  const registry = makeFakeRegistry(initialRoute)
  const dsh = makeFakeEngine('dsh', {
    auxiliaryDefault: { provider: 'deepseek-official', model: 'deepseek-chat' },
    defaultModel: () => ({ provider: 'deepseek-official', model: 'deepseek-chat' }),
  })
  const codex = makeFakeEngine('codex', {
    auxiliaryDefault: { provider: 'codex', model: 'gpt-5.4-mini' },
  })
  const conductor = new PartnerConductor({
    registry,
    engines: [dsh, codex],
    defaultRoute: { engine: 'dsh', preset: 'standard' },
    rules: () => '',
    products,
  })
  const capabilities = createAppCapabilities({ products, conductor })
  const state = { partnerId: 'vora', sessionId: 'canon-1' }

  function mountedTool(name) {
    const entry = products.tools().find(item => item.tool.name === name)
    assert(entry, `tool ${name} should be registered on ProductCapabilities`)
    return conductor.productTool(state, entry)
  }

  async function invokeTool(name, args, text, { todo = true } = {}) {
    const tool = mountedTool(name)
    return tool.execute(args, {
      signal: AbortSignal.timeout(5000),
      callId: randomUUID(),
      turn: () => ({ id: 'turn-1', inputs: [{ text, grants: { userTask: todo, todo } }] }),
    })
  }

  return { products, registry, dsh, codex, conductor, capabilities, invokeTool }
}

async function runScenario(engineRoute) {
  const pluginsRoot = realpathSync(mkdtempSync(join(tmpdir(), `vora-wb-parity-${engineRoute.engine}-`)))
  const fixedNow = () => Date.UTC(2026, 11, 18, 4, 0, 0)
  const harness = makeConductorHarness(engineRoute)
  const workbench = createWorkbench({ pluginsRoot, capabilities: harness.capabilities, now: fixedNow })
  const signal = new AbortController().signal
  try {
    // Verify skill bundle is exposed to main task on both engines.
    const skills = harness.conductor.skillSet('vora')
    assert(skills.enabled.some(skill => skill.name === 'organizer'), 'organizer skill must be enabled')

    // 1. Page RPC: create space.
    const createdSpace = await workbench('workbench/spaces/create', { key: 'PAR', name: '引擎对等测试' }, signal)
    assert.equal(createdSpace.ok, true)
    const spaceId = createdSpace.value.space.id

    // 2. Agent tool (through PartnerConductor.productTool): create project & item & checklist.
    const defs = await harness.invokeTool('organizer_list_definitions', {}, '查看定义')
    assert.equal(defs.spaces.length, 1)
    assert.equal(defs.spaces[0].key, 'PAR')

    const { project } = await harness.invokeTool('organizer_create_project', {
      spaceId, title: '迁移项目', status: 'active',
    }, '建立迁移项目')
    const { item } = await harness.invokeTool('organizer_create_item', {
      spaceId, projectId: project.id, title: '完成引擎验证', priority: 1,
    }, '建立工作项完成引擎验证')
    assert.equal(item.key, 'PAR-1')

    await harness.invokeTool('organizer_edit_checklist', {
      itemId: item.id, expectedVersion: item.version, action: 'add', text: '核对存储',
    }, '添加检查项核对存储')

    // 3. Page RPC: check step & set priority.
    const fetched = await workbench('workbench/items/get', { itemId: item.id }, signal)
    assert.equal(fetched.ok, true)
    const stepId = fetched.value.item.checklist[0].id
    const checked = await workbench('workbench/items/check-step', {
      itemId: item.id, expectedVersion: fetched.value.item.version, checklistItemId: stepId, done: true,
    }, signal)
    assert.equal(checked.ok, true)
    assert.equal(checked.value.item.checklist[0].done, true)

    // 4. Content capture bridge v2 (with idempotency).
    const cap1 = workbench.capture.submit({
      spaceId,
      originKind: 'connector',
      contentBlocks: [{ type: 'text', text: '素材条目' }],
      idempotencyKey: 'parity-cap-1',
    })
    const cap2 = workbench.capture.submit({
      spaceId,
      originKind: 'connector',
      contentBlocks: [{ type: 'text', text: '素材条目' }],
      idempotencyKey: 'parity-cap-1',
    })
    assert.equal(cap1.item.id, cap2.item.id)
    assert.equal(cap1.item.key, 'PAR-2')

    // 5. Single-shot LLM calls (motto + advice) routed through PartnerConductor.completeMainText.
    const motto = await workbench('workbench/motto/get', {}, signal)
    assert.equal(motto.ok, true)
    assert.equal(motto.value.status, 'ready')

    const advice = await workbench('workbench/advice/generate', {}, signal)
    assert.equal(advice.ok, true)
    assert.equal(advice.value.status, 'ready')

    // 6. Agent tool: close item with quote.
    const closed = await harness.invokeTool('organizer_set_status', {
      itemId: item.id,
      expectedVersion: checked.value.item.version,
      status: 'done',
      resolutionId: 'done',
      reason: '验证通过',
      quote: '完成引擎验证已经做完了',
    }, '完成引擎验证已经做完了')
    assert.equal(closed.item.status, 'done')

    // Snapshot normalized DB rows & receipts for strict equality comparison.
    const items = workbench.app.store.all('SELECT seq, title, status, priority, someday, version FROM work_items ORDER BY seq')
    const projects = workbench.app.store.all('SELECT title, status, version FROM projects ORDER BY title')
    const steps = workbench.app.store.all('SELECT text, done FROM checklist_items ORDER BY position')
    const spaces = workbench.app.store.all('SELECT key, name, version FROM spaces ORDER BY key')

    return {
      spaces,
      projects,
      items,
      steps,
      motto: { status: motto.value.status, text: motto.value.text },
      advice: { status: advice.value.status, suggestions: advice.value.suggestions },
      dshCalls: harness.dsh.calls.length,
      codexCalls: harness.codex.calls.length,
    }
  } finally {
    await workbench.close()
    rmSync(pluginsRoot, { recursive: true, force: true, maxRetries: 5 })
  }
}

test('DSH and Codex produce identical SQLite state and receipts for workbench RPCs, tools, capture, and single-shot LLM calls', async () => {
  const dshResult = await runScenario({ engine: 'dsh', provider: 'deepseek-official', model: 'deepseek-chat' })
  const codexResult = await runScenario({ engine: 'codex', provider: 'codex', model: 'gpt-5.4-mini' })

  assert.equal(dshResult.dshCalls, 2)
  assert.equal(dshResult.codexCalls, 0)
  assert.equal(codexResult.dshCalls, 0)
  assert.equal(codexResult.codexCalls, 2)

  assert.deepEqual(codexResult.spaces, dshResult.spaces)
  assert.deepEqual(codexResult.projects, dshResult.projects)
  assert.deepEqual(codexResult.items, dshResult.items)
  assert.deepEqual(codexResult.steps, dshResult.steps)
  assert.deepEqual(codexResult.motto, dshResult.motto)
  assert.deepEqual(codexResult.advice, dshResult.advice)
})

test('switching Vora between DSH and Codex keeps all workbench operations and object IDs intact with zero unavailable errors', async () => {
  const pluginsRoot = realpathSync(mkdtempSync(join(tmpdir(), 'vora-wb-switch-')))
  const harness = makeConductorHarness({ engine: 'dsh', provider: 'deepseek-official', model: 'deepseek-chat' })
  const workbench = createWorkbench({ pluginsRoot, capabilities: harness.capabilities })
  const signal = new AbortController().signal
  try {
    // Start on DSH: create space, item, and motto.
    const spaceId = (await workbench('workbench/spaces/create', { key: 'SW', name: '切换测试' }, signal)).value.space.id
    const { item } = await harness.invokeTool('organizer_create_item', { spaceId, title: '跨引擎任务' }, '创建跨引擎任务')
    const dshMotto = await workbench('workbench/motto/get', {}, signal)
    assert.equal(dshMotto.ok, true)
    assert.equal(dshMotto.value.status, 'ready')
    assert.equal(harness.dsh.calls.length, 1)

    // Switch to Codex: read same object ID, edit via tool, generate advice on Codex.
    harness.registry.setRoute({ engine: 'codex', provider: 'codex', model: 'gpt-5.4-mini' })
    const spaceView = await workbench('workbench/space/get', { spaceId }, signal)
    assert.equal(spaceView.ok, true)
    assert.equal(spaceView.value.items[0].id, item.id)

    await harness.invokeTool('organizer_edit_checklist', {
      itemId: item.id, expectedVersion: item.version, action: 'add', text: 'Codex 添加的步骤',
    }, '加个步骤')
    const codexAdvice = await workbench('workbench/advice/generate', {}, signal)
    assert.equal(codexAdvice.ok, true)
    assert.equal(codexAdvice.value.status, 'ready')
    assert.equal(codexAdvice.value.model, 'codex/gpt-5.4-mini')
    assert.equal(harness.codex.calls.length, 1)

    // Switch back to DSH: close the same item and verify object ID + checklist persisted.
    harness.registry.setRoute({ engine: 'dsh', provider: 'deepseek-official', model: 'deepseek-chat' })
    const latest = (await workbench('workbench/items/get', { itemId: item.id }, signal)).value.item
    assert.equal(latest.id, item.id)
    assert.equal(latest.checklist[0].text, 'Codex 添加的步骤')

    const closed = await harness.invokeTool('organizer_set_status', {
      itemId: item.id, expectedVersion: latest.version, status: 'done', resolutionId: 'done', reason: '已完成', quote: '跨引擎任务完成了',
    }, '跨引擎任务完成了')
    assert.equal(closed.item.id, item.id)
    assert.equal(closed.item.status, 'done')
  } finally {
    await workbench.close()
    rmSync(pluginsRoot, { recursive: true, force: true, maxRetries: 5 })
  }
})
