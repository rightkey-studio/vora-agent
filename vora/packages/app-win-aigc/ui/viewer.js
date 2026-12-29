// In-stage Asset Viewer (Lightbox + right parameter/action sidebar).
// Does not trap focus across the whole app window so companion conversation stays accessible (KB-018 / KB-305).
// Clicking the outer scrim closes the viewer (DESIGN.md §6.8).
import * as React from 'react'
import { Button, ClippedText, DecodedImage, IconButton, VideoPlayer } from './controls.js'
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CopyIcon,
  FolderIcon,
  RetryIcon,
  TrashIcon,
  VideoIcon,
} from './icons.js'
import { formatDuration, formatElapsed, formatTime, mediaUrl } from './model.js'

const h = React.createElement
const { useEffect, useState } = React

export function AssetViewer({
  asset,
  detail,
  loadingDetail,
  isTrash,
  workflows,
  hasPrev,
  hasNext,
  acting,
  onPrev,
  onNext,
  onClose,
  onRerunNewSeed,
  onUseSameParams,
  onUseForVideo,
  onReveal,
  onDelete,
  onRestore,
  onCopyPrompt,
  onJumpToAssetId,
}) {
  const [promptOpen, setPromptOpen] = useState(true)
  const viewerRef = React.useRef(null)

  useEffect(() => {
    viewerRef.current?.focus?.({ preventScroll: true })
  }, [asset.id])

  const currentAsset = detail?.asset?.id === asset.id ? detail.asset : asset
  const job = detail?.asset?.id === asset.id ? detail.job : null
  const params = job?.params || {}
  const isVideo = currentAsset.kind === 'video'
  const fileUrl = mediaUrl(currentAsset.id, 'file', { includeDeleted: isTrash })
  const thumbUrl = mediaUrl(currentAsset.id, currentAsset.has_thumb ? 'thumb' : 'file', { includeDeleted: isTrash })
  const workflowId = job?.workflow_id || currentAsset.workflow_id || ''
  const workflowName = workflows?.find((w) => w.id === workflowId)?.name || workflowId
  const promptText = job?.prompt || currentAsset.prompt || ''
  const elapsed = formatElapsed(job?.started_at, job?.finished_at)
  const loras = Array.isArray(params.loras) ? params.loras : []
  const inputAssetId = job?.inputs?.frame || currentAsset.inputs?.frame || null

  // U-030: Compact multi-column spec cells (omit empty values).
  const specs = []
  if (workflowName) specs.push({ label: '工作流', value: workflowName, full: true })
  if (currentAsset.width && currentAsset.height) {
    specs.push({ label: '尺寸', value: `${currentAsset.width}×${currentAsset.height}` })
  }
  if (isVideo && currentAsset.duration_ms) {
    specs.push({ label: '时长', value: formatDuration(currentAsset.duration_ms) })
  }
  if (params.steps !== undefined && params.steps !== null) {
    specs.push({ label: '步数', value: String(params.steps) })
  }
  if (params.cfg !== undefined && params.cfg !== null) {
    specs.push({ label: 'CFG', value: String(params.cfg) })
  }
  if (params.frames !== undefined && params.frames !== null) {
    specs.push({ label: '帧数', value: `${params.frames}` })
  }
  if (params.shift) {
    specs.push({ label: 'Shift', value: String(params.shift) })
  }
  if (isVideo && typeof params.audio === 'boolean') {
    specs.push({ label: '音频', value: !params.audio ? '静音' : '内置音频' })
  }
  if (params.seed !== undefined && params.seed !== null) {
    specs.push({ label: '种子', value: String(params.seed) })
  }
  if (elapsed) {
    specs.push({ label: '耗时', value: elapsed })
  }

  return h('div', {
    className: 'wa-viewer-scrim',
    onMouseDown: (e) => { if (e.target === e.currentTarget) onClose() },
  },
  h('section', {
    ref: viewerRef,
    className: 'wa-viewer',
    tabIndex: -1,
    'aria-label': isVideo ? '视频查看器' : '图片查看器',
    'data-asset-id': currentAsset.id,
  },
  h('div', { className: 'wa-viewer-media' },
    isVideo
      ? h(VideoPlayer, { key: currentAsset.id, src: fileUrl, poster: thumbUrl, title: promptText || '生成的视频' })
      : h(DecodedImage, { key: currentAsset.id, src: fileUrl, alt: promptText || '生成的图片' }),
    hasPrev
      ? h('button', {
        type: 'button',
        className: 'wa-viewer-nav wa-viewer-prev',
        'aria-label': '上一个成品',
        onClick: onPrev,
      }, h(ChevronLeftIcon, { size: 18 }))
      : null,
    hasNext
      ? h('button', {
        type: 'button',
        className: 'wa-viewer-nav wa-viewer-next',
        'aria-label': '下一个成品',
        onClick: onNext,
      }, h(ChevronRightIcon, { size: 18 }))
      : null),

  h('aside', { className: 'wa-viewer-side', 'aria-label': '成品参数与操作' },
    h('div', { className: 'wa-viewer-head' },
      h('div', { className: 'wa-viewer-head-meta' },
        h('span', { className: 'wa-viewer-kind' },
          isVideo ? '视频成品' : currentAsset.origin === 'imported' ? '导入图片' : '图片成品'),
        currentAsset.created_at
          ? h('span', { className: 'wa-viewer-time' }, formatTime(currentAsset.created_at))
          : null),
      h(IconButton, { label: '关闭查看器', keys: 'Esc', size: 'sm', onClick: onClose }, h(CloseIcon))),

    h('div', { className: 'wa-viewer-scroll', 'aria-busy': loadingDetail || undefined },
      specs.length
        ? h('div', { className: 'wa-spec-grid', 'aria-label': '生成参数' },
          specs.map((spec, idx) => h('div', {
            key: idx,
            className: 'wa-spec-cell',
            'data-span': spec.full ? 'full' : undefined,
          },
          h('span', { className: 'wa-spec-label' }, spec.label),
          h(ClippedText, { className: 'wa-spec-value', text: spec.value }))))
        : null,

      loras.length
        ? h('div', { className: 'wa-field' },
          h('span', { className: 'wa-field-label' }, 'LoRA'),
          h('div', { className: 'wa-tags' },
            loras.map((item, idx) => h('span', { key: idx, className: 'wa-tag' }, `${item.name} × ${item.weight}`))))
        : null,

      inputAssetId
        ? h('div', { className: 'wa-field' },
          h('span', { className: 'wa-field-label' }, '来源首帧'),
          h('button', {
            type: 'button',
            className: 'wa-source-frame',
            onClick: () => onJumpToAssetId?.(inputAssetId),
          },
          h('div', { className: 'wa-frame-thumb' },
            h(DecodedImage, { src: mediaUrl(inputAssetId, 'thumb'), alt: '首帧缩略图' })),
          h('div', { className: 'wa-frame-info' },
            h('span', { className: 'wa-frame-title' }, '查看首帧图片'),
            h('span', { className: 'wa-frame-sub' }, inputAssetId))))
        : null,

      promptText
        ? h('div', { className: 'wa-prompt-section' },
          h('button', {
            type: 'button',
            className: 'wa-prompt-toggle',
            'aria-expanded': promptOpen,
            onClick: () => setPromptOpen((v) => !v),
          },
          h('span', null, promptOpen ? '收起提示词' : '显示提示词'),
          h(ChevronDownIcon, {
            className: 'wa-chevron',
            style: promptOpen ? { transform: 'rotate(180deg)' } : undefined,
          })),
          promptOpen
            ? h(React.Fragment, null,
              h('p', { className: 'wa-prompt-text' }, promptText),
              h('div', { className: 'wa-env-actions' },
                h(Button, { variant: 'quiet', size: 'sm', onClick: () => onCopyPrompt(promptText) },
                  h(CopyIcon, { size: 13 }), '复制提示词')))
            : null)
        : null),

    h('div', { className: 'wa-viewer-foot' },
      isTrash
        ? h('div', { className: 'wa-viewer-actions' },
          h(Button, { variant: 'primary', size: 'md', busy: acting === 'restore', onClick: () => onRestore(currentAsset) },
            '恢复成品'))
        : h(React.Fragment, null,
          job
            ? h('div', { className: 'wa-viewer-actions' },
              h(Button, {
                variant: 'primary',
                size: 'md',
                busy: acting === 'rerun',
                onClick: () => onRerunNewSeed(currentAsset, job),
              }, h(RetryIcon, { size: 15 }), '再来一次'),
              h(Button, {
                variant: 'secondary',
                size: 'md',
                onClick: () => onUseSameParams(currentAsset, job),
              }, '用同样参数'))
            : null,
          h('div', { className: 'wa-viewer-actions' },
            !isVideo
              ? h(Button, {
                variant: 'secondary',
                size: 'sm',
                onClick: () => onUseForVideo(currentAsset),
              }, h(VideoIcon, { size: 14 }), '生成视频')
              : null,
            h(Button, {
              variant: 'secondary',
              size: 'sm',
              busy: acting === 'reveal',
              onClick: () => onReveal(currentAsset),
            }, h(FolderIcon, { size: 14 }), '打开文件位置'),
            h(Button, {
              variant: 'danger',
              size: 'sm',
              busy: acting === 'delete',
              onClick: () => onDelete(currentAsset),
            }, h(TrashIcon, { size: 14 }), '删除')))))))
}
