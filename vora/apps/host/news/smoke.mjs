// Exercise the independently built Host across a process restart, without a desktop or real account.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createService } from '../service.mjs'
import { setTimeout as delay } from 'node:timers/promises'

async function wait(read, check) {
  let state
  for (let i = 0; i < 90; i++) {
    state = await read()
    if (check(state)) return state
    await delay(125)
  }
  throw Error('Timed out ' + JSON.stringify(state).slice(-1500))
}

const fixture = 'offline-only-secret'
const sourceId = 'fixture'

async function prepare(runtime, mode) {
  const { NewsStore } = await import(pathToFileURL(join(runtime, 'profile/node_modules/@dsh-plugins/dsh-news/dsh/store.js')))
  const store = new NewsStore(undefined, { now: () => Date.now() - 1000000 })
  try {
    if (mode === 'seed') {
      const source = store.saveSource({ id: sourceId, name: '本地样本', kind: 'external', tier: 'T2', site_fulltext: true })
      for (const name of ['OpenAI', 'Other']) {
        const { id } = store.ingest(source, {
          title: name + ' fixture', url: 'https://example.invalid/' + name, bodyText: 'Offline fixture', bodyStatus: 'ok',
        })
        store.saveAnalysis(id, 1, { prefilter: { receiptId: 0 } }, {
          relevance: 'pass', selected: true, titleZh: name + ' 隔离样本', summaryZh: '测试内容',
          category: 'ai-models', score: 85, tags: [name], subjects: [name.toLowerCase()], reasonZh: '测试',
        })
      }
    } else {
      // Simulate a previous worker exiting while holding the lease. No scheduler runs during setup.
      const enqueue = () => store.enqueue('collect', { sourceId, manual: true }, 'collect:' + sourceId)
      const job = enqueue()
      assert.equal(enqueue().id, job.id)
      const claimed = store.claim('expired-worker')
      assert.equal(claimed.id, job.id)
      assert(claimed.lease_until < Date.now())
      return job.id
    }
  } finally { store.close() }
}

async function verify({ request }, root, mode, ctx, expiredId) {
  const news = (method, payload = {}) => request('dsh-news/' + method, payload)
  const job = (taskId, status) => wait(() => news('tasks/get', { taskId }), row => row.status === status)
  const { registry, conductor } = ctx.get('assistantPartners')
  const chatId = registry.getDefault().id
  const chat = () => request('partners/chat', { chatId })
  const file = join(root, 'saved.json')
  const settings = await news('settings/get')
  assert.equal(settings.values.collectEnabled, false)
  assert.equal(settings.values.modelCallsEnabled, false)
  assert.equal(settings.values.apiKey.configured, true)
  assert(!JSON.stringify(settings).includes(fixture))
  if (mode === 'resume') {
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    assert.equal(chatId, saved.chatId)
    assert.equal(settings.values.concurrency, 1)
    assert.equal(settings.revision, saved.revision)
    assert.equal((await news('reader/get')).starred[0].id, saved.id)
    assert.equal((await news('news/list', { view: 'starred' })).items[0].id, saved.id)
    assert.deepEqual(await news('tasks/get', { taskId: saved.collection.id }), saved.collection)
    assert((await chat()).messages.some(row => row.role === 'tool_result' && row.content.text.includes(saved.collection.id)))
    const recovered = await job(expiredId, 'completed')
    assert.equal(recovered.attempts, 2)
    assert.equal(recovered.payload.sourceId, sourceId)
    await news('bookmark/save', { id: saved.id, starred: false })
    assert.equal((await news('reader/get')).starred.length, 0)
    return
  }
  const initial = await news('changes/version')
  const { items } = await news('news/search', { query: 'OpenAI', topic: 'openai' })
  assert.equal(items.length, 1)
  const [{ id }] = items
  assert.equal((await news('news/list')).total, 2)
  const topic = await news('site/get', { path: '/api/site/topics/openai?page=1' })
  assert.deepEqual(topic.items.map(row => row.id), [id])
  assert(JSON.stringify(await news('site/get', { path: '/api/site/timeline' })).includes(id))
  const site = path => news('site/get', { path: '/api/site/' + path })
  assert(JSON.stringify(await site('pool?q=OpenAI')).includes(id))
  assert.equal((await site('items/' + id)).id, id)
  assert(Array.isArray((await site('hot')).entries))
  assert.equal((await site('reports/daily/latest-page')).report, null)
  assert((await site('topics')).topics.some(row => row.slug === 'openai'))
  assert(JSON.stringify(await news('admin/get', { path: '/api/admin/sources?q=fixture' })).includes(sourceId))
  await news('bookmark/save', { id, starred: true, read: true })
  assert.equal((await site('items/availability?ids=' + id))[id], 'public')
  assert.notDeepEqual(await news('changes/version'), initial)
  assert.deepEqual((await news('reader/get')).read, [id])
  assert.equal((await news('admin/get', { path: '/api/admin/me' })).dev, false)
  const patch = { revision: settings.revision, patch: { concurrency: 1 } }
  const origin = ctx.webServer.getOrigin()
  const unauthorized = await fetch(origin + '/dsh-news/settings/save', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method: 'settings/save', payload: patch }),
  })
  assert([401, 403].includes(unauthorized.status), 'Unauthenticated response ' + unauthorized.status)
  assert.equal((await news('settings/get')).revision, settings.revision)
  const { revision } = await news('settings/save', patch)
  await assert.rejects(news('settings/save', patch), { code: 'conflict' })
  const products = new Map(conductor.products.tools().map(({ tool }) => [tool.name, tool]))
  assert.deepEqual([...products.keys()].filter(key => key.startsWith('news_')).sort(),
    ['news_collect', 'news_detail', 'news_report', 'news_search', 'news_sources', 'news_task_status'])
  await assert.rejects(products.get('news_collect').execute({ sourceId }, {
    signal: AbortSignal.timeout(2000), turn: { inputs: [{ grants: { userTask: false } }] },
  }), /采集需要用户请求/)
  const run = async (text, name) => {
    const before = (await chat()).messages.length
    await request('partners/send', { chatId, clientId: randomUUID(), text })
    const page = await wait(chat, state => !state.partner.running &&
      state.messages.slice(before).some(row => row.role === 'tool_result'))
    const rows = page.messages.slice(before)
    assert(rows.some(row => row.role === 'tool_use' && row.content.name === name))
    return rows.find(row => row.role === 'tool_result').content.text
  }
  const search = await run('#资讯检索', 'news_search')
  assert(search.includes(id) && search.includes('starred'), search)
  const receipt = await run('#资讯采集', 'news_collect')
  const taskId = receipt.match(/[0-9a-f]{8}-[0-9a-f-]{27}/iu)?.[0]
  assert(taskId, receipt)
  const collection = await job(taskId, 'completed')
  assert.equal(collection.payload.sourceId, sourceId)
  const report = { kind: 'daily', key: '2026-09-16' }
  await assert.rejects(news('reports/generate', { ...report, key: '2026-02-30' }), { code: 'invalid-argument' })
  const reportJob = await news('reports/generate', report)
  const waiting = await job(reportJob.taskId, 'waiting')
  assert.match(waiting.error, /暂停/)
  assert.equal(await news('reports/get', report), null)
  assert.equal((await news('runs/list')).receipts.length, 0)
  writeFileSync(file, JSON.stringify({ id, chatId, revision, collection }))
}

const runtime = realpathSync(process.argv[2])
const mode = process.argv[3]
if (mode) {
  const root = process.cwd()
  const home = join(root, 'home')
  assert.equal(process.env.DSH_HOME, home)
  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
  const expiredId = await prepare(runtime, mode)
  const app = await start({ home, port: 0 })
  let code = 1
  try {
    const service = await createService({ ctx: app.ctx, home, runtime, testMode: true })
    await app.ctx.agentDefaultModel.saveSelection({ provider: 'vora-offline', model: 'vora-smoke' })
    assert.equal(app.ctx.agentDefaultModel.currentSelection().provider, 'vora-offline')
    try { await verify(service, root, mode, app.ctx, expiredId) } finally { await service.close() }
    writeFileSync(join(root, mode + '.ok'), 'ok')
    code = 0
  } catch (error) { console.error(error) }
  finally { await app.shutdown.shutdown(code) }
} else {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-news-')))
  try {
    mkdirSync(join(root, 'home'))
    mkdirSync(join(root, 'plugins'))
    writeFileSync(join(root, 'plugins/config.json'), JSON.stringify({
      'dsh-news': { collectEnabled: false, modelCallsEnabled: false, apiKey: fixture },
    }))
    for (const stage of ['seed', 'resume']) {
      const args = [process.execPath, import.meta.filename, runtime, stage]
      const proc = spawnSync(args[0], args.slice(1), {
        cwd: root, timeout: 45000, killSignal: 'SIGKILL', stdio: 'inherit',
        env: { PATH: process.env.PATH, SHELL: process.platform === 'darwin' ? '/bin/bash' : undefined, SystemRoot: process.env.SystemRoot, HOME: root, USERPROFILE: root,
          TMPDIR: root, TEMP: root, TMP: root, APPDATA: root, LOCALAPPDATA: root, CODEX_HOME: join(root, '.codex'),
          DSH_HOME: join(root, 'home'), DSH_PLUGINS_HOME: join(root, 'plugins'), DSH_VORA_PROVIDER: 'mock' },
      })
      if (proc.error) throw proc.error
      assert.equal(proc.status, 0)
      assert.equal(readFileSync(join(root, stage + '.ok'), 'utf8'), 'ok')
      console.log('service ' + stage + ' passed')
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
}
