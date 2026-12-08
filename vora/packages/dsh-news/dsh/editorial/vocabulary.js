// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { CATEGORIES, CATEGORY_TAGS, ENTITY_TAGS, TAG_SYNONYMS, TOPIC_TAGS } from '../../industry/taxonomy.js'
import {
  CATEGORY_BY_ITEM_TYPE,
  CATEGORY_TAGS as CATEGORY_TAGS2,
  ENTITIES,
  ENTITY_TAGS as ENTITY_TAGS2,
  ITEM_TYPES,
  TOPIC_TAGS as TOPIC_TAGS2,
} from '../../industry/taxonomy.js'
const ALLOWED_TAGS = /* @__PURE__ */ new Set([...CATEGORY_TAGS, ...TOPIC_TAGS, ...ENTITY_TAGS])
function normalizeTags(v, opts = {}) {
  const max = opts.max ?? 6
  const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,，]/g) : []
  const tags = []
  for (const x of raw) {
    const t = String(x ?? '')
      .trim()
      .replace(/^#/, '')
    const tag = TAG_SYNONYMS[t] ?? TAG_SYNONYMS[t.toLowerCase()] ?? t
    if (tag && ALLOWED_TAGS.has(tag) && !tags.includes(tag)) tags.push(tag)
  }
  const isCategory = (t) => CATEGORY_TAGS.includes(t)
  const categoryIndex = tags.findIndex(isCategory)
  const category =
    categoryIndex >= 0
      ? tags[categoryIndex]
      : (opts.fallbackCategory ?? CATEGORY_TAGS[CATEGORY_TAGS.length - 1])
  return [category, ...tags.filter((t) => t !== category)].slice(0, max)
}
const CATEGORY_GUIDE = CATEGORIES.map((c) => `- ${c.key}（${c.label}）：${c.guide}`).join('\n')
export {
  CATEGORY_BY_ITEM_TYPE,
  CATEGORY_GUIDE,
  CATEGORY_TAGS2 as CATEGORY_TAGS,
  ENTITIES,
  ENTITY_TAGS2 as ENTITY_TAGS,
  ITEM_TYPES,
  TOPIC_TAGS2 as TOPIC_TAGS,
  normalizeTags,
}
