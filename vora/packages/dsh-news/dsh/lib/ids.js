// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { createHash, randomBytes, randomUUID } from 'node:crypto'
function newArticleId() {
  return randomUUID()
}
function newUuid() {
  return randomUUID()
}
function newShortId(bytes = 9) {
  return randomBytes(bytes).toString('base64url')
}
function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}
function shortHash(value, length = 16) {
  return sha256(value).slice(0, length)
}
function stableJson(value) {
  return JSON.stringify(value, (_key, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    }
    return v
  })
}
export { newArticleId, newShortId, newUuid, sha256, shortHash, stableJson }
