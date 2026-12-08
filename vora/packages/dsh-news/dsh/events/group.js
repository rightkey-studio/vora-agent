import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { current } from '../runtime.js'
import { json, parse } from '../store.js'
import { historical } from '../publication.js'
import { chatJson } from '../providers/llm.js'
import { embeddingsAvailable, ensureEmbeddings, cosine } from '../providers/embeddings.js'
import { modelFor } from '../editorial/models.js'
import { promptText, promptVersion } from '../editorial/prompts.js'
import {
  BATCH_SYSTEM,
  BatchSchema,
  PAIR_SYSTEM,
  PairSchema,
  RELATE_PROMPT_VERSION,
  batchUser,
  pairUser,
  reportText,
  lexicalSimilarity,
  verdictsByFact,
  sameOccurrence,
  storyForDevelopment,
  firmlyTied,
  SIGNAL_SYSTEM,
  SignalSchema,
  signalTarget,
} from './relate.js'
const report = (a) => ({
  title: a.output?.titleZh || a.title,
  summary: a.output?.summaryZh || a.excerpt,
  source: a.source.name,
  firstParty: a.source.first_party,
  at: new Date(a.published_at ?? a.discovered_at),
  frame: a.output?.fact,
})
const text = (a) => reportText(report(a).title, report(a).summary)
export const participantKey = (s) => (s.signal_group_id ? `group:${s.signal_group_id}` : `source:${s.id}`)
function signal(store, a, storyId, kind) {
  store.run(
    'INSERT INTO signals VALUES (?,?,?,?,?,?) ON CONFLICT(article_id) DO UPDATE SET story_id=excluded.story_id,participant=excluded.participant,kind=excluded.kind',
    a.id,
    storyId,
    a.source_id,
    participantKey(a.source),
    kind,
    a.published_at ?? a.discovered_at,
  )
}
async function recall(a) {
  const { store } = current(),
    pool = store
      .all(
        "SELECT m.article_id,m.fact_id,f.story_id,f.title FROM members m JOIN facts f ON f.id=m.fact_id JOIN stories s ON s.id=f.story_id JOIN articles a ON a.id=m.article_id WHERE s.merged_into IS NULL AND m.role IN ('primary','report') AND a.discovered_at>? AND a.id<>?",
        store.now() - 14 * 86400000,
        a.id,
      )
      .map((r) => ({ ...r, a: store.article(r.article_id) }))
  const vectors = embeddingsAvailable()
      ? await ensureEmbeddings([
          { id: a.id, text: text(a) },
          ...pool.map((r) => ({ id: r.a.id, text: text(r.a) })),
        ])
      : null,
    best = new Map()
  for (const r of pool) {
    let score = vectors
      ? cosine(vectors.get(a.id) ?? [], vectors.get(r.a.id) ?? [])
      : lexicalSimilarity(text(a), text(r.a))
    const referenced =
      (a.xPost?.replyTo === r.a.xPost?.tweetId && Boolean(a.xPost?.replyTo)) ||
      a.xPost?.quoted?.url === r.a.url
    if (referenced) score = 1
    if (score < (vectors ? 0.6 : 0.25)) continue
    const old = best.get(r.fact_id)
    if (old && old.score >= score) continue
    const peers = pool
      .filter((p) => p.fact_id === r.fact_id)
      .sort(
        (x, y) =>
          Number(y.a.source.first_party) - Number(x.a.source.first_party) ||
          x.a.discovered_at - y.a.discovered_at,
      )
    best.set(r.fact_id, {
      factId: r.fact_id,
      storyId: r.story_id,
      factTitle: r.title,
      score,
      report: report(peers[0].a),
      members: peers.length,
      storyRoot:
        store.one('SELECT id FROM facts WHERE story_id=? ORDER BY created_at,id LIMIT 1', r.story_id)?.id ===
        r.fact_id,
    })
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, 10)
}
async function pair(a, b, subject, stage = 'groupReview') {
  return chatJson({
    model: await modelFor(stage),
    purpose: stage === 'groupReview' ? 'group_review' : 'group_story',
    subject,
    promptVersion: RELATE_PROMPT_VERSION(),
    system: PAIR_SYSTEM(),
    user: pairUser(a, b),
    schema: PairSchema,
    temperature: 0,
    maxTokens: 1000,
  })
}
export async function groupArticle({ id, force = false }) {
  const { store } = current(),
    a = store.article(id)
  if (!a) return { verdict: 'missing' }
  if (a.manual || store.one('SELECT 1 FROM meta WHERE key=?', 'standalone:' + id))
    return { verdict: 'manual' }
  if (a.fact_id && !force) return { verdict: 'kept', factId: a.fact_id, storyId: a.story_id }
  if (historical(a) || a.source.participation_mode === 'isolated')
    return { verdict: 'historical-or-isolated' }
  if (a.source.participation_mode === 'editorial' && a.output?.relevance !== 'pass')
    return { verdict: 'standalone' }
  const cands = await recall(a),
    receipts = [],
    query = report(a)
  let verdicts = new Map(),
    factId = null,
    storyId = null,
    verdict = 'new-story'
  if (a.source.participation_mode === 'hot_signal') {
    if (!embeddingsAvailable()) return { verdict: 'signal-unmatched' }
    const clear = cands.filter((c) => c.score >= 0.72).slice(0, 4)
    if (!clear.length) return { verdict: 'signal-unmatched' }
    let pick = clear[0].score >= 0.92 ? clear[0] : null
    if (!pick) {
      const res = await chatJson({
        model: await modelFor('group'),
        purpose: 'group_signal',
        subject: `article:${id}@${a.revision}`,
        promptVersion: RELATE_PROMPT_VERSION(),
        system: SIGNAL_SYSTEM(),
        user: batchUser(query, clear, '讨论'),
        schema: SignalSchema,
        temperature: 0,
        maxTokens: 1000,
      })
      receipts.push(res.receiptId)
      pick = signalTarget(clear, verdictsByFact(res.data.decisions, clear))
    }
    if (pick) {
      store.transaction(() => {
        signal(store, a, pick.storyId, 'discussion')
        receipts.forEach((r) => store.completeReceipt(r))
        store.changed()
      })
      return { verdict: 'signal', storyId: pick.storyId }
    }
    return { verdict: 'signal-unmatched' }
  }
  if (cands.length) {
    const res = await chatJson({
      model: await modelFor('group'),
      purpose: 'group_batch',
      subject: `article:${id}@${a.revision}`,
      promptVersion: RELATE_PROMPT_VERSION(),
      system: BATCH_SYSTEM(),
      user: batchUser(query, cands),
      schema: BatchSchema,
      temperature: 0,
      maxTokens: 2000,
    })
    receipts.push(res.receiptId)
    verdicts = verdictsByFact(res.data.decisions, cands)
    for (const pick of sameOccurrence(cands, verdicts)) {
      if (pick.score >= 0.85) {
        factId = pick.factId
        storyId = pick.storyId
        break
      }
      const review = await pair(query, pick.report, `article:${id}@${a.revision}:fact:${pick.factId}`)
      receipts.push(review.receiptId)
      if (review.data.relation === 'SAME_OCCURRENCE') {
        factId = pick.factId
        storyId = pick.storyId
        break
      }
      if (review.data.relation === 'SAME_STORY' && pick.storyRoot) {
        storyId = pick.storyId
        break
      }
    }
    storyId ??= storyForDevelopment(cands, verdicts)?.storyId ?? null
  }
  verdict = factId ? 'same-fact' : storyId ? 'new-fact-in-story' : 'new-story'
  current().signal.throwIfAborted()
  const written = store.transaction(() => {
    const latest = store.article(id)
    if (latest.manual || store.one('SELECT 1 FROM meta WHERE key=?', 'standalone:' + id))
      return { verdict: 'manual' }
    if (latest.revision !== a.revision) return { verdict: 'stale' }
    if (latest.fact_id && !force) return { verdict: 'kept', factId: latest.fact_id, storyId: latest.story_id }
    if (!storyId) {
      storyId = randomUUID()
      store.run(
        'INSERT INTO stories VALUES (?,?,NULL,NULL,?,?)',
        storyId,
        (a.output.fact?.title || query.title).slice(0, 120),
        store.now(),
        store.now(),
      )
    }
    if (!factId)
      factId = Number(
        store.run(
          'INSERT INTO facts(story_id,title,created_at) VALUES (?,?,?)',
          storyId,
          (a.output.fact?.title || query.title).slice(0, 120),
          store.now(),
        ).lastInsertRowid,
      )
    store.run(
      'INSERT INTO members VALUES (?,?,0,?) ON CONFLICT(article_id) DO UPDATE SET fact_id=excluded.fact_id,role=excluded.role',
      id,
      factId,
      a.source.first_party ? 'primary' : 'report',
    )
    signal(store, a, storyId, 'editorial')
    receipts.forEach((r) => store.completeReceipt(r))
    store.audit('group', id, {
      verdict,
      factId,
      storyId,
      candidates: cands.map((c) => ({ factId: c.factId, score: c.score, ...verdicts.get(c.factId) })),
    })
    if (
      a.story_id &&
      a.story_id !== storyId &&
      !store.one('SELECT 1 FROM members m JOIN facts f ON f.id=m.fact_id WHERE f.story_id=?', a.story_id)
    )
      merge(store, a.story_id, storyId)
    store.enqueue('digest', { storyId }, 'digest:' + storyId)
    return { verdict, factId, storyId }
  })
  if (written.storyId) {
    for (const c of cands) {
      const v = verdicts.get(c.factId)
      if (c.storyId !== written.storyId && firmlyTied(v?.relation, v?.confidence))
        store.enqueue(
          'consolidate',
          { a: written.storyId, b: c.storyId },
          ['consolidate', ...[written.storyId, c.storyId].sort()].join(':'),
        )
    }
  }
  return written
}
function merge(store, from, to) {
  store.run('UPDATE facts SET story_id=? WHERE story_id=?', to, from)
  store.run('UPDATE signals SET story_id=? WHERE story_id=?', to, from)
  store.run('UPDATE stories SET merged_into=?,updated_at=? WHERE id=?', to, store.now(), from)
  store.audit('story.merge', from, { into: to })
  store.enqueue('digest', { storyId: to }, 'digest:' + to)
}
export async function consolidate({ a, b }) {
  const { store } = current()
  if (a === b) return
  const roots = [a, b]
    .map((id) =>
      store.one(
        'SELECT m.article_id FROM facts f JOIN members m ON m.fact_id=f.id JOIN stories s ON s.id=f.story_id WHERE f.story_id=? AND s.merged_into IS NULL ORDER BY f.created_at,f.id LIMIT 1',
        id,
      ),
    )
    .map((r) => r && store.article(r.article_id))
  if (roots.some((r) => !r)) return
  const first = await pair(report(roots[0]), report(roots[1]), `story:${a}:${b}`, 'group')
  if (!firmlyTied(first.data.relation, first.data.confidence, 0.75)) {
    store.completeReceipt(first.receiptId)
    return
  }
  const second = await pair(report(roots[1]), report(roots[0]), `story:${b}:${a}`)
  current().signal.throwIfAborted()
  store.transaction(() => {
    store.completeReceipt(first.receiptId)
    store.completeReceipt(second.receiptId)
    if (
      firmlyTied(second.data.relation, second.data.confidence, 0.75) &&
      !store.one('SELECT 1 FROM stories WHERE id IN (?,?) AND merged_into IS NOT NULL', a, b)
    )
      merge(store, b, a)
  })
}
export function manualGroup(store, id, factId) {
  return store.transaction(() => {
    const a = store.article(id)
    if (!a) throw Error('内容不存在')
    store.run('DELETE FROM members WHERE article_id=?', id)
    store.run('DELETE FROM signals WHERE article_id=?', id)
    if (factId === null) store.run('INSERT OR REPLACE INTO meta VALUES (?,?)', 'standalone:' + id, 'true')
    else {
      const fact = store.one(
        'SELECT f.* FROM facts f JOIN stories s ON s.id=f.story_id WHERE f.id=? AND s.merged_into IS NULL',
        factId,
      )
      if (!fact) throw Error('目标事实不存在')
      store.run('DELETE FROM meta WHERE key=?', 'standalone:' + id)
      store.run("INSERT INTO members VALUES (?,?,1,'report')", id, factId)
      if (!historical(a)) signal(store, a, fact.story_id, 'editorial')
      store.enqueue('digest', { storyId: fact.story_id }, 'digest:' + fact.story_id)
    }
    store.audit('group.manual', id, { factId })
    return { id, factId }
  })
}
export function hotStories(store) {
  const now = store.now(),
    grouped = new Map()
  for (const row of store.all(
    'SELECT * FROM signals WHERE observed_at>? AND observed_at<=?',
    now - 172800000,
    now,
  )) {
    const map = grouped.get(row.story_id) ?? new Map(),
      old = map.get(row.participant)
    map.set(row.participant, {
      at: Math.max(old?.at ?? 0, row.observed_at),
      editorial: old?.editorial || row.kind === 'editorial',
    })
    grouped.set(row.story_id, map)
  }
  return [...grouped]
    .flatMap(([id, peers]) => {
      const story = store.one('SELECT * FROM stories WHERE id=? AND merged_into IS NULL', id)
      if (!story || peers.size < 2 || ![...peers.values()].some((p) => p.editorial)) return []
      return [
        {
          ...story,
          participants: peers.size,
          heat: [...peers.values()].reduce(
            (sum, p) => sum + Math.exp((-(now - p.at) / 86400000) * Math.LN2),
            0,
          ),
        },
      ]
    })
    .sort((a, b) => b.heat - a.heat)
    .slice(0, 10)
}
export async function digestStory({ storyId }) {
  const { store } = current(),
    story = store.one('SELECT * FROM stories WHERE id=? AND merged_into IS NULL', storyId)
  if (!story) return { updated: false }
  const articles = store
    .all('SELECT m.article_id FROM members m JOIN facts f ON f.id=m.fact_id WHERE f.story_id=?', storyId)
    .map((r) => store.article(r.article_id))
    .filter((a) => a.output?.relevance === 'pass')
    .sort((a, b) => (a.published_at ?? a.discovered_at) - (b.published_at ?? b.discovered_at))
  if (!articles.length) return { updated: false }
  const res = await chatJson({
    model: await modelFor('digest'),
    purpose: 'story_digest',
    subject: `story:${storyId}`,
    promptVersion: promptVersion('story-digest'),
    system: promptText('story-digest'),
    user:
      `事件当前标题：${story.title}\n请依据当前报道重写综述；报道按时间排列：\n` +
      articles
        .slice(-40)
        .map(
          (a) =>
            `${new Date(a.published_at ?? a.discovered_at).toISOString()}｜${a.source.name}${a.source.first_party ? '（一手）' : ''}｜${report(a).title}｜${report(a).summary?.slice(0, 220)}`,
        )
        .join('\n'),
    schema: z.object({
      title: z.string().max(120).catch(''),
      digest: z.string().min(10).max(2000),
      latest: z.string().max(300).catch(''),
    }),
    temperature: 0.3,
    maxTokens: 1200,
  })
  current().signal.throwIfAborted()
  store.transaction(() => {
    store.run(
      'UPDATE stories SET title=?,summary=?,updated_at=? WHERE id=?',
      res.data.title || story.title,
      res.data.digest,
      store.now(),
      storyId,
    )
    store.completeReceipt(res.receiptId)
    store.audit('story.digest', storyId, { receiptId: res.receiptId, articles: articles.map((a) => a.id) })
  })
  return { updated: true }
}
