// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
const COLLECTED = [
  '_aihot',
  'allowUrlPrefixes',
  'denyUrlPrefixes',
  'ingestNoiseFilter',
  'itemUrlPrefixRewrite',
  'sortByPublishedAt',
  'detail',
  'fetchPublicContent',
]
const KEYS = {
  rss: [...COLLECTED, 'feedUrl', 'summaryIsBody', 'preserveUrlFragment', 'allowCategories', 'denyCategories'],
  web_list: [
    ...COLLECTED,
    'url',
    'baseUrl',
    'parseMode',
    'adapter',
    'cacheToleranceSeconds',
    'linksStartLine',
    'preserveUrlFragment',
    'itemSelector',
    'linkSelector',
    'titleSelector',
    'publishedAtSelector',
    'publishedAtRegex',
    'publishedAtUtcOffset',
  ],
  json_list: [
    ...COLLECTED,
    'url',
    'mode',
    'method',
    'headers',
    'bodyJson',
    'jsonKey',
    'windowVar',
    'itemsPath',
    'itemsObjectValues',
    'titlePaths',
    'summaryPaths',
    'summaryIsBody',
    'authorPaths',
    'publishedAtPath',
    'publishedAtUnit',
    'externalIdPath',
    'urlTemplate',
    'urlTemplateFallback',
    'rawDropKeys',
    'requireBoolean',
    'minNumeric',
  ],
  // X accounts are mostly read in shards, which apply only these.
  x_search: ['_aihot', 'ingestNoiseFilter', 'itemUrlPrefixRewrite', 'query', 'searchType'],
  mp_account: ['wxid', 'ghid', 'nickname'],
  external: [],
}
const NESTED = {
  _aihot: ['initialBackfillLimit', 'initialBackfillMonths'],
  ingestNoiseFilter: ['dropMarkers', 'dropMarkersTitleOnly', 'keepIfMatches'],
  itemUrlPrefixRewrite: ['from', 'to'],
  requireBoolean: ['path', 'equals'],
  minNumeric: ['path', 'min'],
  detail: [
    'maxFetches',
    'publishedAtSelector',
    'publishedAtRegex',
    'publishedAtUtcOffset',
    'publishedAtAuthoritative',
    'upgradeDatePrecision',
    'titleSelector',
    'titleRegex',
    'titleAuthoritative',
    'summarySelector',
  ],
}
const VALUES = {
  adapter: ['mimo_home'],
  parseMode: ['html', 'markdown', 'docusaurus_changelog'],
}
function unsupportedConfig(kind, config) {
  const allowed = new Set(KEYS[kind] ?? [])
  const out = []
  for (const [key, value] of Object.entries(config ?? {})) {
    if (!allowed.has(key)) out.push(key)
    else if (VALUES[key] && !VALUES[key].includes(String(value))) out.push(`${key}=${String(value)}`)
    else if (NESTED[key] && value && typeof value === 'object') {
      for (const sub of Object.keys(value)) if (!NESTED[key].includes(sub)) out.push(`${key}.${sub}`)
    }
  }
  return out
}
class UnsupportedConfig extends Error {
  statusCode = 400
}
function assertSupportedConfig(kind, config) {
  const bad = unsupportedConfig(kind, config)
  if (bad.length) throw new UnsupportedConfig(`不支持的配置项：${bad.join('、')}`)
}
export { UnsupportedConfig, assertSupportedConfig, unsupportedConfig }
