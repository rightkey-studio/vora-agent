/** The account's cloud projects as every part of the 画布 mode shows them. The Host reads them; nothing is kept on disk. */

/**
 * @typedef {object} State
 * @property {'loading' | 'ready' | 'failed' | 'guest' | 'expired' | 'locked'} phase `failed` only while there is nothing older to show.
 *   `expired`: signed in, but before this computer could be given access to canvases, or no longer.
 *   `locked`: the system withheld the key of the sign-in kept here; it asks again when the app starts.
 * @property {import('../../../packages/client-api/canvas.mjs').CanvasProject[]} projects Latest updated first.
 * @property {Record<string, { items: object[] | null, failed: boolean }>} canvases Canvases of the projects opened so far.
 */

/**
 * @param {(operation: string, payload: object) => Promise<any>} request Host call.
 * @returns {object} Snapshot store plus the reads and writes of the mode.
 */
export function createProjects(request) {
  const empty = { projects: [], canvases: {} }
  let state = { phase: 'loading', ...empty }
  // Answers asked for by an earlier account are dropped; so is a list read that began before a change of ours.
  let account = null
  let version = 0
  let reading = null
  // One token per thing being made: asking again after a lost answer finds the first one.
  const tokens = new Map()
  const listeners = new Set()
  const set = patch => { state = { ...state, ...patch }; for (const listener of listeners) listener() }

  function refresh() {
    if (account === null) return Promise.resolve()
    if (reading) return reading
    const [owner, started] = [account, version]
    reading = request('canvas/projects/list', {}).then(({ projects }) => {
      if (owner !== account) return
      if (started !== version) { reading = null; return refresh() }
      set({ phase: 'ready', projects })
      return Promise.all(Object.keys(state.canvases).filter(id => projects.some(item => item.id === id)).map(readCanvases))
    }, error => {
      if (owner !== account) return
      const lost = { 'signed-out': 'expired', locked: 'locked' }[error?.code]
      if (lost) set({ phase: lost, ...empty })
      else if (state.phase !== 'ready') set({ phase: 'failed' })
    }).finally(() => { if (owner === account) reading = null })
    return reading
  }

  async function readCanvases(projectId) {
    const [owner, started] = [account, version]
    const known = state.canvases[projectId]?.items ?? null
    const put = value => { if (owner === account) set({ canvases: { ...state.canvases, [projectId]: value } }) }
    if (!known) put({ items: null, failed: false })
    try {
      const { canvases } = await request('canvas/canvases/list', { projectId })
      if (started === version) put({ items: canvases, failed: false })
      else if (owner === account) await readCanvases(projectId)
    } catch { put({ items: known, failed: !known }) }
  }

  async function make(key, operation, payload) {
    const clientToken = tokens.get(key) ?? crypto.randomUUID()
    tokens.set(key, clientToken)
    const owner = account
    const result = await request(operation, { ...payload, clientToken })
    tokens.delete(key)
    if (owner === account) version++
    return owner === account ? result : null
  }

  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    getSnapshot: () => state,
    refresh,
    readCanvases,
    /** @param {string | null} id Account signed in now; null for a guest. */
    setAccount(id) {
      if (id === account && (id !== null || state.phase === 'guest')) return
      account = id
      version++
      reading = null
      tokens.clear()
      set({ phase: id === null ? 'guest' : 'loading', ...empty })
      void refresh()
    },
    retry() {
      set({ phase: 'loading' })
      return refresh()
    },
    /** @returns {Promise<object | null>} The project's first canvas. */
    async createProject(name, canvasName) {
      const made = await make('project', 'canvas/projects/create', { name, canvasName })
      if (!made) return null
      set({ phase: 'ready', projects: [made.project, ...state.projects.filter(item => item.id !== made.project.id)],
        canvases: { ...state.canvases, [made.project.id]: { items: [made.canvas], failed: false } } })
      return made.canvas
    },
    /** @returns {Promise<object | null>} The new canvas. */
    async createCanvas(projectId, name) {
      const made = await make(projectId, 'canvas/canvases/create', { projectId, name })
      if (!made) return null
      const { canvas } = made
      const items = state.canvases[projectId]?.items
      set({
        projects: state.projects.map(item => item.id === projectId && !item.canvasIds.includes(canvas.id) ? { ...item, canvasIds: [...item.canvasIds, canvas.id] } : item),
        ...(items && { canvases: { ...state.canvases, [projectId]: { items: [...items.filter(item => item.id !== canvas.id), canvas], failed: false } } }),
      })
      return canvas
    },
    async renameProject(projectId, name) {
      const owner = account
      const { project } = await request('canvas/projects/rename', { projectId, name })
      if (owner !== account) return
      version++
      set({ projects: state.projects.map(item => item.id === projectId ? { ...item, name: project.name } : item) })
    },
    /** Gone for good, with everything on it. */
    async removeCanvas(projectId, canvasId) {
      const owner = account
      await request('canvas/canvases/delete', { canvasId })
      if (owner !== account) return
      version++
      const items = state.canvases[projectId]?.items
      set({
        projects: state.projects.map(item => item.id === projectId ? { ...item, canvasIds: item.canvasIds.filter(id => id !== canvasId) } : item),
        ...(items && { canvases: { ...state.canvases, [projectId]: { items: items.filter(item => item.id !== canvasId), failed: false } } }),
      })
    },
    async renameCanvas(projectId, canvasId, name) {
      const owner = account
      const { canvas } = await request('canvas/canvases/rename', { canvasId, name })
      if (owner !== account) return
      version++
      const items = state.canvases[projectId]?.items
      if (items) set({ canvases: { ...state.canvases, [projectId]: { items: items.map(item => item.id === canvasId ? { ...item, name: canvas.name } : item), failed: false } } })
    },
  }
}
