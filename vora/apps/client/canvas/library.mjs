/** What the 资产 panel lists: files, subjects and pictures as one kind of tile, read page by page. */

/**
 * @typedef {object} Tile
 * @property {string} key Unique among everything the panel can show.
 * @property {string} name
 * @property {string} type `image`, `gif`, `video`, `audio`, `text` or `subject`.
 * @property {object | null} asset What to draw; null when there is no picture.
 * @property {number | null} [width]
 * @property {number | null} [height]
 * @property {number | null} [ratio] Width by height, when Vora knows it.
 * @property {object | null} [stored] The library file behind a picture of a subject, as a canvas keeps it.
 * @property {number | null} [durationMs]
 * @property {object} source How a partner finds the same thing with the Vora tools.
 */

/** @returns {Tile} */
export function fileTile({ kind, id, name, type, asset, width, height, durationMs }) {
  return { key: kind + ':' + id, name, type, asset, width, height, ratio: width && height ? width / height : null, durationMs,
    source: { kind, id, ...(kind === 'generation' && { generation_id: asset?.id }), ...(!['image', 'text'].includes(type) && { media_type: type }) } }
}

/** @returns {Tile} */
export const subjectTile = ({ id, name, type, cover }) => ({ key: 'subject:' + id, id, name, type: 'subject', subject: type, asset: cover, source: { subject_id: id } })

/** @returns {Tile} */
export const pictureTile = ({ id, subjectId, name, asset, stored, width, height }) => ({ key: subjectId + ':' + id, name, type: 'image', asset, stored, width, height, source: { subject_id: subjectId, item_id: id } })

/** Draws a file again from what a message says about it. @returns {object | null} */
export function assetOf({ kind, id, generation_id: generation, subject_id: subject, item_id: item, case_id: work, file_id: file, media_type: type }) {
  const video = type === 'video'
  if (type === 'audio') return null
  if (work && file) return { kind: 'case', id: work, file, video }
  if (subject && item) return { kind: 'character', id: subject, file: item, video }
  if (kind === 'upload') return { kind, id, file: id, video }
  if (kind === 'generation' && generation) return { kind, id: generation, file: id, video }
  return null
}

const same = (a, b) => a.length === b.length && a.every((tile, index) => tile.key === b[index].key && tile.name === b[index].name && tile.asset?.file === b[index].asset?.file)

/**
 * One list at a time, read page by page. An answer for a list no longer shown is dropped.
 * @returns {object} Snapshot store. `tiles` is null until the first page is there; `failed` is `first`, `more` or null.
 */
export function createPages() {
  let state = { tiles: null, more: false, busy: false, failed: null }
  let read = null
  let cursor = null
  let pages = 0
  let run = 0
  const listeners = new Set()
  const set = patch => { state = { ...state, ...patch }; for (const listener of listeners) listener() }

  async function next() {
    const mine = run
    set({ busy: true, failed: null })
    try {
      const page = await read(pages ? cursor : undefined)
      if (mine !== run) return
      const known = new Set(pages ? state.tiles.map(tile => tile.key) : [])
      const tiles = [...(pages ? state.tiles : []), ...page.tiles.filter(tile => !known.has(tile.key))]
      cursor = page.cursor
      pages++
      set({ tiles, more: Boolean(cursor), busy: false })
    } catch { if (mine === run) set({ busy: false, failed: pages ? 'more' : 'first', ...(!pages && { tiles: null }) }) }
  }

  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    getSnapshot: () => state,
    /**
     * @param {(cursor?: string) => Promise<{ tiles: Tile[], cursor: string | null }>} source
     * @param {{ keep?: boolean }} [options] `keep` leaves the earlier list on screen until the new one is there.
     */
    show(source, { keep = false } = {}) {
      read = source
      cursor = null
      pages = 0
      run++
      set({ more: false, ...(!keep && { tiles: null }) })
      return next()
    },
    more: () => !read || state.busy || !state.more ? undefined : next(),
    retry: () => state.busy ? undefined : next(),
    /** Take in what changed elsewhere, without moving a list that was already read further. */
    async refresh() {
      if (!read || state.busy || !pages) return
      const mine = run
      const seen = pages
      try {
        const page = await read()
        if (mine !== run || seen !== pages || state.busy) return
        if (pages === 1) {
          cursor = page.cursor
          if (!same(page.tiles, state.tiles)) set({ tiles: page.tiles })
          set({ more: Boolean(cursor) })
          return
        }
        const known = new Set(state.tiles.map(tile => tile.key))
        const added = page.tiles.filter(tile => !known.has(tile.key))
        if (added.length) set({ tiles: [...added, ...state.tiles] })
      } catch { /* What is on screen stays; the next look asks again. */ }
    },
  }
}

/**
 * The contents of the folders looked into, each kept so that opening it again shows them at once.
 * @param {(id: string) => (cursor?: string) => Promise<{ tiles: Tile[], cursor: string | null }>} source
 * @returns {{ of(id: string): ReturnType<typeof createPages> }} `of` begins to read a folder the first time it is asked for.
 */
export function createFolderLists(source) {
  const lists = new Map()
  return {
    of(id) {
      if (!lists.has(id)) {
        lists.set(id, createPages())
        void lists.get(id).show(source(id))
      }
      return lists.get(id)
    },
  }
}
