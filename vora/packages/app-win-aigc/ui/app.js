// Main page coordinator of the built-in 本地生成 App:
// Top band (title + filter tabs + search + trash toggle + environment status capsule),
// single-view gallery with live job placeholder cards, bottom floating composer,
// asset viewer with undoable trash, first-run checklist, engine settings, and the macOS introduction.
import * as React from 'react'
import { Tabs, Tooltip } from 'radix-ui'
import { ChecklistView } from './checklist.js'
import { PlatformIntroView } from './intro.js'
import { SettingsDialog } from './settings.js'
import { Composer } from './composer.js'
import { Button, IconButton, PanelAlert, PortalContainer, Toast, useToast } from './controls.js'
import { EnvCapsule } from './env-capsule.js'
import { CloseIcon, SearchIcon, TrashIcon } from './icons.js'
import { Gallery } from './gallery.js'
import {
  findPresetKey,
  generateRequestId,
  isAbort,
  mergeJobs,
  sizePresetsForWorkflow,
} from './model.js'
import { AssetViewer } from './viewer.js'

const h = React.createElement
const { useCallback, useEffect, useMemo, useRef, useState } = React

const FILTER_TABS = [
  ['all', '全部'],
  ['image', '图片'],
  ['video', '视频'],
]

const INITIAL_DRAFT = {
  kind: 'image',
  prompt: '',
  workflowId: '',
  sizeKey: '768x1344',
  count: 1,
  steps: '',
  cfg: '',
  seed: '',
  loras: [],
  frames: 97,
  shift: '7/3',
  audio: 'generate',
  inputAsset: null,
}

export function createWinAigcApp({ call }) {
  return function WinAigcApp({ active = true }) {
    const [root, setRoot] = useState(null)
    const [booted, setBooted] = useState(false)
    const [unsupported, setUnsupported] = useState(false)
    const [status, setStatus] = useState(null)
    const [doctor, setDoctor] = useState(null)
    const [options, setOptions] = useState(null)
    const [jobs, setJobs] = useState([])
    const [assets, setAssets] = useState([])
    const [imagePickerAssets, setImagePickerAssets] = useState([])
    const [nextCursor, setNextCursor] = useState(null)
    const [loadingAssets, setLoadingAssets] = useState(false)
    const [loadingMore, setLoadingMore] = useState(false)
    const [checkingDoctor, setCheckingDoctor] = useState(false)
    const [doctorError, setDoctorError] = useState(null)
    const [pageError, setPageError] = useState(null)
    const [manualChecklist, setManualChecklist] = useState(false)

    // Filter / Search / Trash state
    const [kindFilter, setKindFilter] = useState('all')
    const [searchInput, setSearchInput] = useState('')
    const [debouncedQuery, setDebouncedQuery] = useState('')
    const [isTrash, setIsTrash] = useState(false)

    // Composer & Job interaction state
    const [draft, setDraft] = useState(INITIAL_DRAFT)
    const [submitting, setSubmitting] = useState(false)
    const [importing, setImporting] = useState(false)
    const [busyJobId, setBusyJobId] = useState('')
    const [pausing, setPausing] = useState(false)
    const [releasingId, setReleasingId] = useState('')
    const [dismissedJobIds, setDismissedJobIds] = useState(() => new Set())

    // Viewer state
    const [viewerAsset, setViewerAsset] = useState(null)
    const [viewerDetail, setViewerDetail] = useState(null)
    const [loadingDetail, setLoadingDetail] = useState(false)
    const [viewerActing, setViewerActing] = useState('')

    const toast = useToast()
    const [settingsOpen, setSettingsOpen] = useState(false)
    const promptRef = useRef(null)
    const searchRef = useRef(null)
    const viewerOpenerRef = useRef(null)
    const sessionStartSec = useRef(Math.floor(Date.now() / 1000))
    const lastJobPollTime = useRef(null)
    const knownSucceededIds = useRef(new Set())
    const assetsReqSeq = useRef(0)
    const assetsControllerRef = useRef(null)

    const patchDraft = useCallback((patch) => {
      setDraft((prev) => ({ ...prev, ...patch }))
    }, [])

    // Debounce search input so typing doesn't spam assets/list RPCs.
    useEffect(() => {
      const timer = setTimeout(() => setDebouncedQuery(searchInput.trim()), 240)
      return () => clearTimeout(timer)
    }, [searchInput])

    const loadAssets = useCallback(async ({ cursor = null, append = false, kind = kindFilter, q = debouncedQuery, trash = isTrash } = {}, externalSignal) => {
      const seq = ++assetsReqSeq.current
      if (!externalSignal) {
        assetsControllerRef.current?.abort()
        assetsControllerRef.current = new AbortController()
      }
      const signal = externalSignal || assetsControllerRef.current.signal
      if (append) setLoadingMore(true)
      else setLoadingAssets(true)
      try {
        const params = {
          limit: 40,
          deleted: trash ? 'only' : 'exclude',
        }
        if (!trash && kind && kind !== 'all') params.kind = kind
        if (q) params.q = q
        if (cursor) params.cursor = cursor
        const res = await call('assets/list', params, signal)
        if (seq !== assetsReqSeq.current) return
        const items = Array.isArray(res?.items) ? res.items : []
        setAssets((prev) => {
          if (!append) return items
          const seen = new Set(prev.map((a) => a.id))
          return [...prev, ...items.filter((a) => !seen.has(a.id))]
        })
        setNextCursor(res?.next_cursor ?? null)
        // Keep a cache of recent image assets for the video first-frame picker.
        if (!trash && !q && (kind === 'all' || kind === 'image')) {
          const imgs = items.filter((a) => a.kind === 'image')
          setImagePickerAssets((prev) => {
            if (!append) return imgs
            const seen = new Set(prev.map((a) => a.id))
            return [...prev, ...imgs.filter((a) => !seen.has(a.id))]
          })
        }
        setPageError(null)
      } catch (err) {
        if (!isAbort(err) && seq === assetsReqSeq.current) {
          setPageError(err)
        }
      } finally {
        if (seq === assetsReqSeq.current) {
          setLoadingAssets(false)
          setLoadingMore(false)
        }
      }
    }, [call, kindFilter, debouncedQuery, isTrash])

    const loadPickerImages = useCallback(async (signal) => {
      try {
        const res = await call('assets/list', { kind: 'image', deleted: 'exclude', limit: 24 }, signal)
        if (Array.isArray(res?.items)) setImagePickerAssets(res.items)
      } catch {}
    }, [call])

    const runDoctorCheck = useCallback(async (signal, { autoEnter = true } = {}) => {
      setCheckingDoctor(true)
      setDoctorError(null)
      try {
        const [st, doc] = await Promise.all([
          call('status/get', {}, signal),
          call('doctor/run', {}, signal),
        ])
        setStatus(st)
        setDoctor(doc)
        if (doc?.ok) {
          const [opt, jobRes] = await Promise.all([
            call('options/get', {}, signal).catch(() => null),
            call('jobs/list', { limit: 60 }, signal).catch(() => null),
          ])
          if (opt) setOptions(opt)
          if (jobRes?.jobs) {
            for (const j of jobRes.jobs) {
              if (j.status === 'succeeded') knownSucceededIds.current.add(j.id)
            }
            setJobs(jobRes.jobs)
            if (typeof jobRes.server_time === 'number') lastJobPollTime.current = jobRes.server_time
          }
          if (autoEnter) setManualChecklist(false)
        }
        return doc
      } catch (err) {
        if (isAbort(err)) return null
        if (err.code === 'unsupported_platform') {
          setUnsupported(true)
          return null
        }
        setDoctorError(err)
        return null
      } finally {
        setCheckingDoctor(false)
        setBooted(true)
      }
    }, [call])

    // Initial bootstrap on mount; also abort any in-flight asset fetches on unmount.
    useEffect(() => {
      const controller = new AbortController()
      void runDoctorCheck(controller.signal, { autoEnter: true })
      return () => {
        controller.abort()
        assetsControllerRef.current?.abort()
      }
    }, [runDoctorCheck])

    const doctorBlocked = Boolean(doctor && !doctor.ok) || (booted && !doctor && Boolean(doctorError))
    const showChecklist = !unsupported && (doctorBlocked || manualChecklist)
    const galleryReady = booted && !unsupported && !doctorBlocked

    // Load assets whenever ready or when filter/search/trash changes.
    useEffect(() => {
      if (!galleryReady) return undefined
      const controller = new AbortController()
      void loadAssets({ cursor: null, append: false, kind: kindFilter, q: debouncedQuery, trash: isTrash }, controller.signal)
      return () => controller.abort()
    }, [galleryReady, kindFilter, debouncedQuery, isTrash, loadAssets])

    // Ensure first-frame picker has images when switching composer to video while gallery is filtered.
    useEffect(() => {
      if (!galleryReady || draft.kind !== 'video' || imagePickerAssets.length > 0) return undefined
      const controller = new AbortController()
      void loadPickerImages(controller.signal)
      return () => controller.abort()
    }, [galleryReady, draft.kind, imagePickerAssets.length, loadPickerImages])

    // Active & recent failed jobs to render as real-ratio placeholders at front of gallery.
    const visibleJobs = useMemo(() => {
      const recentFloor = sessionStartSec.current - 600
      let failedCount = 0
      return jobs.filter((job) => {
        if (job.status === 'queued' || job.status === 'running') return true
        if (job.status === 'failed' && !dismissedJobIds.has(job.id)) {
          const ts = Number(job.updated_at || job.finished_at || job.created_at || 0)
          if (ts >= recentFloor && failedCount < 8) {
            failedCount += 1
            return true
          }
        }
        return false
      })
    }, [jobs, dismissedJobIds])

    const activeJobsCount = useMemo(
      () => jobs.filter((j) => j.status === 'queued' || j.status === 'running').length,
      [jobs],
    )

    // Sync poll helper: incremental jobs/list + status/get; refreshes gallery when any job succeeds.
    const pollNow = useCallback(async (signal) => {
      if (!galleryReady) return
      try {
        const jobParams = lastJobPollTime.current !== null
          ? { since: Math.max(0, lastJobPollTime.current - 1), limit: 60 }
          : { limit: 60 }
        const [st, jobRes] = await Promise.all([
          call('status/get', {}, signal),
          call('jobs/list', jobParams, signal),
        ])
        setStatus(st)
        const incoming = Array.isArray(jobRes?.jobs) ? jobRes.jobs : []
        if (typeof jobRes?.server_time === 'number') {
          lastJobPollTime.current = jobRes.server_time
        }
        let newlySucceeded = false
        for (const j of incoming) {
          if (j.status === 'succeeded' && !knownSucceededIds.current.has(j.id)) {
            knownSucceededIds.current.add(j.id)
            newlySucceeded = true
          }
        }
        if (incoming.length) {
          setJobs((prev) => mergeJobs(prev, incoming))
        }
        if (newlySucceeded) {
          // Do NOT bind asset refresh to the polling AbortController: setJobs() above drops
          // activeJobsCount to 0 and tears down the polling effect before assets/list resolves.
          void loadAssets({ cursor: null, append: false, kind: kindFilter, q: debouncedQuery, trash: isTrash })
        }
      } catch (err) {
        if (!isAbort(err) && err.code === 'unsupported_platform') {
          setUnsupported(true)
        }
      }
    }, [galleryReady, call, loadAssets, kindFilter, debouncedQuery, isTrash])

    // Visibility-aware polling (KB-018: 1s while active jobs exist, 5s idle to pick up Agent submissions, 0 when hidden).
    useEffect(() => {
      if (!galleryReady || !active || showChecklist) return undefined
      let disposed = false
      let timer = null
      let controller = null

      const schedule = () => {
        if (disposed) return
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
        const interval = activeJobsCount > 0 ? 1000 : 5000
        timer = setTimeout(async () => {
          controller = new AbortController()
          await pollNow(controller.signal)
          schedule()
        }, interval)
      }

      const wake = () => {
        if (disposed || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return
        clearTimeout(timer)
        controller?.abort()
        controller = new AbortController()
        void pollNow(controller.signal).finally(schedule)
      }

      schedule()
      const onVisibility = () => {
        if (document.visibilityState === 'visible') wake()
        else { clearTimeout(timer); controller?.abort() }
      }
      window.addEventListener('focus', wake)
      document.addEventListener('visibilitychange', onVisibility)
      return () => {
        disposed = true
        clearTimeout(timer)
        controller?.abort()
        window.removeEventListener('focus', wake)
        document.removeEventListener('visibilitychange', onVisibility)
      }
    }, [galleryReady, active, showChecklist, activeJobsCount, pollNow])

    // Fetch full asset + job metadata when opening or stepping through the viewer.
    useEffect(() => {
      if (!viewerAsset?.id) {
        setViewerDetail(null)
        return undefined
      }
      const controller = new AbortController()
      setLoadingDetail(true)
      call('assets/get', { id: viewerAsset.id, include_deleted: isTrash }, controller.signal)
        .then((res) => { if (!controller.signal.aborted) setViewerDetail(res) })
        .catch(() => {})
        .finally(() => { if (!controller.signal.aborted) setLoadingDetail(false) })
      return () => controller.abort()
    }, [viewerAsset?.id, isTrash, call])

    // --- Actions ---
    const handleImportImage = useCallback(async (payload) => {
      setImporting(true)
      try {
        const res = await call('assets/import', payload)
        const asset = res?.asset || null
        if (asset) {
          setImagePickerAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)])
          if (!isTrash && (kindFilter === 'all' || kindFilter === 'image') && !debouncedQuery) {
            setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)])
          }
          toast.show('首帧图片已导入')
        }
        return asset
      } finally {
        setImporting(false)
      }
    }, [call, isTrash, kindFilter, debouncedQuery, toast])

    const handleSubmitJob = useCallback(async (payload) => {
      setSubmitting(true)
      try {
        const res = await call('jobs/submit', {
          request_id: generateRequestId('ui'),
          ...payload,
        })
        const submitted = Array.isArray(res?.jobs) ? res.jobs : []
        if (submitted.length) {
          setJobs((prev) => mergeJobs(prev, submitted))
        }
        patchDraft({ prompt: '' })
        if (status?.paused) {
          toast.show('任务已加入队列，当前处于暂停状态')
        } else if (submitted.length > 1) {
          toast.show(`已提交 ${submitted.length} 张生图任务`)
        }
        void pollNow()
      } catch (err) {
        toast.show(err.message || '提交生成任务失败', { tone: 'error' })
      } finally {
        setSubmitting(false)
      }
    }, [call, patchDraft, status?.paused, toast, pollNow])

    const handleCancelJob = useCallback(async (job) => {
      setBusyJobId(job.id)
      try {
        const res = await call('jobs/cancel', { id: job.id })
        if (res?.job) setJobs((prev) => mergeJobs(prev, [res.job]))
        toast.show('任务已取消')
        void pollNow()
      } catch (err) {
        toast.show(err.message || '取消任务失败', { tone: 'error' })
      } finally {
        setBusyJobId('')
      }
    }, [call, toast, pollNow])

    const handleRetryJob = useCallback(async (job) => {
      setBusyJobId(job.id)
      try {
        const res = await call('jobs/retry', { id: job.id, request_id: generateRequestId('retry'), new_seed: false })
        const nextJobs = Array.isArray(res?.jobs) ? res.jobs : (res?.job ? [res.job] : [])
        if (nextJobs.length) setJobs((prev) => mergeJobs(prev, nextJobs))
        setDismissedJobIds((prev) => new Set([...prev, job.id]))
        toast.show('已重新提交任务')
        void pollNow()
      } catch (err) {
        toast.show(err.message || '重试任务失败', { tone: 'error' })
      } finally {
        setBusyJobId('')
      }
    }, [call, toast, pollNow])

    const handleDismissJob = useCallback((jobId) => {
      setDismissedJobIds((prev) => new Set([...prev, jobId]))
    }, [])

    const handleTogglePause = useCallback(async (nextPaused) => {
      setPausing(true)
      try {
        await call(nextPaused ? 'queue/pause' : 'queue/resume', {})
        const st = await call('status/get', {})
        setStatus(st)
        toast.show(nextPaused ? '已暂停后续任务，正在运行的任务会照常完成' : '已恢复任务队列')
      } catch (err) {
        toast.show(err.message || '切换队列状态失败', { tone: 'error' })
      } finally {
        setPausing(false)
      }
    }, [call, toast])

    const handleReleaseEngine = useCallback(async (engineId) => {
      setReleasingId(engineId)
      try {
        const res = await call('engines/release', { id: engineId })
        const st = await call('status/get', {})
        setStatus(st)
        toast.show(res?.message || '显存已释放')
      } catch (err) {
        toast.show(err.message || '释放显存失败', { tone: 'error' })
      } finally {
        setReleasingId('')
      }
    }, [call, toast])

    const closeViewer = useCallback(() => {
      setViewerAsset(null)
      setViewerDetail(null)
      const opener = viewerOpenerRef.current
      viewerOpenerRef.current = null
      if (opener && opener.isConnected) opener.focus?.({ preventScroll: true })
      else root?.focus?.({ preventScroll: true })
    }, [root])

    const openAsset = useCallback((asset) => {
      viewerOpenerRef.current = document.activeElement
      setViewerAsset(asset)
    }, [])

    const handleUseForVideo = useCallback((asset) => {
      setIsTrash(false)
      setViewerAsset(null)
      patchDraft({ kind: 'video', inputAsset: asset })
      toast.show('已选为视频首帧，输入动作提示词即可生成')
      requestAnimationFrame(() => promptRef.current?.focus?.())
    }, [patchDraft, toast])

    const handleRerunNewSeed = useCallback(async (asset, job) => {
      if (!job) return
      const params = job.params || {}
      const payload = {
        request_id: generateRequestId('rerun'),
        kind: job.kind,
        prompt: params.prompt || asset.prompt || '',
        count: 1,
        workflow_id: job.workflow_id || undefined,
        width: params.width ?? asset.width,
        height: params.height ?? asset.height,
      }
      if (job.kind === 'image') {
        if (params.steps != null) payload.steps = params.steps
        if (params.cfg != null) payload.cfg = params.cfg
        if (params.sampler) payload.sampler = params.sampler
        if (params.scheduler) payload.scheduler = params.scheduler
        if (Array.isArray(params.loras) && params.loras.length) payload.loras = params.loras
      } else {
        payload.input_asset_id = job.input_asset_id || asset.input_asset_id
        if (params.frames != null) payload.frames = params.frames
        if (params.shift) payload.shift = params.shift
        if (params.audio) payload.audio = params.audio
      }
      setViewerActing('rerun')
      try {
        const res = await call('jobs/submit', payload)
        const submitted = Array.isArray(res?.jobs) ? res.jobs : []
        if (submitted.length) setJobs((prev) => mergeJobs(prev, submitted))
        closeViewer()
        toast.show('已使用新种子重新生成')
        void pollNow()
      } catch (err) {
        toast.show(err.message || '重新生成失败', { tone: 'error' })
      } finally {
        setViewerActing('')
      }
    }, [call, closeViewer, toast, pollNow])

    const handleUseSameParams = useCallback(async (asset, job) => {
      if (!job) return
      const params = job.params || {}
      const wf = (options?.workflows ?? []).find((w) => w.id === job.workflow_id)
      const presets = sizePresetsForWorkflow(wf)
      let inputAsset = null
      if (job.kind === 'video' && (job.input_asset_id || asset.input_asset_id)) {
        const srcId = job.input_asset_id || asset.input_asset_id
        inputAsset = assets.find((a) => a.id === srcId) || imagePickerAssets.find((a) => a.id === srcId) || null
        if (!inputAsset) {
          try {
            const fetched = await call('assets/get', { id: srcId })
            inputAsset = fetched?.asset || null
          } catch {}
        }
      }
      setIsTrash(false)
      closeViewer()
      patchDraft({
        kind: job.kind,
        prompt: params.prompt || asset.prompt || '',
        workflowId: job.workflow_id || '',
        sizeKey: findPresetKey(params.width ?? asset.width, params.height ?? asset.height, presets),
        count: 1,
        steps: params.steps != null ? String(params.steps) : '',
        cfg: params.cfg != null ? String(params.cfg) : '',
        seed: params.seed != null ? String(params.seed) : '',
        loras: Array.isArray(params.loras) ? params.loras.map((l) => ({ name: l.name, weight: l.weight })) : [],
        frames: params.frames ?? 97,
        shift: params.shift ?? '7/3',
        audio: params.audio ?? 'generate',
        inputAsset,
      })
      toast.show('已填入原参数与种子')
      requestAnimationFrame(() => promptRef.current?.focus?.())
    }, [options, assets, imagePickerAssets, call, closeViewer, patchDraft, toast])

    const handleRevealAsset = useCallback(async (asset) => {
      setViewerActing('reveal')
      try {
        await call('assets/reveal', { id: asset.id })
      } catch (err) {
        toast.show(err.message || '无法打开文件位置', { tone: 'error' })
      } finally {
        setViewerActing('')
      }
    }, [call, toast])

    const handleRestoreAsset = useCallback(async (asset) => {
      setViewerActing('restore')
      try {
        await call('assets/restore', { id: asset.id })
        if (viewerAsset?.id === asset.id) closeViewer()
        toast.show('已恢复成品')
        void loadAssets({ cursor: null, append: false, kind: kindFilter, q: debouncedQuery, trash: isTrash })
      } catch (err) {
        toast.show(err.message || '恢复成品失败', { tone: 'error' })
      } finally {
        setViewerActing('')
      }
    }, [call, viewerAsset?.id, closeViewer, toast, loadAssets, kindFilter, debouncedQuery, isTrash])

    const handleDeleteAsset = useCallback(async (asset) => {
      setViewerActing('delete')
      try {
        await call('assets/delete', { id: asset.id })
        if (viewerAsset?.id === asset.id) closeViewer()
        setAssets((prev) => prev.filter((a) => a.id !== asset.id))
        setImagePickerAssets((prev) => prev.filter((a) => a.id !== asset.id))
        if (draft.inputAsset?.id === asset.id) patchDraft({ inputAsset: null })
        toast.show('已移入回收站', {
          undo: () => void handleRestoreAsset(asset),
          undoLabel: '撤销',
        })
      } catch (err) {
        toast.show(err.message || '删除成品失败', { tone: 'error' })
      } finally {
        setViewerActing('')
      }
    }, [call, viewerAsset?.id, closeViewer, draft.inputAsset?.id, patchDraft, toast, handleRestoreAsset])

    const handleCopyPrompt = useCallback(async (text) => {
      try {
        if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text)
        toast.show('已复制提示词')
      } catch {
        toast.show('复制失败', { tone: 'error' })
      }
    }, [toast])

    const handleJumpToAssetId = useCallback(async (assetId) => {
      const existing = assets.find((a) => a.id === assetId)
      if (existing) {
        setViewerAsset(existing)
        return
      }
      try {
        const res = await call('assets/get', { id: assetId, include_deleted: true })
        if (res?.asset) {
          setViewerAsset(res.asset)
          setViewerDetail(res)
        }
      } catch {
        toast.show('找不到来源首帧图片')
      }
    }, [assets, call, toast])

    // Viewer navigation index
    const viewerIndex = viewerAsset ? assets.findIndex((a) => a.id === viewerAsset.id) : -1
    const hasPrev = viewerIndex > 0
    const hasNext = viewerIndex >= 0 && viewerIndex < assets.length - 1
    const stepViewer = useCallback((delta) => {
      if (viewerIndex < 0) return
      const target = assets[viewerIndex + delta]
      if (target) setViewerAsset(target)
    }, [viewerIndex, assets])

    // Layered Esc & keyboard shortcuts (DESIGN.md §9, KB-168)
    function onKeyDown(event) {
      if (event.defaultPrevented || event.nativeEvent?.isComposing) return
      const typing = /^(INPUT|TEXTAREA)$/.test(event.target?.tagName || '')
      if (event.key === 'Escape') {
        if (viewerAsset) {
          event.preventDefault()
          closeViewer()
          return
        }
        if (typing) {
          event.target.blur()
          event.preventDefault()
          return
        }
        if (manualChecklist && doctor?.ok) {
          event.preventDefault()
          setManualChecklist(false)
          return
        }
        if (isTrash) {
          event.preventDefault()
          setIsTrash(false)
        }
        return
      }
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return
      if (viewerAsset) {
        if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
          if (hasPrev) { event.preventDefault(); stepViewer(-1) }
        } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
          if (hasNext) { event.preventDefault(); stepViewer(1) }
        }
        return
      }
      if (event.key === '/' && galleryReady && !showChecklist) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }

    return h('main', {
      ref: setRoot,
      className: 'vora-win-aigc',
      tabIndex: -1,
      'data-app-autofocus': true,
      'aria-label': '本地 AI 创作',
      onKeyDown,
    },
    h(Tooltip.Provider, { delayDuration: 150, skipDelayDuration: 500 },
      h(PortalContainer.Provider, { value: root },
        h(Tabs.Root, {
          className: 'wa-frame',
          value: isTrash ? 'all' : kindFilter,
          onValueChange: (val) => { setIsTrash(false); setKindFilter(val) },
        },
        h('header', { className: 'wa-bar', 'data-window-drag': true, 'data-vora-band': true },
          h('h1', { className: 'wa-title', 'data-vora-band-title': true }, '本地 AI 创作'),
          galleryReady && !showChecklist
            ? h(React.Fragment, null,
              h(Tabs.List, { className: 'wa-tabs', 'aria-label': '成品筛选', 'data-vora-band-tabs': true },
                FILTER_TABS.map(([val, label]) => h(Tabs.Trigger, { key: val, value: val }, label))),
              h('span', { className: 'wa-spacer' }),
              h('div', { className: 'wa-bar-tools' },
                h('div', { className: 'wa-search' },
                  h('span', { className: 'wa-search-icon' }, h(SearchIcon)),
                  h('input', {
                    ref: searchRef,
                    className: 'wa-search-input',
                    type: 'search',
                    value: searchInput,
                    placeholder: '搜索提示词',
                    'aria-label': '搜索提示词',
                    onChange: (e) => setSearchInput(e.target.value),
                  }),
                  searchInput
                    ? h('button', {
                      type: 'button',
                      className: 'wa-search-clear',
                      'aria-label': '清除搜索',
                      onClick: () => setSearchInput(''),
                    }, h(CloseIcon, { size: 12 }))
                    : null),
                h(IconButton, {
                  label: isTrash ? '返回成品画廊' : '回收站',
                  size: 'sm',
                  'aria-pressed': isTrash,
                  onClick: () => setIsTrash((v) => !v),
                }, h(TrashIcon, { size: 16 })),
                h(EnvCapsule, {
                  status,
                  activeJobsCount,
                  pausing,
                  releasingId,
                  checking: checkingDoctor,
                  onTogglePause: handleTogglePause,
                  onReleaseEngine: handleReleaseEngine,
                  onRunDoctor: () => void runDoctorCheck(undefined, { autoEnter: false }),
                  onShowChecklist: () => setManualChecklist(true),
                  onOpenSettings: () => setSettingsOpen(true),
                })))
            : h('span', { className: 'wa-spacer' })),

        h('div', { className: 'wa-stage', 'data-vora-stage-panel': true },
          !booted
            ? h('div', { className: 'wa-center-view', 'aria-busy': true },
              h('div', { className: 'wa-empty' },
                h('p', { className: 'wa-empty-text' }, '正在连接本地生成环境')))
            : unsupported
              ? h(PlatformIntroView)
              : showChecklist
                ? h(ChecklistView, {
                  doctor,
                  checking: checkingDoctor,
                  error: doctorError,
                  onRecheck: () => void runDoctorCheck(),
                  onOpenSettings: () => setSettingsOpen(true),
                  canEnterGallery: Boolean(doctor?.ok),
                  onEnterGallery: () => setManualChecklist(false),
                })
                : h(React.Fragment, null,
                pageError
                  ? h('div', { className: 'wa-alert-strip' },
                    h(PanelAlert, {
                      message: pageError.message || '加载成品失败',
                      actionLabel: '重试',
                      onAction: () => void loadAssets({ cursor: null, append: false }),
                      onDismiss: () => setPageError(null),
                    }))
                  : null,
                isTrash
                  ? h('div', { className: 'wa-trash-banner' },
                    h('span', null, '回收站：已删除的成品可随时恢复'),
                    h(Button, { variant: 'quiet', size: 'sm', onClick: () => setIsTrash(false) }, '返回全部'))
                  : null,
                h(Gallery, {
                  jobs: visibleJobs,
                  assets,
                  loading: loadingAssets && assets.length === 0,
                  loadingMore,
                  hasMore: Boolean(nextCursor),
                  isTrash,
                  kindFilter,
                  query: debouncedQuery,
                  busyJobId,
                  onCancelJob: handleCancelJob,
                  onRetryJob: handleRetryJob,
                  onDismissJob: handleDismissJob,
                  onOpenAsset: openAsset,
                  onUseForVideo: handleUseForVideo,
                  onDeleteAsset: handleDeleteAsset,
                  onRestoreAsset: handleRestoreAsset,
                  onLoadMore: () => void loadAssets({ cursor: nextCursor, append: true }),
                  onClearFilters: () => { setKindFilter('all'); setSearchInput('') },
                }),
                !isTrash
                  ? h(Composer, {
                    draft,
                    onPatch: patchDraft,
                    options,
                    capabilities: doctor?.capabilities,
                    imageAssets: imagePickerAssets,
                    submitting,
                    importing,
                    promptRef,
                    onImportImage: handleImportImage,
                    onSubmit: handleSubmitJob,
                    onOpenChecklist: () => setManualChecklist(true),
                  })
                  : null),

          viewerAsset
            ? h(AssetViewer, {
              asset: viewerAsset,
              detail: viewerDetail,
              loadingDetail,
              isTrash,
              workflows: options?.workflows ?? [],
              hasPrev,
              hasNext,
              acting: viewerActing,
              onPrev: () => stepViewer(-1),
              onNext: () => stepViewer(1),
              onClose: closeViewer,
              onRerunNewSeed: handleRerunNewSeed,
              onUseSameParams: handleUseSameParams,
              onUseForVideo: handleUseForVideo,
              onReveal: handleRevealAsset,
              onDelete: handleDeleteAsset,
              onRestore: handleRestoreAsset,
              onCopyPrompt: handleCopyPrompt,
              onJumpToAssetId: handleJumpToAssetId,
            })
            : null,

          h(SettingsDialog, {
            open: settingsOpen,
            onOpenChange: setSettingsOpen,
            call,
            onSaved: () => {
              toast.show('设置已保存')
              void runDoctorCheck(undefined, { autoEnter: false })
            },
          }),

          h(Toast, { toast }))))))
  }
}
