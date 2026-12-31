import { PLATFORM_CATALOG, isPlatformOpen } from './social-catalog.mjs'

const queryKey = (scope, folderId = '') => scope + ':' + (scope === 'folder' ? folderId : '')
const newQuery = (scope = 'favorites', folderId = '') => ({ scope, folderId, items: [], cursor: null, loaded: false, loading: false, error: '', moreError: '', scrollTop: 0 })
const newSource = platform => ({ platform, status: { platform, state: 'disconnected' }, accountId: null, epoch: 0, queries: new Map(), selection: queryKey('favorites'), favourite: queryKey('favorites'), folders: [], folderCursor: null, foldersLoaded: false, folderError: '', folderLoading: false, notice: '', arrived: false, busy: '', selected: null })

export class SocialBrowserState {
  constructor(call, changed) {
    this.call = call; this.changed = changed; this.platform = 'douyin'; this.sources = new Map(Object.keys(PLATFORM_CATALOG).map(platform => [platform, newSource(platform)])); this.controllers = new Map(); this.disposed = false
  }
  get source() { return this.sources.get(this.platform) }
  query(source = this.source) {
    if (!source.queries.has(source.selection)) {
      const separator = source.selection.indexOf(':')
      source.queries.set(source.selection, newQuery(source.selection.slice(0, separator), source.selection.slice(separator + 1)))
    }
    return source.queries.get(source.selection)
  }
  notify() { if (!this.disposed) this.changed() }
  cancelReads() {
    for (const job of this.controllers.values()) job.abort(); this.controllers.clear()
    for (const source of this.sources.values()) {
      for (const query of source.queries.values()) if (query.requestSignal?.aborted) query.loading = false
      if (source.folderSignal?.aborted) source.folderLoading = false
    }
  }
  reset(source) {
    for (const [key, controller] of this.controllers) if (key.startsWith(source.platform + ':')) { controller.abort(); this.controllers.delete(key) }
    source.epoch++; source.queries.clear(); source.selection = source.favourite = queryKey('favorites'); source.folders = []; source.folderCursor = null; source.foldersLoaded = false; source.folderError = ''; source.selected = null
    source.folderLoading = false; source.folderRetryCursor = undefined
  }
  consume(status) {
    if (!status || !this.sources.has(status.platform)) return
    const source = this.sources.get(status.platform), id = status.account?.id || null
    if (id && source.accountId && source.accountId !== id) this.reset(source)
    if (id) source.accountId = id
    // Signed in just now: whatever is on show was read before, if anything is.
    if (source.status.state === 'authorizing' && status.state === 'connected') source.arrived = true
    source.status = status
  }
  async request(method, source, payload = {}, signal) {
    const epoch = source.epoch
    try { return await this.call('social/' + method, { platform: source.platform, ...payload }, signal) }
    catch (error) { if (!signal?.aborted && !this.disposed && source.epoch === epoch) { this.consume(error.details?.status); this.notify() }; throw error }
  }
  async job(channel, source, operation) {
    const key = source.platform + ':' + channel
    if (this.controllers.has(key)) return
    const controller = new AbortController(); this.controllers.set(key, controller)
    const epoch = source.epoch
    const current = () => !this.disposed && !controller.signal.aborted && this.sources.get(source.platform) === source && source.epoch === epoch
    try { await operation(controller.signal, current) }
    finally { if (this.controllers.get(key) === controller) this.controllers.delete(key); this.notify() }
  }
  /** Learns who is signed in, from what this computer keeps. Only with `read` does it go on to the platform. */
  async initialize({ read = true } = {}) {
    const source = this.source
    if (!isPlatformOpen(source.platform)) return
    await this.job(read ? 'status' : 'glance', source, async (signal, current) => {
      try {
        const statuses = await this.call('social/status', {}, signal)
        if (!current()) return
        for (const status of statuses) this.consume(status)
        this.notify()
        if (read && (source.arrived || (source.status.hasSavedSession && !['paused', 'login-required', 'unavailable', 'authorizing'].includes(source.status.state) && !this.query(source).loaded))) await this.refresh(source)
      } catch (error) { if (!signal.aborted) { source.notice = error.message; this.notify() } }
    })
  }
  switchPlatform(platform) {
    if (platform === this.platform) return
    const old = this.source
    if (old.status.state === 'authorizing') void this.control('cancel-auth', old)
    old.selected = null; this.cancelReads(); this.platform = platform; this.notify()
  }
  async select(scope, folderId = '') {
    const source = this.source
    if (source.status.state !== 'connected') return
    if (scope === 'favorites') {
      const previous = source.queries.get(source.favourite)
      if (previous) { scope = previous.scope; folderId = previous.folderId }
    }
    const key = queryKey(scope, folderId)
    if (key === source.selection) return
    this.controllers.get(source.platform + ':works')?.abort(); this.controllers.delete(source.platform + ':works')
    this.query(source).loading = false
    source.selection = key; if (scope !== 'likes') source.favourite = key
    source.selected = null; source.notice = ''; this.notify()
    if (!this.query(source).loaded) await this.loadWorks(false)
  }
  async refresh(source = this.source) {
    if (this.query(source).loading) return
    if (source.folderLoading) { this.controllers.get(source.platform + ':folders')?.abort(); this.controllers.delete(source.platform + ':folders'); source.folderLoading = false }
    let foldersFollow = false
    await this.job('works', source, async (signal, current) => {
      const query = this.query(source); query.requestSignal = signal; query.action = 'refresh'; query.loading = true; query.error = ''; source.notice = ''; this.notify()
      try {
        const result = await this.request('refresh', source, { scope: query.scope, ...(query.scope === 'folder' ? { folderId: query.folderId } : {}) }, signal)
        if (!current()) return
        this.consume(result.status)
        if (source.accountId !== result.status.account?.id) return
        const key = queryKey(result.scope, result.folderId)
        if (key !== source.selection) { source.selection = key; source.favourite = key; source.notice = '该收藏夹已不可用，已显示全部收藏' }
        const target = this.query(source)
        // Works come first; folders arrive in their own request right after (null here).
        if (result.folders === null) { foldersFollow = true; source.folderCursor = null; source.folderRetryCursor = undefined }
        else if (result.folders.error) { source.folderError = result.folders.error.message; source.folderRetryCursor = null }
        else { source.folders = result.folders.items; source.folderCursor = result.folders.cursor; source.foldersLoaded = true; source.folderError = ''; source.folderRetryCursor = undefined }
        if (result.works.error) target.error = result.works.error.message
        else { target.items = this.unique(result.works.items); target.cursor = result.works.cursor; target.loaded = true; target.scrollTop = 0; target.moreError = ''; target.error = '' }
      } catch (error) { if (current()) query.error = error.message }
      finally { if (query.requestSignal === signal) { query.loading = false; source.arrived = false } }
    })
    if (foldersFollow && this.source === source) await this.loadFolders()
  }
  unique(items) { return [...new Map(items.map(work => [work.id, work])).values()] }
  async loadWorks(append = true) {
    const source = this.source, query = this.query(source)
    if (query.loading || source.status.state !== 'connected' || (append && (!query.cursor || query.moreError))) return
    await this.job('works', source, async (signal, current) => {
      const requestedCursor = append ? query.cursor : null, key = source.selection
      query.requestSignal = signal; query.action = append ? 'append' : 'load'; query.loading = true; if (!append) query.error = ''; this.notify()
      try {
        const result = await this.request('works', source, { scope: query.scope, ...(query.scope === 'folder' ? { folderId: query.folderId } : {}), ...(requestedCursor ? { cursor: requestedCursor } : {}) }, signal)
        if (!current() || source.selection !== key) return
        const items = this.unique(append ? query.items.concat(result.items) : result.items)
        if (append && result.cursor && (result.cursor === requestedCursor || items.length === query.items.length)) {
          query.moreError = '读取未取得新内容，请主动重试'; return
        }
        query.items = items; query.cursor = result.cursor; query.loaded = true; query.moreError = ''; query.error = ''
      } catch (error) { if (current()) query[append ? 'moreError' : 'error'] = error.message }
      finally { if (query.requestSignal === signal) query.loading = false }
    })
  }
  async retryWorks() { this.query().moreError = ''; await this.loadWorks(true) }
  async loadFolders() {
    const source = this.source
    if (source.platform !== 'douyin' || source.folderLoading || source.status.state !== 'connected') return
    await this.job('folders', source, async (signal, current) => {
      const cursor = source.folderRetryCursor !== undefined ? source.folderRetryCursor : source.folderCursor
      source.folderSignal = signal; source.folderLoading = true; source.folderError = ''; this.notify()
      try {
        const result = await this.request('folders', source, { ...(cursor ? { cursor } : {}) }, signal)
        if (!current()) return
        const rows = [...new Map((cursor ? source.folders.concat(result.items) : result.items).map(folder => [folder.id, folder])).values()]
        if (cursor && result.cursor && (result.cursor === cursor || rows.length === source.folders.length)) { source.folderError = '收藏夹读取未取得新内容，请重试'; source.folderRetryCursor = cursor; return }
        source.folders = rows; source.folderCursor = result.cursor; source.foldersLoaded = true; source.folderRetryCursor = undefined
        if (!result.cursor && this.query(source).scope === 'folder' && !rows.some(folder => folder.id === this.query(source).folderId)) {
          source.favourite = queryKey('favorites'); await this.select('favorites'); source.notice = '该收藏夹已不可用，已显示全部收藏'
        }
      } catch (error) { if (current()) { source.folderError = error.message; source.folderRetryCursor = cursor } }
      finally { if (source.folderSignal === signal) source.folderLoading = false }
    })
  }
  /** Signs in, stops signing in, goes on after a pause, or signs out. Signing in then runs on the platform's page (`pollAuth`). */
  async control(command, source = this.source) {
    if (source.busy) return
    source.busy = command; source.notice = ''
    this.notify()
    try {
      const statuses = await this.request(command, source)
      if (this.disposed) return
      if (command === 'disconnect') { this.reset(source); source.accountId = null }
      for (const status of statuses) this.consume(status)
      if (source.status.state === 'connected' && ['verify', 'connect'].includes(command)) await this.refresh(source)
    } catch (error) { if (!this.disposed) source.notice = error.message }
    finally { source.busy = ''; this.notify() }
  }
  async pollAuth(signal) {
    const source = this.source
    const statuses = await this.call('social/status', {}, signal)
    if (signal.aborted || this.disposed || source !== this.source || source.busy) return
    for (const status of statuses) this.consume(status)
    this.notify()
    if (source.arrived) await this.refresh(source)
  }
  // The platform's page is only covered meanwhile, so a message with the code can be looked up elsewhere in the app.
  suspend() { this.cancelReads() }
  dispose() {
    for (const source of this.sources.values()) if (source.status.state === 'authorizing') void this.call('social/cancel-auth', { platform: source.platform }).catch(() => { /* The page goes with the window. */ })
    this.suspend(); this.disposed = true
  }
}
