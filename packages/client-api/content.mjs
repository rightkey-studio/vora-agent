/** Content requests accept only plugin commands and opaque, same-Host media references. */
const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))
const shape = (required = {}, optional = {}) => {
  const fields = { ...required, ...optional }
  return value => record(value) && Object.keys(required).every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => Object.hasOwn(fields, key) && fields[key](value[key]))
}
const string = limit => value => typeof value === 'string' && value.length <= limit && value.trim().length > 0 && !value.includes('\0')
const id = string(512)
const platform = value => ['douyin', 'xiaohongshu'].includes(value)
const page = (fields = {}) => shape({ platform, ...fields }, { cursor: id })
const source = shape({ platform })
const scope = value => ['favorites', 'likes', 'folder'].includes(value)
const works = paging => {
  const check = shape({ platform, scope }, paging ? { folderId: id, cursor: id } : { folderId: id })
  return value => check(value) && (value.scope === 'folder') === Object.hasOwn(value, 'folderId')
}
const recordId = value => typeof value === 'string' && /^[a-f0-9]{32}$/u.test(value)
const number = value => Number.isInteger(value) && value >= 0 && value <= 999
const list = (check, limit) => value => Array.isArray(value) && value.length > 0 && value.length <= limit && value.every(check)
const none = shape()
const stream = shape({ streamId: recordId })
export const contentOperations = {
  'content/social/status': none,
  'content/social/connect': source,
  'content/social/cancel-auth': source,
  'content/social/verify': source,
  'content/social/disconnect': source,
  'content/social/folders': page(),
  'content/social/works': works(true),
  'content/social/refresh': works(false),
  'content/social/detail': shape({ platform, id }),
  'content/parse/records': none,
  'content/parse/submit': shape({ text: string(60000) }, { only: number }),
  'content/parse/stop': shape({ id: recordId }),
  'content/parse/again': shape({ id: recordId }, { all: value => value === true, only: number, variant: number }),
  'content/parse/delete': shape({ ids: list(recordId, 500) }),
  'content/parse/reveal': shape({ id: recordId }),
  'content/parse/tiktok-status': none,
  'content/parse/tiktok-login': none,
  'content/parse/tiktok-logout': none,
  'content/media/open': shape({
    path: value => typeof value === 'string' && /^\/dsh-content\/(?:media\/[0-9a-f]{64}|parse-media\/[a-f0-9]{32}\/\d{1,4}\/\d{1,4})$/u.test(value),
  }, { range: value => typeof value === 'string' && /^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/u.test(value) }),
  'content/media/read': stream,
  'content/media/close': stream,
}

const douyin = { platform: 'douyin' }
const item = { id: 'a'.repeat(32) }
const handle = { streamId: item.id }
export const contentExamples = {
  'content/social/status': {}, 'content/social/connect': douyin,
  'content/social/cancel-auth': douyin, 'content/social/verify': douyin, 'content/social/disconnect': douyin,
  'content/social/folders': douyin, 'content/social/works': { ...douyin, scope: 'folder', folderId: 'f' },
  'content/social/refresh': { ...douyin, scope: 'likes' }, 'content/social/detail': { ...douyin, id: 'work' },
  'content/parse/records': {}, 'content/parse/submit': { text: 'https://v.douyin.com/example/' },
  'content/parse/stop': item, 'content/parse/again': { ...item, only: 0 },
  'content/parse/delete': { ids: [item.id] }, 'content/parse/reveal': item,
  'content/parse/tiktok-status': {}, 'content/parse/tiktok-login': {}, 'content/parse/tiktok-logout': {},
  'content/media/open': { path: '/dsh-content/parse-media/' + item.id + '/0/0', range: 'bytes=0-1023' },
  'content/media/read': handle, 'content/media/close': handle,
}
