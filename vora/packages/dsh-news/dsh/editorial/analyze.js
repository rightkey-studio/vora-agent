// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { z } from 'zod'
import { CATEGORY_KEYS } from '../../contracts/taxonomy.js'
import { CATEGORIES } from '../../industry/taxonomy.js'
import { SELECTION } from '../../industry/selection.js'
import { chatJson, MODELS } from '../providers/llm.js'
import { ProviderRejectedError } from '../providers/receipts.js'
import { collapseWhitespace } from '../lib/text.js'
import { modelFor } from './models.js'
import { buildMaterial, firstImagePart } from './input.js'
import { pageFetchable } from '../content/extract.js'
import { current } from '../runtime.js'
import {
  buildArticlePrompt,
  buildLongTweetPrompt,
  buildShortTweetPrompt,
  finalizeCopy,
  isShortTweetInput,
  looksZh,
  MAX_BODY_CHARS,
  missingEvidence,
  needsShortTweetTranslation,
  parseTranslateOutput,
  PREFILTER_SYSTEM,
  prefilterUser,
  translateInputOf,
  UNDERSTAND_SYSTEM,
  understandUser,
} from './writing.js'
import {
  CATEGORY_BY_ITEM_TYPE,
  CATEGORY_GUIDE,
  CATEGORY_TAGS,
  ENTITIES,
  ENTITY_TAGS,
  ITEM_TYPES,
  normalizeTags,
  TOPIC_TAGS,
} from './vocabulary.js'
import { promptText, promptVersion } from './prompts.js'
const PROMPT_VERSIONS = {
  get prefilter() {
    return promptVersion('prefilter')
  },
  get score() {
    return promptVersion('selection-score')
  },
  get understand() {
    return promptVersion('understand')
  },
  get summarize() {
    return promptVersion(
      'summarize-article',
      'summarize-article-empty',
      'summarize-short-post',
      'summarize-short-post-quoted',
      'summarize-long-post',
      'summarize-long-post-quoted',
      'identity-context',
    )
  },
  get structure() {
    return promptVersion('structure')
  },
}
const SCORE_CALLS = 2
function tierThreshold(tier) {
  return SELECTION.thresholds[tier] ?? null
}
const UNDERSTAND_FLOOR = SELECTION.understandFloor
const SCORE_CALL = {
  'glm-5.3-flash-selection': { temperature: 1, maxTokens: 65536, timeoutMs: 18e4 },
}
const scoreCall = (model) => SCORE_CALL[model] ?? { temperature: 0.2, maxTokens: 1024, timeoutMs: 12e4 }
const SCORE_SYSTEM = () => promptText('selection-score')
const ScoreSchema = z.object({ attentionScore: z.coerce.number().int().min(0).max(100) })
const SCORE_TIME = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})
function scoreInputTime(at) {
  const ms = at.getTime() % 1e3
  return `${SCORE_TIME.format(at).replace(' ', 'T')}${ms ? `.${String(ms).padStart(3, '0')}` : ''}+08:00`
}
function buildScoreInput(a) {
  let body
  if (a.xPost) {
    const quoted = a.xPost.quoted?.text
      ? `

[引用 ${a.xPost.quoted.handle ? `@${a.xPost.quoted.handle}` : '原推文'}]：${a.xPost.quoted.text}`
      : ''
    body = `${String(a.xPost.text ?? '').trim()}${quoted}`.trim()
  } else {
    body = (a.bodyText ?? a.excerpt ?? '').trim()
  }
  if (!body) body = a.title
  const at = a.publishedAt ?? a.discoveredAt ?? null
  return [
    '请按系统规则评估以下单篇材料所代表的事件。只输出 attentionScore。',
    `【发布时间（北京时间）】
${at ? scoreInputTime(at) : ''}`,
    `【标题】
${a.title.trim()}`,
    `【完整正文】
${body.length > MAX_BODY_CHARS ? body.slice(0, MAX_BODY_CHARS) : body}`,
  ].join('\n\n')
}
const PrefilterSchema = z.object({
  label: z.preprocess(
    (v) =>
      String(v ?? '')
        .trim()
        .toUpperCase(),
    z.enum(['PASS', 'BLOCK', 'UNKNOWN']),
  ),
  reason: z.string().max(200).catch(''),
})
const FactSchema = z
  .object({
    title: z.string().max(80),
    subject: z.string().max(80).nullable().optional(),
    action: z.string().max(80).nullable().optional(),
    object: z.string().max(160).nullable().optional(),
    occurredAt: z.string().nullable().optional(),
  })
  .nullable()
  .catch(null)
const StructureSchema = z.object({
  category: z.enum(CATEGORY_KEYS).nullable().catch(null),
  tags: z.array(z.string()).max(12).catch([]),
  subjects: z.array(z.string()).max(6).catch([]),
  fact: FactSchema,
})
const UnderstandSchema = z.object({
  itemType: z.enum(ITEM_TYPES),
  authorRole: z.enum(['principal', 'observer', 'relayer']).catch('relayer'),
  tags: z.array(z.string()).max(12).catch([]),
  editorialJudgment: z.string().max(400).catch(''),
  titleZh: z.string().trim().min(1).max(200),
  summaryZh: z.string().trim().min(1).max(4e3),
})
const SummarizeSchema = z.object({ titleZh: z.string(), summaryZh: z.string(), bodyZh: z.string() })
const ZH_COUNT = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']
const STRUCTURE_SYSTEM = () =>
  promptText('structure', {
    categoryCount: ZH_COUNT[CATEGORIES.length] ?? String(CATEGORIES.length),
    categoryGuide: CATEGORY_GUIDE,
    categoryTags: CATEGORY_TAGS.join('、'),
    topicTags: TOPIC_TAGS.join('、'),
    entityTags: ENTITY_TAGS.join('、'),
    entities: Object.entries(ENTITIES)
      .map(([id, e]) => `${id}（${e.aliases.slice(0, 3).join('/')}）`)
      .join('，'),
  })
const isContentFilter = (error) =>
  error instanceof ProviderRejectedError && !error.retryable && /contentFilter|"1301"/.test(error.message)
function waitsForPage(a) {
  return a.bodyStatus === 'pending' && !a.bodyText && !a.xPost && pageFetchable(a.url, a.source.kind)
}
class AnalysisInterruptedError extends Error {}
function checkAnalysisRunning() {
  if (current().signal.aborted)
    throw new AnalysisInterruptedError('worker shutting down between analysis stages')
}
const subjectOf = (a) => `article:${a.id}@${a.revision}`
const tagged = (attemptTag, step) => [attemptTag, step].filter(Boolean).join(':') || void 0
async function runPrefilter(a, opts) {
  const model = await modelFor('prefilter')
  checkAnalysisRunning()
  const res = await chatJson({
    model,
    purpose: 'prefilter_article',
    subject: subjectOf(a),
    promptVersion: PROMPT_VERSIONS.prefilter,
    system: PREFILTER_SYSTEM(),
    user: prefilterUser(a),
    schema: PrefilterSchema,
    temperature: 0,
    maxTokens: 512,
    attemptTag: opts.attemptTag,
  })
  const label = res.data.label === 'BLOCK' && missingEvidence(a) ? 'UNKNOWN' : res.data.label
  return { label, reason: res.data.reason, model: res.model, receiptId: res.receiptId, reused: res.reused }
}
async function runScores(a, threshold, opts) {
  const model = opts.scoreModel ?? (await modelFor('score'))
  const call = scoreCall(model)
  const input = buildScoreInput(a)
  const values = []
  const receiptIds = []
  let reused = true
  for (let i = 0; i < SCORE_CALLS; i++) {
    checkAnalysisRunning()
    try {
      const res = await chatJson({
        model,
        purpose: 'score_article',
        subject: subjectOf(a),
        promptVersion: PROMPT_VERSIONS.score,
        system: SCORE_SYSTEM(),
        user: input,
        schema: ScoreSchema,
        temperature: call.temperature,
        maxTokens: call.maxTokens,
        timeoutMs: call.timeoutMs,
        // Each call is its own paid request; an explicit re-evaluation gets new ones.
        attemptTag: tagged(opts.attemptTag, `score-${i + 1}`),
      })
      values.push(res.data.attentionScore)
      receiptIds.push(res.receiptId)
      reused &&= res.reused
    } catch (error) {
      if (isContentFilter(error))
        return { model, threshold, values, receiptIds, reused: false, refused: true }
      throw error
    }
  }
  return { model, threshold, values, receiptIds, reused }
}
async function runStructure(a, opts) {
  const model = await modelFor('structure')
  checkAnalysisRunning()
  const res = await chatJson({
    model,
    purpose: 'structure_article',
    subject: subjectOf(a),
    promptVersion: PROMPT_VERSIONS.structure,
    system: STRUCTURE_SYSTEM(),
    user: buildMaterial(a),
    schema: StructureSchema,
    temperature: 0.2,
    maxTokens: 800,
    attemptTag: tagged(opts.attemptTag, 'structure'),
  })
  const subjects = [
    ...new Set(res.data.subjects.map((s) => s.trim().toLowerCase()).filter((s) => s in ENTITIES)),
  ]
  return {
    model: res.model,
    category: res.data.category,
    tags: normalizeTags(res.data.tags),
    subjects,
    fact: res.data.fact,
    receiptId: res.receiptId,
    reused: res.reused,
  }
}
async function runUnderstand(a, opts) {
  const model = await modelFor('understand')
  const text = understandUser(a)
  const call = (image2) => {
    checkAnalysisRunning()
    return chatJson({
      model,
      purpose: 'understand_article',
      subject: subjectOf(a),
      promptVersion: PROMPT_VERSIONS.understand,
      system: UNDERSTAND_SYSTEM(),
      user: image2 ? [{ type: 'text', text }, image2] : text,
      schema: UnderstandSchema,
      temperature: 0.2,
      maxTokens: 16384,
      timeoutMs: 18e4,
      attemptTag: tagged(opts.attemptTag, 'understand'),
    })
  }
  const image = MODELS[model]?.vision === false ? null : await firstImagePart(a)
  let res
  try {
    res = await call(image)
  } catch (error) {
    if (isContentFilter(error)) return null
    if (!image || !(error instanceof ProviderRejectedError) || error.retryable) throw error
    try {
      res = await call(null)
    } catch (retryError) {
      if (isContentFilter(retryError)) return null
      throw retryError
    }
  }
  const d = res.data
  const copy = finalizeCopy(translateInputOf(a), { titleZh: d.titleZh, summaryZh: d.summaryZh })
  return {
    kind: 'understand',
    model: res.model,
    titleZh: copy.titleZh,
    summaryZh: copy.summaryZh,
    reasonZh: d.editorialJudgment.trim() || null,
    tags: normalizeTags(d.tags, { fallbackCategory: CATEGORY_BY_ITEM_TYPE[d.itemType] }),
    itemType: d.itemType,
    authorRole: d.authorRole,
    identityGuard: copy.identityGuard,
    receiptIds: [res.receiptId],
    reused: res.reused,
  }
}
async function runSummarize(a, opts) {
  const t = translateInputOf(a)
  const isX = t.sourceKind === 'x_search'
  const short = isShortTweetInput(t)
  const main = collapseWhitespace(t.mainText || t.title)
  const plain = { reasonZh: null, tags: null, receiptIds: [], reused: true }
  if (short && !needsShortTweetTranslation(main))
    return { kind: 'verbatim', model: null, titleZh: main, summaryZh: main, ...plain }
  if (!short && t.text.trim().length < 20)
    return { kind: 'none', model: null, titleZh: looksZh(t.title) ? t.title : '', summaryZh: '', ...plain }
  const model = await modelFor('summarize')
  checkAnalysisRunning()
  const res = await chatJson({
    model,
    purpose: 'summarize_article',
    subject: subjectOf(a),
    promptVersion: PROMPT_VERSIONS.summarize,
    system: '',
    user: short ? buildShortTweetPrompt(t) : isX ? buildLongTweetPrompt(t) : buildArticlePrompt(t),
    schema: SummarizeSchema,
    json: false,
    parse: parseTranslateOutput,
    temperature: 0.2,
    maxTokens: 2048,
    attemptTag: tagged(opts.attemptTag, 'summarize'),
  })
  const p = res.data
  const draft = short
    ? { titleZh: p.titleZh || (looksZh(main) ? main : ''), summaryZh: p.bodyZh || p.summaryZh }
    : isX
      ? { titleZh: p.titleZh, summaryZh: p.summaryZh || p.bodyZh }
      : { titleZh: p.titleZh || (looksZh(t.title) ? t.title : ''), summaryZh: p.summaryZh }
  const copy = finalizeCopy(t, draft)
  return {
    kind: 'summarize',
    model: res.model,
    titleZh: copy.titleZh,
    summaryZh: copy.summaryZh,
    reasonZh: null,
    tags: null,
    identityGuard: copy.identityGuard,
    receiptIds: [res.receiptId],
    reused: res.reused,
  }
}
async function runAnalysis(a, opts = {}) {
  checkAnalysisRunning()
  const prefilter = await runPrefilter(a, opts)
  if (prefilter.label === 'BLOCK') return { prefilter, scores: null, writing: null, structure: null }
  const threshold = tierThreshold(a.source.tier)
  if (opts.stages === 'selection') {
    const scores = threshold === null ? null : await runScores(a, threshold, opts)
    return { prefilter, scores, writing: null, structure: null }
  }
  const structure = runStructure(a, opts).then(
    (value) => ({ value }),
    (error) => ({ error }),
  )
  try {
    const scores = threshold === null ? null : await runScores(a, threshold, opts)
    const sum =
      scores && !scores.refused && scores.values.length === SCORE_CALLS
        ? scores.values.reduce((total, v) => total + v, 0)
        : null
    const near =
      sum !== null && (sum >= scores.threshold * SCORE_CALLS || sum > UNDERSTAND_FLOOR * SCORE_CALLS)
    const writing = (near ? await runUnderstand(a, opts) : null) ?? (await runSummarize(a, opts))
    const s = await structure
    if ('error' in s) throw s.error
    return { prefilter, scores, writing, structure: s.value }
  } finally {
    await structure
  }
}
function normalizeAnalysis(run) {
  const label = run.prefilter.label
  const titleZh = collapseWhitespace(run.writing?.titleZh ?? '')
  const summaryZh = (run.writing?.summaryZh ?? '').trim()
  const relevance = label === 'BLOCK' ? 'block' : run.writing && (!titleZh || !summaryZh) ? 'unknown' : 'pass'
  const values = run.scores && !run.scores.refused ? run.scores.values : null
  const sum = values?.length === SCORE_CALLS ? values.reduce((total, v) => total + v, 0) : null
  const score = sum === null ? null : Math.floor(sum / SCORE_CALLS)
  const threshold = run.scores?.threshold ?? null
  const selected =
    relevance === 'pass' && sum !== null && threshold !== null && sum >= threshold * SCORE_CALLS
  const subjects = run.structure?.subjects ?? []
  const tags = [...(run.writing?.tags ?? run.structure?.tags ?? [])]
  for (const s of subjects) {
    const display = ENTITIES[s]?.displayTag
    if (display && !tags.includes(display)) tags.push(display)
  }
  return {
    relevance,
    selected,
    score,
    scores: values,
    scoreModel: run.scores?.model ?? null,
    scoreRefused: run.scores?.refused ?? false,
    threshold,
    category: run.structure?.category ?? null,
    tags,
    subjects,
    titleZh,
    summaryZh,
    reasonZh: run.writing?.reasonZh ?? null,
    fact: run.structure?.fact ?? null,
  }
}
export {
  AnalysisInterruptedError,
  PROMPT_VERSIONS,
  SCORE_CALLS,
  SCORE_SYSTEM,
  ScoreSchema,
  UNDERSTAND_FLOOR,
  buildMaterial,
  buildScoreInput,
  normalizeAnalysis,
  runAnalysis,
  scoreInputTime,
  tierThreshold,
  waitsForPage,
}
