import { adminView } from './admin-view.js'
import { siteView } from './site-view.js'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { ID, settingsPath, effectiveSettings } from './config.js'
import { createSettingsStore } from './settings-store.js'
import { NewsError, required, validateSource, json, parse } from './store.js'
import { publicArticle, publicView } from './publication.js'
import { sanitizeBody, textToHtml } from './content/sanitize.js'
import { hotStories, manualGroup } from './events/group.js'
import { sourceAvailability } from './collect.js'
import { releaseReceipt } from './providers/receipts.js'
import { rules, validateRules } from './editorial/prompts.js'
import { inTask } from './runtime.js'
import { CAPABILITIES } from './editorial/models.js'
import { isValidDate, isoWeekRange } from '../contracts/time.js'
import { sha256 } from './lib/ids.js'
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const topics = JSON.parse(readFileSync(new URL('../industry/topics.json', import.meta.url), 'utf8'))
const provenance = JSON.parse(readFileSync(new URL('../upstream.json', import.meta.url), 'utf8'))
const check = (yes, message) => {
  if (!yes) throw new NewsError('INVALID_INPUT', message)
}
function object(value) {
  check(value && typeof value === 'object' && !Array.isArray(value), '参数须为对象')
  return value
}
function integer(value, min, max, fallback) {
  if (value === undefined) return fallback
  check(Number.isSafeInteger(value) && value >= min && value <= max, '数值超出范围')
  return value
}
export class NewsDomain {
  constructor(engine, { settingsStore = createSettingsStore(settingsPath()) } = {}) {
    this.engine = engine
    this.store = engine.store
    this.settingsStore = settingsStore
  }
  settings() {
    const { value, revision } = this.settingsStore.read(ID)
    return {
      revision,
      values: Object.fromEntries(
        manifest.dsh.meta.configSchema.fields
          .filter((f) => !f.contextRule)
          .map((f) => [
            f.key,
            f.type === 'secret' ? { configured: Boolean(value[f.key]) } : (value[f.key] ?? f.default ?? ''),
          ]),
      ),
      fields: manifest.dsh.meta.configSchema.fields.filter((f) => !f.contextRule),
    }
  }
  saveSettings(payload) {
    object(payload.patch)
    const known = new Map(manifest.dsh.meta.configSchema.fields.map((f) => [f.key, f]))
    const saved = this.settingsStore.update(ID, required(payload.revision, '配置版本'), (current) => {
      for (const [key, value] of Object.entries(payload.patch)) {
        const f = known.get(key)
        check(Boolean(f), '未知配置字段')
        if (f.type === 'boolean') check(typeof value === 'boolean', '需要布尔值')
        else if (f.type === 'number') check(typeof value === 'number' && Number.isFinite(value), '需要数值')
        else {
          check(typeof value === 'string' && value.length <= (f.maxLength ?? 10000), '配置文本无效')
          if (f.options)
            check(
              f.options.some((o) => (o.value ?? o) === value),
              '配置选项无效',
            )
        }
        if (value === '') delete current[key]
        else current[key] = value
      }
      const effective = effectiveSettings(current)
      inTask({ rules: rules(effective) }, validateRules)
      return current
    })
    this.store.audit('settings.save', ID, { keys: Object.keys(payload.patch) })
    this.engine.wake()
    return { ...this.settings(), revision: saved.revision }
  }
  list(payload = {}) {
    const limit = integer(payload.limit, 1, 100, 30),
      offset = integer(payload.offset, 0, 100000, 0),
      query = payload.query === undefined ? '' : required(payload.query, '搜索词', 200).toLowerCase()
    const topic = topics.topics.find((t) => t.slug === payload.topic)
    if (payload.topic) check(Boolean(topic), '主题不存在')
    const rows = this.store
      .all('SELECT id FROM articles ORDER BY timeline_at DESC,id DESC')
      .map((r) => this.store.article(r.id))
      .filter(
        (a) =>
          publicArticle(a, this.store.now()) &&
          (payload.view !== 'selected' || a.output.selected) &&
          (payload.view !== 'starred' || a.starred) &&
          (!payload.category || a.output.category === payload.category) &&
          (!payload.sourceId || a.source_id === payload.sourceId) &&
          (!query ||
            [a.output.titleZh, a.output.summaryZh, a.originalTitle, a.bodyText].some((s) =>
              String(s ?? '')
                .toLowerCase()
                .includes(query),
            )) &&
          (!topic ||
            (topic.tags ?? []).some((t) => a.output.tags?.includes(t)) ||
            (topic.entityId && a.output.subjects?.includes(topic.entityId))),
      )
    return { items: rows.slice(offset, offset + limit).map(publicView), total: rows.length, offset, limit }
  }
  detail(id) {
    const a = this.store.article(required(id, '内容 ID', 80))
    check(publicArticle(a, this.store.now()), '内容尚未公开或不存在')
    return {
      ...publicView(a),
      originalTitle: a.originalTitle,
      quoted: a.xPost?.quoted
        ? {
            ...a.xPost.quoted,
            translation:
              this.store.one(
                'SELECT text_zh FROM quote_translations WHERE tweet_id=?',
                /\/status\/(\d+)/.exec(a.xPost.quoted.url ?? '')?.[1] ?? '',
              )?.text_zh ?? null,
          }
        : null,
      bodyHtml: a.source.site_fulltext
        ? sanitizeBody(a.bodyHtml ?? textToHtml(a.bodyText ?? ''), a.url)
        : null,
      translation:
        a.source.site_fulltext && a.translation && parse(a.translation)?.revision === a.revision
          ? { ...parse(a.translation), html: sanitizeBody(parse(a.translation).html ?? '', a.url) }
          : null,
      reason: a.output.reasonZh,
      fullText: a.source.site_fulltext,
    }
  }
  report(kind, key) {
    this.validateReport(kind, key)
    const row = this.store.one('SELECT * FROM reports WHERE kind=? AND key=?', kind, key)
    return row ? { ...row, content: parse(row.content) } : null
  }
  validateReport(kind, key) {
    check(['daily', 'weekly', 'monthly'].includes(kind), '报告类型无效')
    check(
      typeof key === 'string' &&
        (kind === 'daily'
          ? isValidDate(key)
          : kind === 'weekly'
            ? Boolean(isoWeekRange(key))
            : /^\d{4}-(0[1-9]|1[0-2])$/.test(key)),
      '刊期无效',
    )
  }
  enqueue(kind, payload, dedupe) {
    const result = this.store.enqueue(kind, payload, dedupe)
    this.engine.tick()
    return { taskId: result.id, status: result.status }
  }
  status() {
    return {
      jobs: this.store.all('SELECT status,count(*) count FROM jobs GROUP BY status'),
      articles: this.store.all('SELECT state,count(*) count FROM articles GROUP BY state'),
      sources: this.store
        .sources()
        .map((s) => ({ ...s, availability: sourceAvailability(s, this.engine.getSettings()) })),
      error: this.engine.error,
      stages: CAPABILITIES,
    }
  }
  usage(p = {}) {
    if (p.date) check(isValidDate(p.date), '日期无效')
    if (p.model) required(p.model, '模型', 300)
    const rows = this.store
      .all(
        'SELECT a.*,r.model,r.purpose,r.subject,r.releases FROM attempts a JOIN receipts r ON r.id=a.receipt_id ORDER BY a.id DESC',
      )
      .filter(
        (r) =>
          (!p.date || new Date(r.started_at).toISOString().slice(0, 10) === p.date) &&
          (!p.model || r.model === p.model),
      )
      .map((r) => ({ ...r, usage: parse(r.usage), cost: parse(r.cost) }))
    const tokens = rows.filter((r) => r.usage && Number.isFinite(r.usage.inputTokens)),
      sum = (key) => tokens.reduce((n, r) => n + (r.usage[key] ?? 0), 0)
    return {
      requests: rows.length,
      totals: tokens.length
        ? {
            inputUncached: sum('inputTokens'),
            inputCached: sum('cacheReadTokens'),
            inputTotal: sum('inputTokens') + sum('cacheReadTokens'),
            output: sum('outputTokens'),
          }
        : { inputUncached: null, inputCached: null, inputTotal: null, output: null },
      rows: rows.slice(0, 200),
      truncated: rows.length > 200,
      note: '调用次数按尝试计数。Token 来自 DSH 回执；缺失用量不估算为零。未知响应的重试可能重复计费。',
    }
  }
  context(p = {}) {
    const catalog = rules(this.engine.getSettings()),
      blocks = catalog.map((r) => ({
        id: r.key,
        key: r.key,
        type: 'rule',
        slot: 'news.pipeline',
        category: r.label,
        owner: ID,
        source: r.overridden ? 'Host 私有配置' : 'prompts/rules.json',
        target: '资讯处理阶段',
        field: 'system / user',
        editable: true,
        text: r.text,
        revision: r.revision,
      }))
    const last = p.purpose
      ? this.store.one(
          "SELECT * FROM receipts WHERE service='llm' AND purpose=? ORDER BY id DESC LIMIT 1",
          p.purpose,
        )
      : this.store.one("SELECT * FROM receipts WHERE service='llm' ORDER BY id DESC LIMIT 1")
    const request = last ? parse(last.request) : null
    const snapshot = request
      ? {
          at: last.created_at,
          revision: request.promptVersion,
          status: `${last.purpose} · ${last.model} · ${last.status}`,
          blocks: [
            {
              id: 'system',
              type: 'runtime',
              slot: 'news.pipeline',
              category: '实际系统规则',
              owner: ID,
              target: last.model,
              field: 'system',
              source: '持久调用回执',
              editable: false,
              text: request.system,
            },
            {
              id: 'user',
              type: 'runtime',
              slot: 'news.pipeline',
              category: '实际材料与任务',
              owner: ID,
              target: last.model,
              field: 'messages',
              source: '持久调用回执',
              editable: false,
              text: typeof request.user === 'string' ? request.user : JSON.stringify(request.user),
            },
          ],
        }
      : null
    return {
      preview: {
        blocks,
        revision: sha256(json(blocks)),
        status: '提示词目录；模板在对应处理阶段填充，浏览不会调用模型。',
      },
      sent: snapshot,
      applied: null,
      stages: CAPABILITIES,
      purposes: this.store
        .all("SELECT DISTINCT purpose FROM receipts WHERE service='llm'")
        .map((r) => r.purpose),
    }
  }
  async dispatch(endpoint, raw = {}) {
    const p = object(raw)
    if (endpoint === 'admin/get') return adminView(this, p.path)
    if (endpoint === 'site/get') return siteView(this, p.path)
    if (endpoint === 'changes/version') return { cursor: this.store.cursor() }
    if (endpoint === 'news/list' || endpoint === 'news/search') return this.list(p)
    if (endpoint === 'news/get') return this.detail(p.id)
    if (endpoint === 'topics/list') return topics
    if (endpoint === 'hot/list') return hotStories(this.store)
    if (endpoint === 'story/get') {
      let story = this.store.one('SELECT * FROM stories WHERE id=?', required(p.id, '事件 ID', 80))
      const visited = new Set()
      while (story?.merged_into && !visited.has(story.id)) {
        visited.add(story.id)
        story = this.store.one('SELECT * FROM stories WHERE id=?', story.merged_into)
      }
      check(Boolean(story), '事件不存在')
      return {
        ...story,
        items: this.store
          .all(
            'SELECT m.article_id FROM members m JOIN facts f ON f.id=m.fact_id WHERE f.story_id=?',
            story.id,
          )
          .map((r) => this.store.article(r.article_id))
          .filter((a) => publicArticle(a, this.store.now()))
          .map(publicView),
      }
    }
    if (endpoint === 'reader/get') {
      const rows = this.store.all('SELECT article_id,starred,read_at FROM bookmarks').map(r => ({...r, article: this.store.article(r.article_id)})).filter(r => r.article)
      return {starred: rows.filter(r => r.starred).map(r => ({id:r.article_id,title:r.article.output?.titleZh??r.article.originalTitle,summary:r.article.output?.summaryZh??null,sourceName:r.article.source.name,savedAt:new Date(r.read_at??r.article.discovered_at).toISOString(),publishedAt:r.article.published_at?new Date(r.article.published_at).toISOString():null,score:r.article.output?.score??null,aiSelected:Boolean(r.article.output?.selected)})),read:rows.filter(r=>r.read_at).sort((a,b)=>b.read_at-a.read_at).map(r=>r.article_id)}
    }
    if (endpoint === 'bookmark/save') {
      check(Boolean(this.store.article(p.id)), '内容不存在')
      if (p.starred !== undefined) check(typeof p.starred === 'boolean', '收藏值无效')
      this.store.run(
        'INSERT INTO bookmarks(article_id,starred,read_at) VALUES (?,?,?) ON CONFLICT(article_id) DO UPDATE SET starred=coalesce(?,starred),read_at=coalesce(?,read_at)',
        p.id,
        Number(p.starred ?? false),
        p.read ? this.store.now() : null,
        p.starred === undefined ? null : Number(p.starred),
        p.read ? this.store.now() : null,
      )
      this.store.changed()
      return { saved: true }
    }
    if (endpoint === 'reports/list')
      return this.store.all(
        'SELECT kind,key,start_at,end_at,created_at FROM reports ORDER BY end_at DESC LIMIT 100',
      )
    if (endpoint === 'reports/get') return this.report(p.kind, p.key)
    if (endpoint === 'reports/generate') {
      this.validateReport(p.kind, p.key)
      return this.enqueue('report', { kind: p.kind, key: p.key }, 'report:' + p.kind + ':' + p.key)
    }
    if (endpoint === 'sources/list') return this.status().sources
    if (endpoint === 'sources/save') return this.store.saveSource(p.source, p.revision)
    if (endpoint === 'sources/probe') return this.enqueue('probe', { source: validateSource(p.source) })
    if (endpoint === 'sources/collect') {
      check(Boolean(this.store.source(p.sourceId)), '信源不存在')
      return this.enqueue(
        'collect',
        { sourceId: p.sourceId, limit: integer(p.limit, 1, 100, undefined), manual: true },
        'collect:' + p.sourceId,
      )
    }
    if (endpoint === 'content/import') {
      const source = this.store.source(p.sourceId)
      check(source?.kind === 'external', '导入渠道需要 external 信源')
      check(Array.isArray(p.items) && p.items.length > 0 && p.items.length <= 100, '单次导入 1–100 条')
      const rows = p.items.map((item) =>
        this.store.ingest(source, { ...object(item), identityKey: undefined }),
      )
      for (const row of rows)
        if (row.created || row.revised) this.store.enqueue('analyze', { id: row.id }, 'analyze:' + row.id)
      this.engine.tick()
      return rows
    }
    if (endpoint === 'content/list')
      return this.store
        .all(
          'SELECT id,state,error,revision,discovered_at FROM articles ORDER BY discovered_at DESC LIMIT 200',
        )
        .map((r) => ({ ...r, title: this.store.article(r.id).originalTitle }))
    if (endpoint === 'content/diagnose') {
      const a = this.store.article(required(p.id, '内容 ID', 80))
      check(Boolean(a), '内容不存在')
      return {
        ...a,
        data: undefined,
        analysis_run: undefined,
        receipts: this.store.all(
          'SELECT id,purpose,model,status,attempts,releases,error FROM receipts WHERE subject LIKE ? ORDER BY id DESC',
          'article:' + p.id + '%',
        ),
      }
    }
    if (endpoint === 'content/reprocess') {
      check(Boolean(this.store.article(p.id)), '内容不存在')
      return this.enqueue('analyze', { id: p.id, attemptTag: randomUUID() }, 'analyze:' + p.id)
    }
    if (endpoint === 'group/manual')
      return manualGroup(
        this.store,
        required(p.id, '内容 ID', 80),
        p.factId === null ? null : integer(p.factId, 1, 1e9, undefined),
      )
    if (endpoint === 'group/reprocess') {
      check(Boolean(this.store.article(p.id)), '内容不存在')
      return this.enqueue('group', { id: p.id, force: true }, 'group:' + p.id)
    }
    if (endpoint === 'runs/list')
      return {
        jobs: this.store
          .all(
            'SELECT id,kind,status,attempts,result,error,created_at,updated_at FROM jobs ORDER BY created_at DESC LIMIT 150',
          )
          .map((r) => ({ ...r, result: parse(r.result) })),
        receipts: this.store.all(
          'SELECT id,service,purpose,subject,model,status,attempts,releases,error,created_at FROM receipts ORDER BY id DESC LIMIT 150',
        ),
      }
    if (endpoint === 'tasks/get') return this.store.job(required(p.taskId, '任务 ID', 80))
    if (endpoint === 'tasks/retry') {
      const job = this.store.job(required(p.taskId, '任务 ID', 80))
      check(job && ['failed', 'waiting'].includes(job.status), '任务不可重试')
      check(
        !this.store.one(
          "SELECT 1 FROM jobs WHERE dedupe=? AND status IN ('running','queued','waiting') AND id<>?",
          job.dedupe,
          job.id,
        ),
        '已有同类任务',
      )
      this.store.finish(job.id, 'queued')
      this.engine.tick()
      return { taskId: job.id }
    }
    if (endpoint === 'receipt/retry') {
      check(p.possibleDuplicateCharge === true, '重试前须确认可能重复计费')
      return releaseReceipt(this.store, integer(p.id, 1, 1e12), true)
    }
    if (endpoint === 'status/get') return this.status()
    if (endpoint === 'settings/get') return this.settings()
    if (endpoint === 'settings/save' || endpoint === 'prompts/save') return this.saveSettings(p)
    if (endpoint === 'models/list') {
      const providers = this.engine.ctx.llm?.listProviders() ?? []
      return Promise.all(
        providers.map(async (provider) => ({
          ...provider,
          models: await this.engine.ctx.llm.listModels(provider.id).catch(() => []),
        })),
      )
    }
    if (endpoint === 'context/preview') return this.context(p)
    if (endpoint === 'context/usage' || endpoint === 'usage/get') return this.usage(p)
    if (endpoint === 'pipeline/get')
      return {
        stages: CAPABILITIES,
        provenance,
        selection: { T1: 60, T1_5: 65, T2: 76, scoreCalls: 2, understandFloor: 50 },
        rules: rules(this.engine.getSettings()),
        revision: this.settingsStore.read(ID).revision,
      }
    if (endpoint === 'evaluations/list')
      return this.store
        .all('SELECT * FROM evaluations ORDER BY created_at DESC LIMIT 50')
        .map((r) => ({ ...r, data: parse(r.data) }))
    if (endpoint === 'evaluations/create') {
      check(Array.isArray(p.items) && p.items.length > 0 && p.items.length <= 30, '评测需要 1–30 个样本')
      for (const it of p.items)
        check(typeof it.selected === 'boolean' && Boolean(this.store.article(it.id)), '评测样本无效')
      const id = randomUUID()
      this.store.run(
        'INSERT INTO evaluations VALUES (?,?,?,?)',
        id,
        json({ name: required(p.name, '评测名称', 120), items: p.items }),
        'queued',
        this.store.now(),
      )
      return { ...this.enqueue('evaluate', { id }), evaluationId: id }
    }
    throw new NewsError('INVALID_INPUT', '未知资讯接口：' + endpoint)
  }
}
