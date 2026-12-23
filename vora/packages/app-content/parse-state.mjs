// 内容解析's page state: the records the Host's parse service keeps, refreshed while any of them is still working, and
// the person's pending choices on them (a deletion waits out its undo window here before it reaches the service).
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
    if (item.role === 'live-motion' || (item.role === 'cover' && record.content?.kind === 'video')) return
    views.push({ index, type: item.type, live: item.role === 'live-still' && item.pair ? motion.get(item.pair) : undefined })
  })
  const cover = media.findIndex(item => item.role === 'cover')
  const firstImage = media.findIndex(item => item.type === 'image')
  return { views, cover: cover >= 0 ? cover : firstImage, poster: cover >= 0 ? cover : undefined }
}

export function countsOf(record) {
  const media = record.media || []
  return {
    images: media.filter(item => item.type === 'image' && item.role !== 'cover').length,
    videos: media.filter(item => item.type === 'video' && item.role !== 'live-motion').length,
    live: media.filter(item => item.role === 'live-still').length,
  }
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
    this.focus = null
    this.timer = null
    this.reading = null
  }

  get visible() { return this.records.filter(record => !this.hidden.has(record.id)) }
  get working() { return this.records.some(record => WORKING.has(record.state)) }
  record(id) { return this.records.find(record => record.id === id) }

  // Records a material card points at: the same work on the same platform, or the very link it was pasted from.
  forWork(platform, contentId, url) {
    return this.visible.find(record => record.platform === platform && ((contentId && record.content?.id === contentId) || (url && record.input === url)))
  }

  setActive(active) {
    this.active = active
    if (active) void this.refresh()
    else clearTimeout(this.timer)
  }

  async refresh() {
    if (this.reading) return this.reading
    clearTimeout(this.timer)
    this.reading = (async () => {
      try {
        const value = await this.call('parse/records', {})
        if (!Array.isArray(value?.records)) throw new Error('内容解析返回的记录无法读取')
        this.records = value.records
        this.moved = value.moved || {}
        this.loaded = true
        this.error = ''
        if (this.focus && this.moved[this.focus]) this.focus = this.moved[this.focus]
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

  async submit(text) {
    const value = await this.call('parse/submit', { text })
    await this.refresh()
    return value
  }

  async act(command, id) {
    await this.call('parse/' + command, { id })
    await this.refresh()
  }

  // Deleting hides the records at once and gives the person a few seconds to take it back.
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

  // TikTok sign-in runs in a browser window the service opens; its result re-reads the records that needed it.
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

  // A download is remembered on its record, so the list reads the records again to show where the files went.
  async download(files) {
    const value = await this.call('parse/export', { files })
    await this.refresh()
    return value
  }
  async reveal(path) { return this.call('parse/reveal', { path }) }

  dispose() {
    clearTimeout(this.timer)
    this.active = false
    this.commitUndo()
  }
}
