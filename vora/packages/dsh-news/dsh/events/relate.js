// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { z } from 'zod'
import { beijingDate, beijingTime } from '../../contracts/time.js'
import { promptText, promptVersion } from '../editorial/prompts.js'
const RELATE_PROMPT_VERSION = () => promptVersion('group-batch', 'group-pair', 'group-signal')
const RELATIONS = ['SAME_OCCURRENCE', 'SAME_STORY', 'UNRELATED', 'ROUNDUP']
const BATCH_SYSTEM = () => promptText('group-batch')
const PAIR_SYSTEM = () => promptText('group-pair')
const SIGNAL_SYSTEM = () => promptText('group-signal')
const RelationSchema = z.enum(RELATIONS).catch('UNRELATED')
const BatchSchema = z.object({
  query: z.string().max(400).catch(''),
  decisions: z
    .array(
      z.object({
        id: z.string(),
        relation: RelationSchema,
        confidence: z.coerce.number().min(0).max(1).catch(0.5),
        note: z.string().max(400).catch(''),
      }),
    )
    .catch([]),
})
const PairSchema = z.object({
  a: z.string().max(400).catch(''),
  b: z.string().max(400).catch(''),
  relation: RelationSchema,
  difference: z.string().max(400).catch(''),
  confidence: z.coerce.number().min(0).max(1).catch(0.5),
})
const SignalSchema = z.object({
  decisions: z
    .array(
      z.object({
        id: z.string(),
        relation: RelationSchema,
        confidence: z.coerce.number().min(0).max(1).catch(0.5),
      }),
    )
    .catch([]),
})
function when(at) {
  return at ? `${beijingDate(at)} ${beijingTime(at)}` : '未知'
}
function describeReport(r, label, extra = '') {
  const f = r.frame
  return [
    `【${label}】${extra}`,
    `标题：${r.title}`,
    `来源：${r.source}${r.firstParty ? '（当事方/官方）' : ''}｜发布时间：${when(r.at)}`,
    `摘要：${(r.summary ?? '').slice(0, 360) || '（无）'}`,
    f && (f.subject || f.action || f.object)
      ? `事实要素：主体=${f.subject || '?'}；动作=${f.action || '?'}；对象=${f.object || '?'}；日期=${f.occurredAt || '未知'}`
      : null,
  ]
    .filter(Boolean)
    .join('\n')
}
const candidateKey = (index) => `C${index + 1}`
function batchUser(query, cands, queryLabel = '新报道') {
  const list = cands
    .map((c, i) =>
      describeReport(
        c.report,
        `候选 ${candidateKey(i)}`,
        `（该事实已有 ${c.members} 篇报道；事实标题：${c.factTitle}）`,
      ),
    )
    .join('\n\n')
  return `${describeReport(query, queryLabel)}

${list}

${queryLabel}与每个候选的关系是什么？`
}
function pairUser(a, b) {
  return `${describeReport(a, '报道 A')}

${describeReport(b, '报道 B')}

这两篇报道是什么关系？`
}
function verdictsByFact(decisions, cands) {
  const out = /* @__PURE__ */ new Map()
  for (const d of decisions) {
    const n = Number(String(d.id).trim().replace(/^C/i, ''))
    const c = Number.isInteger(n) ? cands[n - 1] : void 0
    if (c && !out.has(c.factId))
      out.set(c.factId, { relation: d.relation, confidence: d.confidence, note: d.note ?? '' })
  }
  for (const c of cands)
    if (!out.has(c.factId)) out.set(c.factId, { relation: 'UNRELATED', confidence: 0, note: '' })
  return out
}
function sameOccurrence(cands, verdicts) {
  return cands
    .filter((c) => verdicts.get(c.factId)?.relation === 'SAME_OCCURRENCE')
    .sort(
      (a, b) => verdicts.get(b.factId).confidence - verdicts.get(a.factId).confidence || b.score - a.score,
    )
}
function storyForDevelopment(cands, verdicts) {
  return (
    cands
      .filter((c) => c.storyRoot && verdicts.get(c.factId)?.relation === 'SAME_STORY')
      .sort((a, b) => b.score - a.score)[0] ?? null
  )
}
function looksLikeRoundup(cands, verdicts) {
  return cands.length > 0 && cands.every((c) => verdicts.get(c.factId)?.relation === 'ROUNDUP')
}
function signalTarget(cands, verdicts, minReactionConfidence = 0.8) {
  return (
    sameOccurrence(cands, verdicts)[0] ??
    cands
      .filter(
        (c) =>
          verdicts.get(c.factId)?.relation === 'SAME_STORY' &&
          verdicts.get(c.factId).confidence >= minReactionConfidence,
      )
      .sort((a, b) => b.score - a.score)[0] ??
    null
  )
}
const TIE_MIN_CONFIDENCE = 0.8
function firmlyTied(relation, confidence, minConfidence = TIE_MIN_CONFIDENCE) {
  return (relation === 'SAME_OCCURRENCE' || relation === 'SAME_STORY') && (confidence ?? 0) >= minConfidence
}
const STORY_REVIEW_MIN_CONFIDENCE = 0.75
function reportText(title, summary) {
  return `${title}。${(summary ?? '').slice(0, 300)}`
}
function lexicalSimilarity(a, b) {
  const grams = (s) => {
    const chars = [...s.replace(/\s+/g, '')]
    return new Set(chars.map((_c, i) => chars.slice(i, i + 2).join('')).filter((g2) => g2.length === 2))
  }
  const g = grams(a),
    h = grams(b)
  if (!g.size || !h.size) return 0
  let inter = 0
  for (const x of g) if (h.has(x)) inter++
  return inter / Math.min(g.size, h.size)
}
export {
  BATCH_SYSTEM,
  BatchSchema,
  PAIR_SYSTEM,
  PairSchema,
  RELATE_PROMPT_VERSION,
  RELATIONS,
  SIGNAL_SYSTEM,
  STORY_REVIEW_MIN_CONFIDENCE,
  SignalSchema,
  TIE_MIN_CONFIDENCE,
  batchUser,
  candidateKey,
  describeReport,
  firmlyTied,
  lexicalSimilarity,
  looksLikeRoundup,
  pairUser,
  reportText,
  sameOccurrence,
  signalTarget,
  storyForDevelopment,
  verdictsByFact,
}
