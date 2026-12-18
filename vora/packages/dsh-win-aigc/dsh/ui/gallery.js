// Single main gallery: live job placeholder cards (true aspect ratio) + justified asset rows,
// hover video preview (U-110), empty states, and cursor pagination.
import * as React from 'react'
import { Button, DecodedImage, getSharedMuted, setSharedMuted } from './controls.js'
import {
  AlertIcon,
  CloseIcon,
  PauseGlyph,
  PlayGlyph,
  RetryIcon,
  SpinnerIcon,
  TrashIcon,
  VideoIcon,
  VolumeOffGlyph,
  VolumeOnGlyph,
} from './icons.js'
import { computeJustifiedRows, formatDuration, mediaUrl } from './model.js'

const h = React.createElement
const { useEffect, useMemo, useRef, useState } = React

function LiveJobCard({ job, width, height, busyId, onCancel, onRetry, onDismissFailed }) {
  const status = job.status
  const pct = Math.max(0, Math.min(100, Math.round(Number(job.progress) || 0)))
  const params = job.params || {}
  const dims = params.width && params.height ? `${params.width}×${params.height}` : ''
  const isRunning = status === 'running'
  const isQueued = status === 'queued'
  const isFailed = status === 'failed'
  const isBusy = busyId === job.id

  const statusText = isRunning
    ? (job.kind === 'video' ? '视频生成中' : '图片生成中')
    : isQueued
      ? '排队中'
      : '生成失败'

  return h('article', {
    className: 'wa-card wa-card-job',
    'data-job-id': job.id,
    'data-status': status,
    'data-vora-orbit': isRunning ? 'on' : undefined,
    style: { width: `${Math.round(width)}px`, height: `${Math.round(height)}px` },
    'aria-label': `${statusText}：${params.prompt || ''}`,
  },
  h('div', { className: 'wa-job-head' },
    h('span', { className: 'wa-job-state', 'data-status': status },
      isRunning ? h(SpinnerIcon, { className: 'wa-spin', size: 15 }) : null,
      isFailed ? h(AlertIcon, { size: 15 }) : null,
      h('span', null, statusText)),
    isRunning && pct > 0 ? h('span', { className: 'wa-job-pct' }, `${pct}%`) : null),

  h('div', { className: 'wa-job-center' },
    isRunning || isQueued
      ? h('div', {
        className: 'wa-meter',
        'data-indeterminate': isRunning && pct <= 0 ? 'true' : undefined,
        role: 'progressbar',
        'aria-label': `${statusText}进度`,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': isRunning && pct > 0 ? pct : undefined,
      }, h('i', { style: isRunning && pct > 0 ? { width: `${pct}%` } : undefined }))
      : null,
    isQueued && job.queue_reason
      ? h('p', { className: 'wa-job-reason' }, job.queue_reason)
      : null,
    isFailed
      ? h('p', { className: 'wa-job-error' }, job.error_detail || '生成未完成，请重试')
      : null,
    params.prompt
      ? h('p', { className: 'wa-job-prompt' }, params.prompt)
      : null),

  h('div', { className: 'wa-job-foot' },
    h('span', { className: 'wa-job-meta' }, dims || job.workflow_id || ''),
    h('div', { className: 'wa-job-actions' },
      isRunning || isQueued
        ? h(Button, { variant: 'quiet', size: 'sm', busy: isBusy, onClick: () => onCancel(job) }, '取消')
        : null,
      isFailed
        ? h(React.Fragment, null,
          h(Button, { variant: 'secondary', size: 'sm', busy: isBusy, onClick: () => onRetry(job) },
            h(RetryIcon, { size: 13 }), '重试'),
          h(Button, { variant: 'quiet', size: 'sm', onClick: () => onDismissFailed(job.id) },
            h(CloseIcon, { size: 13 })))
        : null)))
}

function AssetCard({ asset, width, height, isTrash, onOpen, onUseForVideo, onDelete, onRestore }) {
  const isVideo = asset.kind === 'video'
  const thumbSrc = mediaUrl(asset.id, asset.has_thumb ? 'thumb' : 'file', { includeDeleted: isTrash })
  const videoSrc = isVideo ? mediaUrl(asset.id, 'file', { includeDeleted: isTrash }) : ''
  const [hovered, setHovered] = useState(false)
  const [paused, setPaused] = useState(false)
  const [muted, setMuted] = useState(getSharedMuted)
  const [still, setStill] = useState(false)
  const videoRef = useRef(null)
  const idleRef = useRef(null)

  useEffect(() => () => clearTimeout(idleRef.current), [])

  const wake = () => {
    setStill(false)
    clearTimeout(idleRef.current)
    idleRef.current = setTimeout(() => setStill(true), 2000)
  }

  const onEnter = () => {
    setHovered(true)
    setPaused(false)
    setMuted(getSharedMuted())
    if (isVideo) wake()
  }

  const onLeave = () => {
    setHovered(false)
    setPaused(false)
    setStill(false)
    clearTimeout(idleRef.current)
    const node = videoRef.current
    if (node) {
      try { node.pause(); node.currentTime = 0 } catch {}
    }
  }

  const togglePlay = (e) => {
    e.stopPropagation()
    const node = videoRef.current
    if (!node) return
    if (node.paused) {
      setPaused(false)
      void node.play?.().catch(() => {})
    } else {
      setPaused(true)
      node.pause?.()
    }
  }

  const toggleMute = (e) => {
    e.stopPropagation()
    const next = !muted
    setMuted(next)
    setSharedMuted(next)
  }

  return h('article', {
    className: 'wa-card wa-card-asset',
    'data-asset-id': asset.id,
    'data-kind': asset.kind,
    style: { width: `${Math.round(width)}px`, height: `${Math.round(height)}px` },
    onPointerEnter: onEnter,
    onPointerLeave: onLeave,
    onPointerMove: isVideo && hovered ? wake : undefined,
  },
  h('button', {
    type: 'button',
    className: 'wa-card-hit',
    'aria-label': `${isVideo ? '查看视频' : '查看图片'}${asset.prompt ? `：${asset.prompt.slice(0, 48)}` : ''}`,
    onClick: () => onOpen(asset),
  },
  h('div', { className: 'wa-card-media' },
    h(DecodedImage, { src: thumbSrc, alt: asset.prompt || (isVideo ? '生成的视频封面' : '生成的图片') }),
    isVideo && hovered
      ? h('video', {
        ref: videoRef,
        className: 'wa-card-video-preview',
        src: videoSrc,
        autoPlay: !paused,
        loop: true,
        muted,
        playsInline: true,
        preload: 'metadata',
      })
      : null),
  !isVideo && asset.prompt
    ? h('div', { className: 'wa-card-caption' },
      h('span', { className: 'wa-card-caption-text' }, asset.prompt))
    : null),

  // U-109: Top-edge badges & quick actions
  h('div', { className: 'wa-card-top-badges' },
    isVideo
      ? h('span', { className: 'wa-card-badge' },
        h(VideoIcon, { size: 12 }),
        asset.duration_ms ? formatDuration(asset.duration_ms) : '视频')
      : asset.origin === 'imported'
        ? h('span', { className: 'wa-card-badge' }, '导入')
        : null,
    h('div', { className: 'wa-card-hover-actions' },
      !isTrash && !isVideo
        ? h('button', {
          type: 'button',
          className: 'wa-card-pill-btn',
          onClick: (e) => { e.stopPropagation(); onUseForVideo(asset) },
        }, h(VideoIcon, { size: 13 }), '生成视频')
        : null,
      isTrash
        ? h('button', {
          type: 'button',
          className: 'wa-card-pill-btn',
          onClick: (e) => { e.stopPropagation(); onRestore(asset) },
        }, '恢复')
        : h('button', {
          type: 'button',
          className: 'wa-card-pill-btn',
          'aria-label': '移入回收站',
          onClick: (e) => { e.stopPropagation(); onDelete(asset) },
        }, h(TrashIcon, { size: 13 })))),

  // U-110: Video card bottom-right hover pause/mute circles
  isVideo && hovered
    ? h('div', { className: 'wa-card-video-controls', 'data-still': still ? 'true' : undefined },
      h('button', {
        type: 'button',
        className: 'wa-card-circle-btn',
        'aria-label': paused ? '播放预览' : '暂停预览',
        onClick: togglePlay,
      }, paused ? h(PlayGlyph, { size: 13 }) : h(PauseGlyph, { size: 13 })),
      h('button', {
        type: 'button',
        className: 'wa-card-circle-btn',
        'aria-label': muted ? '打开声音' : '静音',
        onClick: toggleMute,
      }, muted ? h(VolumeOffGlyph, { size: 13 }) : h(VolumeOnGlyph, { size: 13 })))
    : null)
}

export function Gallery({
  jobs,
  assets,
  loading,
  loadingMore,
  hasMore,
  isTrash,
  kindFilter,
  query,
  busyJobId,
  onCancelJob,
  onRetryJob,
  onDismissJob,
  onOpenAsset,
  onUseForVideo,
  onDeleteAsset,
  onRestoreAsset,
  onLoadMore,
  onClearFilters,
}) {
  const scrollRef = useRef(null)
  const [innerWidth, setInnerWidth] = useState(960)

  useEffect(() => {
    const node = scrollRef.current
    if (!node) return undefined
    const measure = () => {
      const rect = node.getBoundingClientRect()
      const style = typeof getComputedStyle === 'function' ? getComputedStyle(node) : null
      const padL = parseFloat(style?.paddingLeft || '20') || 20
      const padR = parseFloat(style?.paddingRight || '20') || 20
      const w = Math.max(240, rect.width - padL - padR)
      if (rect.width > 0) setInnerWidth(w)
    }
    measure()
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure)
      obs.observe(node)
      return () => obs.disconnect()
    }
    return undefined
  }, [])

  // Merge visible live jobs (at front, not shown in Trash) + gallery assets into one unified stream.
  const entries = useMemo(() => {
    const list = []
    if (!isTrash && !query) {
      for (const job of jobs) {
        if (kindFilter && kindFilter !== 'all' && job.kind !== kindFilter) continue
        list.push({ type: 'job', id: `job:${job.id}`, job, width: job.params?.width, height: job.params?.height })
      }
    }
    for (const asset of assets) {
      list.push({ type: 'asset', id: `asset:${asset.id}`, asset, width: asset.width, height: asset.height })
    }
    return list
  }, [jobs, assets, isTrash, kindFilter, query])

  const rows = useMemo(
    () => computeJustifiedRows(entries, innerWidth, { targetHeight: 256, maxRowHeight: 320, gap: 12 }),
    [entries, innerWidth],
  )

  const hasFilters = Boolean(query || (kindFilter && kindFilter !== 'all'))

  return h('div', {
    ref: scrollRef,
    className: 'wa-gallery-scroll',
    'data-no-composer': isTrash ? 'true' : undefined,
    'aria-busy': loading || undefined,
  },
  entries.length > 0
    ? h(React.Fragment, null,
      h('div', { className: 'wa-gallery-rows', role: 'list', 'aria-label': isTrash ? '回收站成品' : '本地生成画廊' },
        rows.map((row, rIdx) => h('div', { key: rIdx, className: 'wa-gallery-row', role: 'listitem' },
          row.cards.map(({ item, width, height }) =>
            item.type === 'job'
              ? h(LiveJobCard, {
                key: item.id,
                job: item.job,
                width,
                height,
                busyId: busyJobId,
                onCancel: onCancelJob,
                onRetry: onRetryJob,
                onDismissFailed: onDismissJob,
              })
              : h(AssetCard, {
                key: item.id,
                asset: item.asset,
                width,
                height,
                isTrash,
                onOpen: onOpenAsset,
                onUseForVideo,
                onDelete: onDeleteAsset,
                onRestore: onRestoreAsset,
              }))))),
      hasMore
        ? h('div', { className: 'wa-load-more' },
          h(Button, { variant: 'secondary', size: 'md', busy: loadingMore, onClick: onLoadMore }, '加载更多'))
        : null)
    : loading
      ? h('div', { className: 'wa-empty' }, h(SpinnerIcon, { className: 'wa-spin', size: 22 }))
      : h('div', { className: 'wa-empty' },
        h('p', { className: 'wa-empty-text' },
          isTrash
            ? '回收站里还没有已删除的成品'
            : hasFilters
              ? '没有符合当前筛选或搜索条件的成品'
              : '还没有成品，在下方输入提示词开始生成'),
        !isTrash && hasFilters
          ? h(Button, { variant: 'secondary', size: 'sm', onClick: onClearFilters }, '清除筛选')
          : null))
}
