/** Page-owned reads. Queue polling never owns a request for works or references. */
import { useEffect, useRef, useState } from 'react'
import { call, isAbort, readImageFileForImport } from './api.mjs'

const inactive = { batches: [], cursor: null, loaded: false }
const running = batch => batch.jobs.some(job => job.status === 'running' || job.status === 'queued')
const stitch = (newer, older) => {
  const seen = new Set(newer.map(row => row.batch_id))
  return [...newer, ...older.filter(row => !seen.has(row.batch_id))]
}

/** @param {object} props Reconnect on activation or request, and poll more often while the queue has work. */
export function useComputer({ visible, notify }) {
  const [pc, setPc] = useState({ checking: true })
  const [history, setHistory] = useState(inactive), [loading, setLoading] = useState(false)
  const [check, recheck] = useState(0), [tick, update] = useState(0)
  const [mutation, bump] = useState(0)
  const latest = useRef(history), loadingPast = useRef(null)
  latest.current = history
  const patch = value => setPc(old => ({ ...old, ...value }))
  // All three endpoints return the entire library. Publish in request order so a slow scan cannot undo an edit.
  const library = useRef(Promise.resolve())
  function ordered(action) {
    const result = library.current.then(action, action)
    library.current = result
    return result
  }
  useEffect(() => {
    if (!visible) return
    const abort = new AbortController(), { signal } = abort
    async function inspect() {
      patch({ checking: true })
      try {
        const settings = await call('settings/get', {}, signal)
        if (settings.supported === false) return patch({ checking: false, unsupported: true })
        patch({ settings })
        await ordered(async () => patch({ options: await call('options/get', {}, signal) }))
        const doctor = await call('doctor/run', {}, signal)
        patch({ doctor, checkedAt: Date.now(), checking: false, error: null, failed: false })
      } catch (error) {
        if (!isAbort(error)) patch({ checking: false, failed: true, error: error.message, unsupported: error.code === 'unsupported_platform' })
      }
    }
    void inspect()
    return () => abort.abort()
  }, [visible, check])
  const active = visible && Boolean(pc.settings?.supported) && !pc.unsupported && !pc.failed
  useEffect(() => {
    if (!active) return
    const abort = new AbortController(), { signal } = abort
    let timer
    async function refresh() {
      let busy = false
      try {
        // A newly queued batch can push an active one off the first page.
        const current = latest.current.batches
        const through = current.findLast(running) ?? current[0]
        const rows = []
        let cursor, timings
        do {
          const page = await call('batches/list', { limit: 20, ...(cursor && { cursor }) }, signal)
          if (!cursor) timings = page.video_timings
          rows.push(...page.batches)
          cursor = page.next_cursor
        } while (cursor && through && !rows.some(row => row.batch_id === through.batch_id))
        busy = rows.some(running)
        setHistory(old => ({
          batches: stitch(rows, old.batches), timings,
          cursor: old.loaded && old.batches.some(row => !rows.some(next => next.batch_id === row.batch_id)) ? old.cursor : cursor, loaded: true,
        }))
        const status = await call('status/get', {}, signal)
        const waiting = !status.queue.running && status.queue.queued > 0
          ? rows.flatMap(batch => batch.jobs).find(job => job.status === 'queued' && job.queue_reason)?.queue_reason : null
        patch({ status, waiting, error: null })
        busy ||= status.queue.running + status.queue.queued > 0
      } catch (error) {
        if (!isAbort(error)) patch({ error: error.message })
      } finally {
        if (!signal.aborted) timer = setTimeout(refresh, busy ? 1100 : 4500)
      }
    }
    void refresh()
    return () => { clearTimeout(timer); abort.abort() }
  }, [active, tick, pc.doctor])
  useEffect(() => () => loadingPast.current?.abort(), [visible])
  async function older() {
    if (!history.cursor || loading) return
    const abort = new AbortController()
    loadingPast.current = abort
    setLoading(true)
    try {
      const page = await call('batches/list', { limit: 20, cursor: history.cursor }, abort.signal)
      setHistory(old => ({ ...old, batches: stitch(old.batches, page.batches), cursor: page.next_cursor }))
    } catch (error) { if (!isAbort(error)) notify(error.message) }
    finally { setLoading(false) }
  }
  const refresh = () => update(value => value + 1)
  function listLoras(payload, signal) {
    return ordered(async () => {
      const snapshot = await call('loras/list', payload, signal)
      setPc(old => ({ ...old, options: { ...old.options, ...snapshot } }))
      return snapshot.lora_pending
    })
  }
  function changeLoras(names, patch, file) {
    return ordered(async () => {
      if (file) {
        const { asset } = await call('assets/import', await readImageFileForImport(file))
        patch = { sample: asset.id }
        bump(value => value + 1)
      }
      const rows = await call('loras/update', { names, patch })
      setPc(old => ({ ...old, options: { ...old.options, loras: rows.map(row => row.name), lora_info: rows } }))
    })
  }
  function changeAsset(asset) {
    bump(value => value + 1)
    setHistory(old => ({ ...old, batches: old.batches.map(batch => ({ ...batch,
      jobs: batch.jobs.map(job => job.asset_id === asset.id ? { ...job, asset } : job),
    })) }))
    refresh()
  }
  const revision = mutation + ':' + history.batches.flatMap(row => row.jobs.filter(job => job.asset_id && !job.asset?.deleted_at).map(job => job.asset_id)).join(',')
  const loaded = active && history.loaded && Boolean(pc.options)
  useEffect(() => {
    if (!loaded) return
    const abort = new AbortController()
    let timer
    async function poll() {
      try {
        const pending = await listLoras({}, abort.signal)
        if (pending && !abort.signal.aborted) timer = setTimeout(poll, 1000)
      } catch (error) { if (!isAbort(error)) notify(error.message) }
    }
    void poll()
    return () => { clearTimeout(timer); abort.abort() }
  }, [loaded, revision, pc.options?.lora_pending])
  return { pc, history: { ...history, batches: history.batches.toReversed(), loading, older }, changeAsset, changeLoras,
    rescan: () => listLoras({ refresh: true }), revision, refresh, recheck: () => recheck(value => value + 1) }
}

/** @param {object} props A change of filter discards the previous cursor. Refreshing keeps the loaded page count. */
export function useAssets({ enabled, criteria, revision, notify, limit = 36 }) {
  const [state, setState] = useState({ items: [] }), [pages, setPages] = useState(1)
  const criteriaKey = JSON.stringify(criteria)
  const loaded = useRef({})
  useEffect(() => {
    if (!enabled) { loaded.current = {}; return }
    const abort = new AbortController()
    async function read() {
      const old = loaded.current, next = old.criteriaKey !== criteriaKey
      if (next && pages !== 1) { setPages(1); return }
      const append = !next && old.revision === revision && old.pages < pages
      setState(old => ({ ...(next ? { items: [] } : old), loading: true }))
      try {
        const items = append ? [...old.items] : []
        let cursor = append ? old.cursor : null
        for (let i = append ? old.pages : 0; i < pages; i++) {
          const page = await call('assets/list', { ...criteria, limit, ...(cursor && { cursor }) }, abort.signal)
          items.push(...page.items)
          cursor = page.next_cursor
          if (!cursor) break
        }
        loaded.current = { criteriaKey, revision, items, cursor, pages }
        setState({ items, cursor, loading: false })
      } catch (error) {
        if (!isAbort(error)) { notify(error.message); setState(old => ({ ...old, loading: false })) }
      }
    }
    void read()
    return () => abort.abort()
  }, [enabled, criteriaKey, revision, pages, limit])
  return { ...state, more: () => setPages(count => count + 1) }
}
