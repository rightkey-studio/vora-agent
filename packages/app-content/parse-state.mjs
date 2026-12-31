// The page's downloads: the records the Host's service keeps, read again while any of them is under way, and a removal
// that waits out its undo here before it reaches the service.
export const PARSE_MEDIA_PATH = '/dsh-content/parse-media'
export const PARSE_PLATFORM_NAMES = { douyin: '抖音', xiaohongshu: '小红书', bilibili: '哔哩哔哩', tiktok: 'TikTok' }
const WORKING = new Set(['parsing', 'saving'])
const UNDO_MS = 5000

export const mediaUrl = (record, media, variant = record.media[media]?.default ?? 0) => `${PARSE_MEDIA_PATH}/${record.id}/${media}/${variant}`

// What a record shows: its playable or viewable items (a live photo is its still with the motion beside it), the
// cover a row and a card draw, and the files a download takes by default.
export function mediaOf(record) {
  const media = record.media || []
  const motion = new Map(media.map((item, index) => [item, index]).filter(([item]) => item.role === 'live-motion' && item.pair).map(([item, index]) => [item.pair, index]))
  const views = []
  media.forEach((item, index) => {
    if (item.role === 'live-motion' || item.role === 'cover') return
    views.push({ index, type: item.type, live: item.role === 'live-still' && item.pair ? motion.get(item.pair) : undefined })
  })
  const cover = media.findIndex(item => item.role === 'cover')
  const firstImage = media.findIndex(item => item.type === 'image')
  return { views, cover: cover >= 0 ? cover : firstImage, poster: cover >= 0 ? cover : undefined }
}

export const isWorking = record => WORKING.has(record?.state)
/** Whether a record's files are there to be shown. */
export const isKept = record => Boolean(record) && ['done', 'partial'].includes(record.state) && !record.gone

const MB = 1024 * 1024
/** @returns {{ part: number, text: string }} How far a download is, as a share of its line and in words. */
export function progressOf(record) {
  const { got = 0, total = 0, unit } = record.progress ?? {}
  if (!total) return { part: 0, text: '准备中' }
  const text = unit === 'items' ? `${got} / ${total} 张` : total < MB ? `${Math.round(got / 1024)} / ${Math.max(1, Math.round(total / 1024))} KB` : `${Math.floor(got / MB)} / ${Math.round(total / MB)} MB`
  return { part: Math.min(1, got / total), text }
}

export class ParseStore {
  constructor(call, notify) {
    this.call = call
    this.notify = notify
    this.records = []
    this.loaded = false
    this.error = ''
    this.active = false
    this.hidden = new Set()
    this.undo = null
    this.timer = null
    this.reading = null
    // What was under way together, so one ring can say how far all of it is, and what of it arrived last.
    this.batch = new Set()
    this.news = null
    // What ended without all its files and has not been looked at.
    this.missed = new Set()
    this.repeated = false
  }

  get visible() { return this.records.filter(record => !this.hidden.has(record.id)) }
  get working() { return this.records.some(isWorking) }
  record(id) { return this.records.find(record => record.id === id) }

  // The record of a work on the wall: the same work on the same platform, or the very link it was downloaded from.
  forWork(platform, contentId, url) {
    return this.visible.find(record => record.platform === platform && ((contentId && record.content?.id === contentId) || (url && record.input === url)))
  }

  setActive(active) {
    this.active = active
    if (active) void this.refresh()
    else clearTimeout(this.timer)
  }

  /** @param {boolean} [fresh] Whether an answer already on its way may be too old to do. */
  async refresh(fresh = false) {
    if (this.reading) { if (!fresh) return this.reading; await this.reading }
    if (this.reading) return this.reading
    clearTimeout(this.timer)
    this.reading = (async () => {
      try {
        const value = await this.call('parse/records', {})
        if (!Array.isArray(value?.records)) throw new Error('下载记录无法读取')
        this.take(value.records, value.moved ?? {})
        this.loaded = true
        this.error = ''
      } catch (error) {
        this.error = error.message
      } finally {
        this.reading = null
        this.notify()
        if (this.active && (this.working || this.error)) this.timer = setTimeout(() => void this.refresh(), this.error ? 4000 : 1000)
      }
    })()
    return this.reading
  }

  take(records, moved) {
    const before = new Map(this.records.map(record => [record.id, record]))
    this.records = records
    const arrived = []
    for (const record of records) {
      if (isWorking(record)) { this.batch.add(record.id); this.missed.delete(record.id) }
      else if (this.batch.has(record.id) && isWorking(before.get(record.id))) {
        if (record.state === 'done' && !record.problem) arrived.push(record.id)
        else if (record.state !== 'stopped') this.missed.add(record.id)
      }
    }
    for (const id of this.missed) if (!this.record(id)) this.missed.delete(id)
    // A link that turned out to lead to a work already here ends as that work's record.
    for (const id of this.batch) if (!this.record(id)) { this.batch.delete(id); if (moved[id] && !isWorking(this.record(moved[id]))) this.repeated = true }
    if (arrived.length) this.news = { id: arrived[0], more: [...this.batch].filter(id => this.record(id).state === 'done').length - 1 }
    if (!this.working) this.batch.clear()
  }

  async submit(text, only) {
    const value = await this.call('parse/submit', { text, ...(only !== undefined && { only }) })
    if (value.created.length) this.news = null
    await this.refresh(true)
    return value
  }

  async act(command, id, ask) {
    await this.call('parse/' + command, { id, ...ask })
    if (command === 'again') this.news = null
    await this.refresh(true)
  }

  // Removing hides the records at once and gives the person a few seconds to take it back.
  remove(ids) {
    this.commitUndo()
    for (const id of ids) this.hidden.add(id)
    const undo = { ids, timer: setTimeout(() => this.commitUndo(), UNDO_MS) }
    this.undo = undo
    this.notify()
  }

  restore() {
    const undo = this.undo
    if (!undo) return
    clearTimeout(undo.timer)
    this.undo = null
    for (const id of undo.ids) this.hidden.delete(id)
    this.notify()
  }

  commitUndo() {
    const undo = this.undo
    if (!undo) return
    clearTimeout(undo.timer)
    this.undo = null
    this.notify()
    this.call('parse/delete', { ids: undo.ids }).then(() => this.refresh(), error => {
      for (const id of undo.ids) this.hidden.delete(id)
      this.error = error.message
      this.notify()
    }).finally(() => { for (const id of undo.ids) if (!this.record(id)) this.hidden.delete(id) })
  }

  // TikTok sign-in runs in a browser window the service opens; the downloads that waited for it then go on.
  async loginTikTok() {
    if (this.tiktok?.running) return
    this.tiktok = await this.call('parse/tiktok-login', {})
    this.notify()
    while (this.tiktok.running) {
      await new Promise(resolve => setTimeout(resolve, 2000))
      this.tiktok = await this.call('parse/tiktok-status', {})
      this.notify()
    }
    if (this.tiktok.problem) throw new Error(this.tiktok.problem.message)
    await this.refresh()
  }

  async reveal(id) { return this.call('parse/reveal', { id }) }

  dispose() {
    clearTimeout(this.timer)
    this.active = false
    this.commitUndo()
  }
}
