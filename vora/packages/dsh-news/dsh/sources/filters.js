// Adapted from AIHOT (MIT); see THIRD_PARTY_NOTICES.md.
function noiseFiltered(c, source) {
  const f = source.config.ingestNoiseFilter
  const cats = c.categories ?? []
  if (source.config.denyCategories?.some((d) => cats.includes(d))) return true
  if (source.config.allowCategories?.length && !source.config.allowCategories.some((a) => cats.includes(a)))
    return true
  if (!f) return false
  const has = (text, words) => (words ?? []).some((k) => text.includes(k.toLowerCase()))
  const title = c.title.toLowerCase()
  const hay = `${title}
${(c.excerpt ?? '').toLowerCase()}`
  if (has(hay, f.keepIfMatches)) return false
  return has(title, f.dropMarkersTitleOnly) || has(hay, f.dropMarkers)
}
function rewriteUrl(c, source) {
  const rw = source.config.itemUrlPrefixRewrite
  if (rw?.from && rw?.to && c.url.startsWith(rw.from))
    return { ...c, url: rw.to + c.url.slice(rw.from.length) }
  return c
}
export { noiseFiltered, rewriteUrl }
