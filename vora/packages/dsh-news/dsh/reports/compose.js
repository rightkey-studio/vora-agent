// Adapted from AIHOT (MIT); see THIRD_PARTY_NOTICES.md.
import { z } from 'zod'
import { SITE } from '../../industry/site.js'
import { CATEGORIES } from '../../industry/taxonomy.js'
import { promptText, promptVersion } from '../editorial/prompts.js'
import { modelFor } from '../editorial/models.js'
import { addDays, beijingMidnight, isoWeekRange } from '../../contracts/time.js'
import { current } from '../runtime.js'
import { json, parse } from '../store.js'
import { publicArticle } from '../publication.js'
import { chatJson } from '../providers/llm.js'
import { completeReceipt } from '../providers/receipts.js'
const REPORT_VERSION = () => promptVersion('report-daily-lead', 'report-period')
const SECTION_OF = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.section]))
const SECTION_ORDER = [...new Set(CATEGORIES.map((c) => c.section))]
const DEFAULT_SECTION = SECTION_OF.industry ?? SECTION_ORDER.at(-1)
function roleOf(kind, firstParty) {
  if (firstParty) return kind === 'x_search' ? 'X·官方' : '官方'
  if (kind === 'x_search') return 'X·KOL'
  if (kind === 'mp_account') return '公众号'
  return '媒体'
}
async function candidates(start, end) {
  const { store } = current()
  const byFact = /* @__PURE__ */ new Map()
  for (const row of store.all(
    'SELECT id FROM articles WHERE max(timeline_at,coalesce(visible_after,0))>=? AND max(timeline_at,coalesce(visible_after,0))<?',
    start.getTime(),
    end.getTime(),
  )) {
    const a = store.article(row.id)
    if (!publicArticle(a, store.now()) || !a.output.selected || a.backfill) continue
    const key = a.fact_id ? String(a.fact_id) : 'a:' + a.id
    const c = {
      itemId: a.id,
      factId: a.fact_id ? String(a.fact_id) : null,
      storyPublicId: a.story_id,
      title: a.output.titleZh,
      summary: a.output.summaryZh,
      sourceName: a.source.name,
      sourceUrl: a.url,
      sourceId: a.source_id,
      firstParty: a.source.first_party,
      role: roleOf(a.source.kind, a.source.first_party),
      score: a.output.score,
      publishedAt: new Date(a.timeline_at).toISOString(),
      category: a.output.category,
      factKey: key,
    }
    const prev = byFact.get(key)
    if (
      !prev ||
      Number(c.firstParty) > Number(prev.firstParty) ||
      (c.firstParty === prev.firstParty && (c.score ?? 0) > (prev.score ?? 0))
    )
      byFact.set(key, c)
  }
  return [...byFact.values()].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
}
async function recentlyCovered(kind, before, days = 7) {
  const rows = current()
    .store.all(
      'SELECT content FROM reports WHERE kind=? AND key<? AND key>=?',
      kind,
      before,
      addDays(before, -days),
    )
    .map((r) => ({ content: parse(r.content) }))
  const out = /* @__PURE__ */ new Set()
  for (const r of rows) {
    for (const s of r.content.sections ?? [])
      for (const it of s.items ?? []) {
        if (it.itemId) out.add(`a:${it.itemId}`)
        if (it.factId) out.add(it.factId)
        if (it.clusterId) out.add(`c:${it.clusterId}`)
      }
  }
  return out
}
const LeadSchema = z.object({
  title: z.string().max(120),
  leadParagraph: z.string().max(600),
  highlights: z
    .array(z.union([z.number(), z.string()]))
    .max(6)
    .catch([]),
})
async function writeLead(kind, key, entries, model) {
  if (entries.length === 0) return null
  const list = entries
    .slice(0, 30)
    .map((e, i) => `${i + 1}. ${e.title}｜${e.summary.slice(0, 120)}`)
    .join('\n')
  const res = await chatJson({
    model,
    purpose: 'report_lead',
    subject: `report:${kind}:${key}`,
    promptVersion: REPORT_VERSION(),
    system: promptText('report-daily-lead'),
    user: list,
    schema: LeadSchema,
    temperature: 0.3,
    maxTokens: 800,
  })
  const highlights = res.data.highlights
    .map((h) => entries[Number(h) - 1])
    .filter((e) => !!e)
    .map((e) => e.itemId)
  return {
    lead: { title: res.data.title, leadParagraph: res.data.leadParagraph },
    highlights,
    receiptId: res.receiptId,
  }
}
async function saveReport(kind, key, start, end, content, reason, model) {
  current().signal.throwIfAborted()
  const { store } = current()
  store.transaction(() => {
    const old = store.one('SELECT * FROM reports WHERE kind=? AND key=?', kind, key)
    if (old)
      store.run(
        'INSERT INTO report_versions(kind,key,content,created_at) VALUES (?,?,?,?)',
        kind,
        key,
        old.content,
        old.created_at,
      )
    store.run(
      'INSERT INTO reports(kind,key,content,start_at,end_at,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(kind,key) DO UPDATE SET content=excluded.content,start_at=excluded.start_at,end_at=excluded.end_at,created_at=excluded.created_at',
      kind,
      key,
      json(content),
      start.getTime(),
      end.getTime(),
      store.now(),
    )
    store.changed()
  })
}
async function composeDaily(date, reason = 'scheduled') {
  const end = new Date(beijingMidnight(date).getTime() + 8 * 3600 * 1e3)
  const start = new Date(end.getTime() - 864e5)
  const covered = await recentlyCovered('daily', date)
  const all = await candidates(start, end)
  const fresh = all.filter((c) => !covered.has(c.factKey) && !covered.has(`a:${c.itemId}`))
  const perSection = /* @__PURE__ */ new Map()
  const flashes = []
  for (const c of fresh) {
    const label = SECTION_OF[c.category ?? ''] ?? DEFAULT_SECTION
    const list = perSection.get(label) ?? []
    if (list.length < 8) list.push(c)
    else if (flashes.length < 12)
      flashes.push({
        itemId: c.itemId,
        title: c.title,
        sourceName: c.sourceName,
        sourceUrl: c.sourceUrl,
        publishedAt: c.publishedAt,
      })
    perSection.set(label, list)
  }
  const sections = SECTION_ORDER.filter((l) => perSection.get(l)?.length).map((label) => ({
    label,
    items: perSection.get(label).map(({ category: _c, factKey: _f, ...entry }) => entry),
  }))
  const ordered = sections.flatMap((s) => s.items).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
  const model = await modelFor('report')
  const lead = ordered.length ? await writeLead('daily', date, ordered, model) : null
  const content = {
    date,
    lead: lead?.lead ?? null,
    highlights: lead?.highlights ?? [],
    sections,
    flashes,
    metrics: {
      totalEvents: ordered.length,
      sourcesCount: new Set(ordered.map((e) => e.sourceId)).size,
      modelsReleased: perSection.get('模型发布/更新')?.length ?? 0,
      firstPartyEvents: ordered.filter((e) => e.firstParty).length,
    },
    windowStart: start.toISOString(),
    windowEnd: end.toISOString(),
    generator: { version: REPORT_VERSION(), model, repeatsSuppressed: all.length - fresh.length },
  }
  await saveReport('daily', date, start, end, content, reason, model)
  if (lead) await completeReceipt(lead.receiptId)
  return { key: date, entries: ordered.length }
}
const PeriodSchema = z.object({
  // A headline is asked for, but a missing or unusable one leaves the issue on its generic name.
  headline: z.string().max(60).catch(''),
  overview: z.string().max(1500),
  themes: z
    .array(
      z.object({
        heading: z.string().max(60),
        summary: z.string().max(800),
        refs: z.array(z.union([z.number(), z.string()])).transform((refs) => refs.slice(0, 8)),
      }),
    )
    .min(1)
    .transform((themes) => themes.slice(0, 6)),
})
function periodPrompt(kind, startDate, endDateInclusive, top) {
  const list = top
    .map(
      (e, i) =>
        `${i + 1}. [${SECTION_OF[e.category ?? ''] ?? DEFAULT_SECTION}] ${e.title}｜${e.summary.slice(0, 140)}`,
    )
    .join('\n')
  return {
    system: promptText('report-period', {
      kindName: kind === 'weekly' ? '周报' : '月报',
      overviewLength: kind === 'weekly' ? '150–300' : '200–400',
    }),
    user: `本期：${startDate} 至 ${endDateInclusive}
${list}`,
  }
}
async function composePeriod(kind, key, startDate, endDateInclusive, reason) {
  const start = beijingMidnight(startDate)
  const end = beijingMidnight(addDays(endDateInclusive, 1))
  const all = await candidates(start, end)
  const top = all.slice(0, kind === 'weekly' ? 40 : 60)
  const dailyCount = current().store.one(
    "SELECT count(*) n FROM reports WHERE kind='daily' AND key>=? AND key<=?",
    startDate,
    endDateInclusive,
  ).n
  let themes = []
  let headline = ''
  let overview = ''
  let receiptId = null
  const model = await modelFor('report')
  if (top.length) {
    const res = await chatJson({
      model,
      purpose: `report_${kind}`,
      subject: `report:${kind}:${key}`,
      promptVersion: REPORT_VERSION(),
      ...periodPrompt(kind, startDate, endDateInclusive, top),
      schema: PeriodSchema,
      temperature: 0.3,
      maxTokens: 2500,
    })
    receiptId = res.receiptId
    headline = res.data.headline.trim()
    overview = res.data.overview
    themes = res.data.themes.map((t) => ({
      heading: t.heading,
      summary: t.summary,
      storyRefs: t.refs
        .map((r) => top[Number(r) - 1])
        .filter((e) => !!e)
        .map(({ category: _c, factKey: _f, ...e }) => e),
    }))
  }
  const content = {
    kind,
    title: kind === 'weekly' ? `${SITE.name} 周报 · ${key}` : `${SITE.name} 月报 · ${key}`,
    ...(kind === 'weekly' ? { isoLabel: key } : { monthLabel: key }),
    periodStart: startDate,
    periodEnd: endDateInclusive,
    ...(headline ? { headline } : {}),
    overview,
    themes,
    storyOrder: top.map((e) => e.itemId),
    metrics: {
      totalStories: themes.reduce((n, t) => n + t.storyRefs.length, 0),
      selectedCount: all.length,
      reportsCovered: Number(dailyCount),
    },
    generator: { version: REPORT_VERSION(), model },
  }
  await saveReport(kind, key, start, end, content, reason, model)
  if (receiptId) await completeReceipt(receiptId)
  return { key, entries: top.length }
}
async function composeWeekly(label, reason = 'scheduled') {
  const range = isoWeekRange(label)
  if (!range) throw new Error(`bad week label ${label}`)
  return composePeriod('weekly', label, range.start, range.end, reason)
}
async function composeMonthly(label, reason = 'scheduled') {
  const m = /^(\d{4})-(\d{2})$/.exec(label)
  if (!m) throw new Error(`bad month label ${label}`)
  const start = `${label}-01`
  const next =
    Number(m[2]) === 12
      ? `${Number(m[1]) + 1}-01-01`
      : `${m[1]}-${String(Number(m[2]) + 1).padStart(2, '0')}-01`
  return composePeriod('monthly', label, start, addDays(next, -1), reason)
}
export { PeriodSchema, REPORT_VERSION, candidates, composeDaily, composeMonthly, composeWeekly, periodPrompt }
