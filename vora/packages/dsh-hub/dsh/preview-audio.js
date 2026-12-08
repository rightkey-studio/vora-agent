export class PreviewAudio {
  constructor(onChange, { fetchAudio = (...args) => fetch(...args), createAudio = () => new Audio(), urls = URL } = {}) {
    Object.assign(this, { onChange, fetchAudio, createAudio, urls })
    this.cache = new Map()
    this.current = null
  }
  stop() {
    const job = this.current
    this.current = null
    if (job) {
      job.abort.abort()
      if (job.audio) {
        job.audio.onended = job.audio.onerror = null
        job.audio.pause(); job.audio.removeAttribute('src'); job.audio.load()
      }
      if (job.url) this.urls.revokeObjectURL(job.url)
    }
    this.onChange({ phase: 'idle', error: '' })
  }
  async play(path, payload) {
    this.stop()
    const job = { abort: new AbortController() }
    this.current = job
    this.onChange({ phase: 'loading', error: '' })
    const fail = error => {
      if (this.current !== job) return
      this.stop(); this.onChange({ phase: 'error', error: error.message || 'Audio preview failed' })
    }
    try {
      if (!/^\/(?!\/)[\w/-]+$/.test(path)) throw new Error('Invalid preview path')
      const key = path + ':' + payload
      let blob = this.cache.get(key)
      if (!blob) {
        const response = await this.fetchAudio(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload, signal: job.abort.signal })
        if (!response.ok) {
          const body = await response.json().catch(() => ({}))
          throw new Error(body.error || 'Audio preview failed (' + response.status + ')')
        }
        blob = await response.blob()
        if (blob.type !== 'audio/wav' || blob.size < 44 || blob.size > 2 * 1024 * 1024) throw new Error('Invalid preview audio')
        if (this.current !== job) return
        this.cache.set(key, blob)
        if (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value)
      }
      if (this.current !== job) return
      job.audio = this.createAudio()
      job.url = this.urls.createObjectURL(blob)
      job.audio.src = job.url
      job.audio.onended = () => { if (this.current === job) this.stop() }
      job.audio.onerror = () => fail(new Error('Audio playback failed'))
      await job.audio.play()
      if (this.current === job) this.onChange({ phase: 'playing', error: '' })
    } catch (error) { fail(error) }
  }
}
