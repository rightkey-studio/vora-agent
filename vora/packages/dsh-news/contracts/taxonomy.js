// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { CATEGORIES } from "../industry/taxonomy.js";
const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);
const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));
const PUBLIC_API_CATEGORY_KEYS = CATEGORY_KEYS;
function toPublicApiCategory(category) {
  return isCategoryKey(category) ? category : null;
}
function isCategoryKey(value) {
  return typeof value === "string" && CATEGORY_KEYS.includes(value);
}
const CHANNEL_KEYS = ["all", "news", "x", "firstParty"];
const CHANNEL_LABELS = {
  all: "全部",
  news: "资讯",
  x: "X",
  firstParty: "一手"
};
function isChannelKey(value) {
  return typeof value === "string" && CHANNEL_KEYS.includes(value);
}
export {
  CATEGORY_KEYS,
  CATEGORY_LABELS,
  CHANNEL_KEYS,
  CHANNEL_LABELS,
  PUBLIC_API_CATEGORY_KEYS,
  isCategoryKey,
  isChannelKey,
  toPublicApiCategory
};
