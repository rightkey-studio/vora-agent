/** File names identify LoRAs. Aliases and other user edits only affect presentation. */
export const bare = file => file.split(/[\\/]/).at(-1).replace(/\.[^.]+$/, '')
export const folderOf = file => file.slice(0, Math.max(0, file.search(/[\\/][^\\/]*$/)))
/** What a row can say under its name without repeating it. */
export const about = row => row.note || row.words || (row.alias ? bare(row.name) : row.family ?? folderOf(row.name))
export const titleOf = row => row.alias || bare(row.name)

/** How a list can be put in order. `show` is what a row says about it, `split` where the ones without a value begin. */
export const SORTS = {
  used: { label: '最近使用', by: row => row.used_at ?? 0, show: row => row.used_at ? ago(row.used_at) : '', split: ['最近用过', '还没用过'] },
  often: { label: '最常使用', by: row => row.uses ?? 0, show: row => row.uses ? row.uses + ' 次' : '', split: ['用过的', '还没用过'] },
  added: { label: '最近添加', by: row => row.added_at ?? 0, show: row => ago(row.added_at) },
  name: { label: '按名称', by: null, show: () => '' },
}
const compare = new Intl.Collator('zh-CN', { numeric: true }).compare
/** @returns {object[]} The latest or most used first; what ties, and everything never used, by when it was added. */
export function sorted(rows, key) {
  const { by } = SORTS[key]
  return rows.toSorted(by ? (a, b) => by(b) - by(a) || (b.added_at ?? 0) - (a.added_at ?? 0) || compare(titleOf(a), titleOf(b)) : (a, b) => compare(titleOf(a), titleOf(b)))
}
export function ago(at) {
  if (at == null) return ''
  const minutes = Math.max(0, (Date.now() / 1000 - at) / 60), days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at * 1000).setHours(0, 0, 0, 0)) / 86_400_000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return Math.floor(minutes) + ' 分钟前'
  if (days < 1) return Math.floor(minutes / 60) + ' 小时前'
  if (days < 2) return '昨天'
  if (days < 30) return days + ' 天前'
  const day = new Date(at * 1000)
  return (day.getFullYear() === new Date().getFullYear() ? '' : day.getFullYear() + ' 年 ') + (day.getMonth() + 1) + ' 月 ' + day.getDate() + ' 日'
}
/** Every word has to be found in one of the names, the tags, the trigger words or the note. */
export function matches(row, query) {
  const text = [row.alias, row.name, row.words, row.note, row.family, ...row.tags].filter(Boolean).join(' ').toLowerCase()
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(word => text.includes(word))
}
/** Tags with how many of these rows carry them, the most used first. */
export function tagsOf(rows) {
  const counts = new Map()
  for (const { tags } of rows) for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  return [...counts].sort(([a, m], [b, n]) => n - m || compare(a, b))
}
export const sized = bytes => bytes == null ? '' : bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + ' GB' : Math.round(bytes / 1e6) + ' MB'
