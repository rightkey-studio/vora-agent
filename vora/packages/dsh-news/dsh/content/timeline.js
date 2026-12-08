// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { sha256 } from '../lib/ids.js'
import { collapseWhitespace } from '../lib/text.js'
const STALE_ON_DISCOVERY_MS = 48 * 3600 * 1e3
const FUTURE_TOLERANCE_MS = 3600 * 1e3
function decideTimeline(claimed, discoveredAt, explicitBackfill) {
  let publishedAt = claimed && Number.isFinite(claimed.getTime()) ? claimed : null
  if (publishedAt && publishedAt.getTime() > discoveredAt.getTime() + FUTURE_TOLERANCE_MS) publishedAt = null
  let backfillReason = null
  if (explicitBackfill) backfillReason = explicitBackfill
  else if (publishedAt && discoveredAt.getTime() - publishedAt.getTime() > STALE_ON_DISCOVERY_MS)
    backfillReason = 'stale-on-discovery'
  const backfill = backfillReason !== null
  const timelineAt = backfill && publishedAt ? publishedAt : discoveredAt
  return { publishedAt, timelineAt, backfill, backfillReason }
}
function isHistorical(a) {
  return (
    a.backfill &&
    (!a.published_at || a.discovered_at.getTime() - a.published_at.getTime() > STALE_ON_DISCOVERY_MS)
  )
}
function contentHash(c) {
  return sha256(
    [
      collapseWhitespace(c.title),
      collapseWhitespace(c.bodyText ?? ''),
      collapseWhitespace(c.excerpt ?? ''),
    ].join(''),
  )
}
const LOST = '�'
function sameBarringLoss(a, b) {
  const chars = (s) => Array.from(collapseWhitespace(s ?? '').replace(/\uFFFD+/g, LOST))
  const x = chars(a)
  const y = chars(b)
  return x.length === y.length && x.every((c, i) => c === y[i] || c === LOST || y[i] === LOST)
}
export { FUTURE_TOLERANCE_MS, STALE_ON_DISCOVERY_MS, contentHash, decideTimeline, isHistorical }
