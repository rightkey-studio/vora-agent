import { randomUUID } from 'node:crypto'
import { current, inTask } from './runtime.js'
import { effectiveSettings, readSettings, safeError } from './config.js'
import { rules, validateRules } from './editorial/prompts.js'
import { ModelBridge, ConfigurationError } from './model.js'
import { runAnalysis, normalizeAnalysis } from './editorial/analyze.js'
import { translateArticle, translateQuoted } from './editorial/translate.js'
import { collectSource, extractBody } from './collect.js'
import { groupArticle, consolidate, digestStory } from './events/group.js'
import { composeDaily, composeWeekly, composeMonthly } from './reports/compose.js'
import { beijingDate, addDays, isoWeekLabel } from '../contracts/time.js'
import {
  recoverReceipts,
  BudgetExceededError,
  ReceiptBusyError,
  ReceiptUnknownError,
  ProviderRejectedError,
} from './providers/receipts.js'
import { json, parse } from './store.js'
import { closeHttp } from './lib/http-fetch.js'

export function dueReports(now) {
  const day = beijingDate(new Date(now)),
    bj = new Date(now + 28800000),
    hour = bj.getUTCHours(),
    dow = (bj.getUTCDay() + 6) % 7
  const due = [{ kind: 'daily', key: hour >= 8 ? day : addDays(day, -1) }]
  if (dow > 0 || hour >= 10) due.push({ kind: 'weekly', key: isoWeekLabel(addDays(day, -dow - 7)) })
  if (bj.getUTCDate() > 1 || hour > 10 || (hour === 10 && bj.getUTCMinutes() >= 30)) {
    const previous = new Date(Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), 0))
    due.push({ kind: 'monthly', key: previous.toISOString().slice(0, 7) })
  }
  return due
}
export function dueReportsSince(now, previous = now) {
  const result = new Map()
  for (let at = Math.max(previous, now - 7 * 86400000); at < now; at += 86400000)
    for (const report of dueReports(at)) result.set(report.kind + ':' + report.key, report)
  for (const report of dueReports(now)) result.set(report.kind + ':' + report.key, report)
  return [...result.values()]
}
export class NewsEngine {
  constructor(ctx, store, { settings = readSettings, model, handlers = {} } = {}) {
    this.ctx = ctx
    this.store = store
    this.getSettings = settings
    this.model = model ?? new ModelBridge(ctx, settings)
    this.handlers = handlers
    this.owner = randomUUID()
    this.controller = new AbortController()
    this.active = new Set()
    this.lastSchedule = 0
    this.error = null
  }
  task(run, signal = this.controller.signal) {
    const settings = effectiveSettings(this.getSettings())
    return inTask({ store: this.store, settings, rules: rules(settings), model: this.model, signal }, () => {
      validateRules()
      return run()
    })
  }
  start() {
    this.timer = setInterval(() => this.tick(), 2000)
    this.timer.unref?.()
    this.tick()
  }
  schedule() {
    const { store } = this,
      s = effectiveSettings(this.getSettings()),
      now = store.now()
    store.recover()
    recoverReceipts(store)
    const released =
      store.one('SELECT max(visible_after) at FROM articles WHERE visible_after<=?', now).at ?? 0
    const last = Number(store.one("SELECT value FROM meta WHERE key='releaseWatermark'")?.value ?? 0)
    if (released > last) {
      store.run("INSERT OR REPLACE INTO meta VALUES ('releaseWatermark',?)", String(released))
      store.changed()
    }
    if (s.collectEnabled) {
      for (const source of store.sources())
        if (source.enabled && source.kind !== 'external' && source.next_at <= now)
          store.enqueue('collect', { sourceId: source.id }, 'collect:' + source.id)
    }
    if (s.modelCallsEnabled) {
      for (const a of store.all("SELECT id FROM articles WHERE state='pending' LIMIT 100"))
        store.enqueue('analyze', { id: a.id }, 'analyze:' + a.id)
      for (const report of dueReportsSince(
        now,
        Number(store.one("SELECT value FROM meta WHERE key='reportScheduledAt'")?.value ?? now),
      ))
        if (!store.one('SELECT 1 FROM reports WHERE kind=? AND key=?', report.kind, report.key))
          store.enqueue('report', report, 'report:' + report.kind + ':' + report.key)
      store.run("INSERT OR REPLACE INTO meta VALUES ('reportScheduledAt',?)", String(now))
    }
  }
  tick() {
    if (this.controller.signal.aborted) return
    try {
      const settings = effectiveSettings(this.getSettings())
      if (this.store.now() - this.lastSchedule >= 60000) {
        this.schedule()
        this.lastSchedule = this.store.now()
      }
      while (this.active.size < settings.concurrency) {
        const job = this.store.claim(this.owner)
        if (!job) break
        const operation = this.run(job).finally(() => this.active.delete(operation))
        this.active.add(operation)
      }
      this.error = null
    } catch (error) {
      this.error = safeError(error, this.getSettings())
    }
  }
  async run(job) {
    const lease = new AbortController()
    const signal = AbortSignal.any([this.controller.signal, lease.signal])
    const beat = setInterval(() => {
      const updated = this.store.run(
        'UPDATE jobs SET lease_until=? WHERE id=? AND owner=?',
        this.store.now() + 900000,
        job.id,
        this.owner,
      )
      if (!updated.changes) lease.abort(Error('任务已由其他执行者接管'))
    }, 30000)
    beat.unref?.()
    try {
      const result = await this.task(() => this.execute(job), signal)
      this.store.finish(job.id, 'completed', result ?? null, null, 0, this.owner)
    } catch (error) {
      const stopped = this.controller.signal.aborted,
        wait =
          error instanceof ConfigurationError ||
          error instanceof BudgetExceededError ||
          error instanceof ReceiptBusyError ||
          error instanceof ReceiptUnknownError ||
          (error instanceof ProviderRejectedError && [401, 402, 403, 404].includes(error.status))
      const fatal =
        (error instanceof ProviderRejectedError && !error.retryable) || error.name === 'ModelOutputError'
      const status = stopped ? 'queued' : wait ? 'waiting' : fatal || job.attempts >= 4 ? 'failed' : 'queued'
      const delay = stopped
        ? 0
        : wait
          ? (error.retryAfterSeconds ?? 60) * 1000
          : Math.min(300000, 2 ** job.attempts * 15000)
      const finished = this.store.finish(
        job.id,
        status,
        null,
        safeError(error, this.getSettings()),
        delay,
        this.owner,
      )
      if (finished && job.kind === 'analyze')
        this.store.run(
          'UPDATE articles SET state=?,error=? WHERE id=?',
          status === 'failed' ? 'failed' : 'pending',
          safeError(error, this.getSettings()),
          job.payload.id,
        )
    } finally {
      clearInterval(beat)
    }
  }
  async execute(job) {
    if (this.handlers[job.kind]) return this.handlers[job.kind](job.payload)
    if (job.kind === 'collect') return collectSource(job.payload)
    if (job.kind === 'probe') {
      const { fetchSource } = await import('./collect.js')
      const result = await fetchSource(job.payload.source, { force: true })
      return {
        found: result.candidates.length,
        candidates: result.candidates
          .slice(0, 5)
          .map((c) => ({ title: c.title, url: c.url, publishedAt: c.publishedAt })),
      }
    }
    if (job.kind === 'analyze') {
      await extractBody(job.payload.id)
      const input = this.store.input(job.payload.id)
      if (!input) throw Error('内容不存在')
      const run = await runAnalysis(input, { attemptTag: job.payload.attemptTag })
      current().signal.throwIfAborted()
      const output = normalizeAnalysis(run),
        saved = this.store.saveAnalysis(input.id, input.revision, run, output)
      if (saved.fresh && output.relevance === 'pass') {
        this.store.enqueue('group', { id: input.id }, 'group:' + input.id)
        if (output.selected) this.store.enqueue('translate', { id: input.id }, 'translate:' + input.id)
      }
      return { id: input.id, revision: input.revision, ...output }
    }
    if (job.kind === 'group') return groupArticle(job.payload)
    if (job.kind === 'consolidate') return consolidate(job.payload)
    if (job.kind === 'digest') return digestStory(job.payload)
    if (job.kind === 'translate') {
      const result = await translateArticle(job.payload.id)
      return { ...result, quote: await translateQuoted(job.payload.id) }
    }
    if (job.kind === 'report') {
      const { kind, key } = job.payload
      return { daily: composeDaily, weekly: composeWeekly, monthly: composeMonthly }[kind](key)
    }
    if (job.kind === 'evaluate') {
      const row = this.store.one('SELECT * FROM evaluations WHERE id=?', job.payload.id)
      if (!row) throw Error('评测不存在')
      const data = parse(row.data),
        results = []
      for (const item of data.items) {
        const a = this.store.input(item.id)
        if (!a) throw Error('评测内容不存在')
        const run = await runAnalysis(a, { stages: 'selection', attemptTag: 'evaluation:' + job.payload.id }),
          output = normalizeAnalysis(run)
        results.push({
          id: a.id,
          expected: item.selected,
          actual: output.selected,
          scores: output.scores,
          threshold: output.threshold,
          run,
        })
        this.store.run(
          'UPDATE evaluations SET data=?,status=? WHERE id=?',
          json({ ...data, results }),
          results.length === data.items.length ? 'completed' : 'running',
          row.id,
        )
      }
      this.store.changed()
      return {
        id: row.id,
        total: results.length,
        correct: results.filter((r) => r.expected === r.actual).length,
      }
    }
    throw Error('任务类型无效')
  }
  wake() {
    this.store.run("UPDATE jobs SET available_at=? WHERE status='waiting'", this.store.now())
    this.lastSchedule = 0
    this.tick()
  }
  async close() {
    clearInterval(this.timer)
    this.controller.abort()
    await Promise.allSettled([...this.active])
    this.model.close?.()
    await closeHttp()
  }
}
