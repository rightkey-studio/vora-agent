import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NewsStore, validateSource, json, parse } from '../packages/dsh-news/dsh/store.js'
import { effectiveSettings, safeError } from '../packages/dsh-news/dsh/config.js'
import { NewsEngine, dueReports } from '../packages/dsh-news/dsh/engine.js'
import { NewsDomain } from '../packages/dsh-news/dsh/domain.js'
import { createSettingsStore } from '../packages/dsh-news/dsh/settings-store.js'
import { inTask } from '../packages/dsh-news/dsh/runtime.js'
import { rules, promptText, validateRules } from '../packages/dsh-news/dsh/editorial/prompts.js'
import { runAnalysis, normalizeAnalysis, tierThreshold } from '../packages/dsh-news/dsh/editorial/analyze.js'
import { chatJson } from '../packages/dsh-news/dsh/providers/llm.js'
import {
  paidRequest,
  recoverReceipts,
  ReceiptUnknownError,
  ReceiptBusyError,
  BudgetExceededError,
  ProviderRejectedError,
} from '../packages/dsh-news/dsh/providers/receipts.js'
import { ModelBridge, ConfigurationError } from '../packages/dsh-news/dsh/model.js'
import { groupArticle, manualGroup, hotStories } from '../packages/dsh-news/dsh/events/group.js'
import { candidates, composeDaily, composeWeekly } from '../packages/dsh-news/dsh/reports/compose.js'
import { shield, unshield, translateArticle } from '../packages/dsh-news/dsh/editorial/translate.js'
import { sanitizeBody } from '../packages/dsh-news/dsh/content/sanitize.js'
import { assertPublicUrl, identityKeyForUrl } from '../packages/dsh-news/dsh/lib/url.js'
import { noiseFiltered } from '../packages/dsh-news/dsh/sources/filters.js'
import { assertCollectRequested, createAssistantTools, createRpcHandler } from '../packages/dsh-news/dsh/index.js'
import { z } from 'zod'
import { beijingDate } from '../packages/dsh-news/contracts/time.js'
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'dsh-news-check-')))
let now = Date.parse('2026-09-29T04:00:00Z'),
  calls = []
const store = new NewsStore(join(dir, 'news.sqlite'), { now: () => now }),
  settings = effectiveSettings({})
const source = store.sources()[0]
const answers = {
  prefilter_article: { label: 'PASS', reason: 'AI 发布' },
  score_article: { attentionScore: 80 },
  structure_article: {
    category: 'ai-models',
    tags: ['模型发布'],
    subjects: ['openai'],
    fact: { title: 'OpenAI 发布模型', subject: 'OpenAI', action: '发布', object: '模型', occurredAt: null },
  },
  understand_article: {
    itemType: 'model_release',
    authorRole: 'principal',
    tags: ['模型发布'],
    editorialJudgment: '一手发布',
    titleZh: 'OpenAI 发布新模型',
    summaryZh: 'OpenAI 发布了新模型，并公开技术细节。',
  },
  summarize_article: { titleZh: 'OpenAI 发布模型', summaryZh: 'OpenAI 发布了模型。', bodyZh: '' },
  group_batch: { query: '新模型', decisions: [{ id: 'C1', relation: 'SAME_OCCURRENCE', confidence: 0.95 }] },
  group_review: { a: '模型', b: '模型', relation: 'SAME_OCCURRENCE', difference: '', confidence: 0.95 },
  report_lead: { title: 'AI 日报', leadParagraph: '本期模型发布。', highlights: [1] },
  report_weekly: {
    headline: '本周进展',
    overview: '本周模型发布。',
    themes: [{ heading: '模型发布', summary: '一手发布', refs: [1] }],
  },
}
const model = {
  resolve: async () => 'fixture',
  route: () => ({ provider: 'fixture', model: 'text', vision: false }),
  firstImage: async () => null,
  prepare: async (_key, opts) => ({
    config: {
      provider: 'fixture',
      model: 'text',
      temperature: opts.temperature ?? 0.2,
      maxTokens: opts.maxTokens ?? 1500,
    },
    stream: async function* () {
      calls.push(opts)
      const answer = answers[opts.purpose]
      assert.ok(answer !== undefined, 'missing fixture ' + opts.purpose)
      yield { type: 'text-delta', index: 0, text: JSON.stringify(answer) }
      yield { type: 'usage', usage: { inputTokens: 7, cacheReadTokens: 3, outputTokens: 10 } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }),
}
const engine = new NewsEngine({}, store, { settings: () => settings, model })
const context = (fn) => engine.task(fn)
const imported = (suffix, extra = {}) =>
  store.ingest(source, {
    title: 'OpenAI announces new model',
    url: 'https://example.com/' + suffix,
    publishedAt: new Date(now),
    bodyText: 'OpenAI announces a new AI model and releases detailed technical documentation for developers.',
    bodyStatus: 'ok',
    ...extra,
  }).id
try {
  assert.throws(
    () => effectiveSettings({ stageModels: { score: { provider: 'a', model: 'b', apiKey: 'secret' } } }),
    /阶段模型/,
  )
  assert.equal(store.sources().length, 18)
  const second = new NewsStore(join(dir, 'news.sqlite'))
  assert.equal(second.sources().length, 18)
  assert.equal(identityKeyForUrl('https://evil.example/?u=x.com/a/status/123').startsWith('url:'), true)
  assert.equal(identityKeyForUrl('https://x.com/a/status/123'), 'x:123')
  const hostile = store.ingest(source, {
    title: 'Valid material',
    url: 'https://example.com/hostile',
    id: 'spoofed',
    state: 'analyzed',
    revision: 99,
  })
  assert.equal(store.article(hostile.id).id, hostile.id)
  assert.equal(store.article(hostile.id).state, 'pending')
  assert.equal(store.article(hostile.id).revision, 1)
  assert.equal(tierThreshold('T1'), 60)
  assert.equal(tierThreshold('T1_5'), 65)
  assert.equal(tierThreshold('T2'), 76)
  assert.throws(
    () => validateSource({ ...source, config: { feedUrl: 'http://name:secret@example.com/feed' } }),
    /凭据/,
  )
  assert.throws(
    () =>
      validateSource({
        ...source,
        kind: 'json_list',
        config: { url: 'https://example.com', headers: { Authorization: 'Bearer secret' } },
      }),
    /凭据/,
  )
  for (const url of [
    'http://127.0.0.1/',
    'http://169.254.169.254/',
    'http://[::1]/',
    'http://2130706433/',
    'file:///etc/passwd',
  ])
    await assert.rejects(assertPublicUrl(url, false, false))
  assert.doesNotMatch(
    sanitizeBody(
      '<script>alert(1)</script><p onclick="x()">safe<a href="javascript:alert(1)">bad</a><iframe src="http://evil"></iframe></p>',
    ),
    /script|onclick|iframe|javascript/,
  )
  assert.equal(
    noiseFiltered(
      { title: 'Agent release', excerpt: '' },
      { config: { ingestNoiseFilter: { keepIfMatches: ['agent'], dropMarkers: ['release'] } } },
    ),
    false,
  )
  const id = imported('one'),
    repeat = store.ingest(source, {
      title: 'OpenAI announces new model',
      url: 'https://example.com/one?utm_source=test',
      publishedAt: new Date(now),
      bodyText:
        'OpenAI announces a new AI model and releases detailed technical documentation for developers.',
      bodyStatus: 'ok',
    })
  assert.equal(repeat.id, id)
  assert.equal(repeat.created, false)
  const thin = store.ingest(source, { title: 'OpenAI announces new model', url: 'https://example.com/one' })
  assert.equal(thin.revised, false, 'listing without body cannot discard a saved body')
  await context(async () => {
    const run = await runAnalysis(store.input(id)),
      out = normalizeAnalysis(run)
    assert.equal(out.selected, true)
    assert.deepEqual(out.scores, [80, 80])
    store.saveAnalysis(id, 1, run, out)
    assert.equal(new Set(run.scores.receiptIds).size, 2, 'two independent score receipts')
    assert.equal(calls.filter((c) => c.purpose === 'score_article').length, 2)
    const count = calls.length
    await runAnalysis(store.input(id))
    assert.equal(calls.length, count, 'saved responses survive reruns without model IO')
    for (const [tier, score, want] of [
      ['T1', 59, false],
      ['T1', 60, true],
      ['T1_5', 64, false],
      ['T1_5', 65, true],
      ['T2', 75, false],
      ['T2', 76, true],
    ]) {
      const fixture = {
        ...run,
        scores: { ...run.scores, threshold: tierThreshold(tier), values: [score, score] },
      }
      assert.equal(normalizeAnalysis(fixture).selected, want)
    }
    assert.equal(normalizeAnalysis({ ...run, scores: { ...run.scores, values: [100] } }).selected, false)
    assert.equal(
      normalizeAnalysis({ ...run, scores: { ...run.scores, values: [59, 61], threshold: 60 } }).selected,
      true,
    )
    const req = { service: 'llm', purpose: 'raw-test', subject: 'crash', identity: { sample: 1 } }
    let sends = 0
    const received = await paidRequest(req, async () => {
      sends++
      return { response: { ok: true } }
    })
    assert.equal(store.one('SELECT status FROM receipts WHERE id=?', received.receiptId).status, 'received')
    const replay = await paidRequest(req, async () => {
      sends++
      return { response: { ok: false } }
    })
    assert.equal(replay.response.ok, true)
    assert.equal(sends, 1)
    const unknown = { ...req, subject: 'unknown' }
    await assert.rejects(
      paidRequest(unknown, async () => {
        throw Error('socket lost after send')
      }),
      /socket/,
    )
    await assert.rejects(
      paidRequest(unknown, async () => {
        throw Error('must not send')
      }),
      ReceiptUnknownError,
    )
    now += 1800001
    recoverReceipts(store)
    await assert.rejects(
      paidRequest(unknown, async () => {
        throw Error('lost again')
      }),
      /lost again/,
    )
    now += 1800001
    recoverReceipts(store)
    await assert.rejects(
      paidRequest(unknown, async () => {
        throw Error('must not send')
      }),
      ReceiptUnknownError,
    )
    let resolve
    const active = paidRequest(
      { ...req, subject: 'race' },
      () =>
        new Promise((r) => {
          resolve = r
        }),
    )
    await assert.rejects(
      paidRequest({ ...req, subject: 'race' }, async () => ({ response: 0 })),
      ReceiptBusyError,
    )
    resolve({ response: 1 })
    await active
    await assert.rejects(
      inTask(
        { ...{ store, settings: { ...settings, perMinute: 0 }, signal: new AbortController().signal } },
        () => paidRequest({ ...req, subject: 'budget' }, async () => ({ response: 0 })),
      ),
      BudgetExceededError,
    )
    const bad = Object.create(model)
    bad.prepare = async () => ({
      config: { provider: 'fixture', model: 'bad' },
      stream: async function* () {
        yield { type: 'text-delta', index: 0, text: 'not JSON' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    })
    await assert.rejects(
      inTask({ store, settings, rules: rules(), model: bad, signal: new AbortController().signal }, () =>
        chatJson({
          model: 'fixture',
          purpose: 'invalid',
          subject: 'bad',
          system: 'test',
          user: 'test',
          schema: z.object({ ok: z.boolean() }),
        }),
      ),
      /格式/,
    )
    assert.equal(store.one("SELECT status FROM receipts WHERE purpose='invalid'").status, 'invalid')
    const grouped = await groupArticle({ id })
    assert.ok(grouped.storyId)
    manualGroup(store, id, null)
    assert.equal((await groupArticle({ id, force: true })).verdict, 'manual')
    const historical = imported('history', { publishedAt: new Date(now - 86400000 * 5) })
    assert.equal((await groupArticle({ id: historical })).verdict, 'historical-or-isolated')
    const participant = { ...source, id: 'independent', name: 'Independent', signal_group_id: null }
    store.saveSource(participant)
    const fact = store.one('SELECT id FROM facts LIMIT 1').id
    manualGroup(store, id, fact)
    const id2 = store.ingest(participant, {
      title: 'Second report',
      url: 'https://example.org/story',
      publishedAt: new Date(now),
    }).id
    const run2 = { ...run }
    store.saveAnalysis(id2, 1, run2, out)
    manualGroup(store, id2, fact)
    assert.equal(hotStories(store).length, 1)
    assert.equal(hotStories(store)[0].participants, 2)
    now += 180001
    const entries = await candidates(new Date(now - 7200000), new Date(now + 1))
    assert.equal(entries.length, 1, 'same fact deduplicated with first-party priority')
    assert.equal(entries[0].itemId, id)
    const next = beijingDate(new Date(now + 86400000))
    await composeDaily(next)
    assert.equal(store.one('SELECT count(*) n FROM reports').n, 1)
  })
  // Following Vora takes the model she answers with, without opening her session; she being paused does not matter.
  const followed = async (assistantMain) => {
    const bridge = new ModelBridge({ llm: { resolveModelInfo: async () => ({}) }, assistantMain })
    return inTask({ settings: effectiveSettings({}), rules: rules(), signal: new AbortController().signal }, async () => bridge.route(await bridge.resolve('score')))
  }
  let opened = 0
  const eva = { modelRoute: () => ({ provider: 'eva', model: 'eva-model', reasoningEffort: 'high' }), resolveExisting: async () => { opened++; throw new Error('不该打开 Vora 的会话') } }
  assert.deepEqual(await followed(eva), { provider: 'eva', model: 'eva-model', reasoningEffort: 'high', vision: false, limits: { defaultMaxTokens: undefined, reasoning: undefined } })
  assert.equal(opened, 0)
  await assert.rejects(followed({ modelRoute: () => { throw new Error('Vora 还没有可用的模型') } }), error => error instanceof ConfigurationError && /Vora 还没有可用的模型/.test(error.message))
  await assert.rejects(followed(undefined), error => error instanceof ConfigurationError && /Vora 不可用/.test(error.message))
  const schema = rules()
  assert.ok(
    calls.every((call) => call.system !== undefined),
    'actual pipeline prompts assembled',
  )
  assert.throws(() => inTask({ rules: rules({ promptPrefilter: '{{> prefilter}}' }) }, validateRules), /循环/)
  assert.throws(() => inTask({ rules: rules({ promptPrefilter: '{{> missing}}' }) }, validateRules), /不存在/)
  assert.throws(
    () => inTask({ rules: rules({ promptPrefilter: '{{missing}}' }) }, () => promptText('prefilter')),
    /缺少变量/,
  )
  assert.equal(
    rules({ promptPrefilter: '' }).find((r) => r.key === 'promptPrefilter').text,
    schema.find((r) => r.key === 'promptPrefilter').text,
  )
  const protectedHtml = shield('<a href="https://example.com">text</a><code>constant</code>')
  assert.ok(unshield(protectedHtml.html, protectedHtml))
  assert.equal(unshield('lost everything', protectedHtml), null)
  const job = store.enqueue('group', { id: 'job1' }, 'shared')
  assert.equal(store.enqueue('group', { id: 'other' }, 'shared').id, job.id)
  const claim = store.claim('a')
  assert.ok(claim)
  assert.notEqual(second.claim('b')?.id, claim.id, 'atomic claim across DB connections')
  store.finish(claim.id, 'completed')
  store.enqueue('group', { id: 'job2' }, 'shared2')
  const claimedGroup = store.claim('a')
  if (claimedGroup.kind === 'group') {
    const next = second.claim('b')
    assert.notEqual(next?.kind, 'group', 'grouping serializes across workers')
  }
  now += 900001
  store.recover()
  assert.notEqual(store.job(claimedGroup.id).status, 'running')
  const configFile = join(dir, 'config.json'),
    settingsStore = createSettingsStore(configFile)
  writeFileSync(configFile, json({ 'dsh-news': { apiKey: 'private-secret', modelMode: 'main' } }))
  const domain = new NewsDomain(engine, { settingsStore })
  assert.equal(domain.settings().values.apiKey.configured, true)
  assert.ok(!json(domain.settings()).includes('private-secret'))
  assert.equal(safeError(Error('private-secret'), { apiKey: 'private-secret' }), '[已隐藏]')
  const count = calls.length
  await domain.dispatch('news/list', {})
  await domain.dispatch('context/preview', {})
  await domain.dispatch('context/usage', {})
  assert.equal(calls.length, count, 'all page reads are model-free')
  const rpc = createRpcHandler(domain)
  assert.equal((await rpc('sources/save', { source: {} })).ok, false)
  assert.equal((await rpc('unknown', {})).ok, false)
  // The Assistant runs the tools only in Vora's running turn and says what its inputs grant (check-partner-main.mjs).
  const newsTools = new Map(createAssistantTools(domain).map((tool) => [tool.name, tool]))
  const newsCall = (grants) => ({ callId: 'hx-call', sessionId: 'hx-main', signal: new AbortController().signal, turn: { id: 'hx-turn', inputs: [{ text: '采集一下', grants }] } })
  assert.deepEqual([...newsTools.keys()], ['news_search', 'news_detail', 'news_report', 'news_collect', 'news_task_status', 'news_sources'])
  await assert.rejects(newsTools.get('news_collect').execute({ sourceId: 'none' }, newsCall({ userTask: false, todo: false })), /采集需要用户请求/)
  assert.doesNotThrow(() => assertCollectRequested(newsCall({ userTask: true, todo: false })))
  assert.ok(await newsTools.get('news_sources').execute({}, newsCall({ userTask: false, todo: false })), 'reads need no grant')
  const due = dueReports(Date.parse('2026-10-01T02:30:00Z'))
  assert.ok(due.some((d) => d.kind === 'monthly' && d.key === '2026-09'))
  assert.ok(!dueReports(Date.parse('2026-10-01T02:29:00Z')).some((d) => d.kind === 'monthly'))
  assert.ok(
    dueReports(Date.parse('2026-09-28T02:00:00Z')).some((d) => d.kind === 'weekly' && d.key === '2026-W39'),
  )
  second.close()
  await engine.close()
  store.close()
  console.log(
    'news checks passed: pinned scoring, source identity, body preservation, receipt reuse/unknown/budget/concurrency, manual grouping, history, heat, reports, model precedence, prompts, sanitization, SSRF, private credentials, lifecycle queue and read-only RPC',
  )
} finally {
  try {
    store.close()
  } catch {}
  rmSync(dir, { recursive: true, force: true })
}
