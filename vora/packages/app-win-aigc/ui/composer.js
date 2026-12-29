// Bottom floating prompt composer: image/video mode switch, workflow/size/count selects,
// video first-frame picker + drag/drop/paste import, and More Params popover (LoRA/steps/CFG/seed/frames/audio).
import * as React from 'react'
import { Popover } from 'radix-ui'
import {
  Button,
  DecodedImage,
  FieldErrorBubble,
  IconButton,
  ToggleSwitch,
  WinAigcSelect,
  usePortalContainer,
} from './controls.js'
import {
  CloseIcon,
  ImageIcon,
  PlusIcon,
  SlidersIcon,
  TrashIcon,
  UploadIcon,
  VideoIcon,
} from './icons.js'
import {
  findPresetKey,
  mediaUrl,
  readImageFileForImport,
  sizePresetsForWorkflow,
} from './model.js'

const h = React.createElement
const { useEffect, useMemo, useRef, useState } = React

const COUNT_OPTIONS = Array.from({ length: 8 }, (_, idx) => ({
  value: String(idx + 1),
  label: `${idx + 1} 张`,
}))

function FirstFramePicker({ imageAssets, selectedId, onPick, disabled }) {
  const container = usePortalContainer()
  const [open, setOpen] = useState(false)
  return h(Popover.Root, { open, onOpenChange: setOpen },
    h(Popover.Trigger, { asChild: true },
      h(Button, { variant: 'secondary', size: 'sm', disabled },
        h(ImageIcon, { size: 14 }), '从成品选')),
    h(Popover.Portal, { container },
      h(Popover.Content, {
        className: 'wa-menu wa-popover-panel wa-picker-popover',
        side: 'top',
        align: 'start',
        sideOffset: 8,
        collisionPadding: 12,
        'aria-label': '选择成品作为视频首帧',
      },
      h('div', { className: 'wa-pop-head' },
        h('h3', { className: 'wa-pop-title' }, '选择首帧图片')),
      imageAssets.length
        ? h('div', { className: 'wa-picker-grid' },
          imageAssets.slice(0, 24).map((asset) => h('button', {
            key: asset.id,
            type: 'button',
            className: 'wa-picker-item',
            'aria-pressed': selectedId === asset.id,
            'aria-label': asset.prompt ? `选择 ${asset.prompt.slice(0, 24)}` : `选择图片 ${asset.id}`,
            onClick: () => { onPick(asset); setOpen(false) },
          }, h(DecodedImage, { src: mediaUrl(asset.id, asset.has_thumb ? 'thumb' : 'file'), alt: asset.prompt || '' }))))
        : h('p', { className: 'wa-empty-note' }, '还没有可用图片，先生成图片或从本机导入一张。'))))
}

function MoreParamsPopover({
  kind,
  workflow,
  availableLoras,
  draft,
  onPatch,
}) {
  const container = usePortalContainer()
  const [open, setOpen] = useState(false)
  const limits = Object.fromEntries((workflow?.params ?? []).map(item => [item.key, item]))
  const maxLoras = limits.loras?.max ?? 4
  const framesChoices = limits.frames?.options.map(([value]) => Number(value)) ?? [97, 121]

  const hasCustom = kind === 'image'
    ? Boolean(draft.loras.length || draft.seed.trim() || draft.steps !== '' || draft.cfg !== '')
    : Boolean(draft.seed.trim() || draft.frames !== (Number(limits.frames?.default ?? 97)) || draft.audio !== (limits.audio?.default === false ? 'none' : 'generate') || (draft.shift && draft.shift !== (limits.shift?.default ?? '7/3')))

  const addLora = () => {
    if (!availableLoras.length || draft.loras.length >= maxLoras) return
    const unused = availableLoras.find((name) => !draft.loras.some((item) => item.name === name)) || availableLoras[0]
    onPatch({ loras: [...draft.loras, { name: unused, weight: 1.0 }] })
  }

  const updateLora = (index, patch) => {
    onPatch({
      loras: draft.loras.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    })
  }

  const removeLora = (index) => {
    onPatch({ loras: draft.loras.filter((_, idx) => idx !== index) })
  }

  return h(Popover.Root, { open, onOpenChange: setOpen },
    h(Popover.Trigger, { asChild: true },
      h(Button, { variant: 'quiet', size: 'sm', 'aria-label': '更多参数' },
        h(SlidersIcon, { size: 14 }),
        '更多参数',
        hasCustom ? h('span', { className: 'wa-params-dot', 'aria-hidden': true }) : null)),
    h(Popover.Portal, { container },
      h(Popover.Content, {
        className: 'wa-menu wa-popover-panel wa-params-popover',
        side: 'top',
        align: 'end',
        sideOffset: 8,
        collisionPadding: 12,
        'aria-label': '更多生成参数',
      },
      h('div', { className: 'wa-pop-head' },
        h('h3', { className: 'wa-pop-title' }, '更多参数'),
        hasCustom
          ? h(Button, {
            variant: 'quiet',
            size: 'sm',
            onClick: () => onPatch({
              steps: '',
              cfg: '',
              seed: '',
              loras: [],
              frames: Number(limits.frames?.default ?? 97),
              shift: limits.shift?.default ?? '7/3',
              audio: limits.audio?.default === false ? 'none' : 'generate',
            }),
          }, '恢复默认')
          : null),

      kind === 'image'
        ? h(React.Fragment, null,
          h('div', { className: 'wa-form-grid' },
            h('label', { className: 'wa-field' },
              h('span', { className: 'wa-field-label' }, `步数 (${limits.steps?.min ?? 1}–${limits.steps?.max ?? 50})`),
              h('input', {
                className: 'wa-input',
                type: 'text',
                inputMode: 'numeric',
                value: draft.steps,
                placeholder: String(limits.steps?.default ?? 8),
                'aria-label': '步数',
                onChange: (e) => onPatch({ steps: e.target.value.replace(/[^\d]/g, '') }),
              })),
            h('label', { className: 'wa-field' },
              h('span', { className: 'wa-field-label' }, '引导强度 (CFG)'),
              h('input', {
                className: 'wa-input',
                type: 'text',
                inputMode: 'decimal',
                value: draft.cfg,
                placeholder: String(limits.cfg?.default ?? 1.0),
                'aria-label': 'CFG',
                onChange: (e) => onPatch({ cfg: e.target.value.replace(/[^\d.]/g, '') }),
              }))),

          h('label', { className: 'wa-field' },
            h('span', { className: 'wa-field-label' }, '随机种子'),
            h('input', {
              className: 'wa-input',
              type: 'text',
              inputMode: 'numeric',
              value: draft.seed,
              placeholder: '留空每次随机',
              'aria-label': '随机种子',
              onChange: (e) => onPatch({ seed: e.target.value.replace(/[^\d]/g, '') }),
            })),

          h('div', { className: 'wa-pop-sep' }),

          h('div', { className: 'wa-field' },
            h('div', { className: 'wa-pop-head' },
              h('span', { className: 'wa-field-label' }, `LoRA (${draft.loras.length}/${maxLoras})`),
              h(Button, {
                variant: 'quiet',
                size: 'sm',
                disabled: !availableLoras.length || draft.loras.length >= maxLoras,
                onClick: addLora,
              }, h(PlusIcon, { size: 13 }), '添加')),
            draft.loras.length
              ? h('div', { className: 'wa-lora-list' },
                draft.loras.map((item, idx) => h('div', { key: idx, className: 'wa-lora-row' },
                  h(WinAigcSelect, {
                    label: `第 ${idx + 1} 个 LoRA`,
                    className: 'wa-lora-select',
                    value: item.name,
                    options: availableLoras.map((name) => ({ value: name, label: name })),
                    onValueChange: (name) => updateLora(idx, { name }),
                  }),
                  h('input', {
                    className: 'wa-input wa-lora-weight',
                    type: 'text',
                    inputMode: 'decimal',
                    value: item.weight,
                    'aria-label': `第 ${idx + 1} 个 LoRA 权重`,
                    onChange: (e) => updateLora(idx, { weight: e.target.value.replace(/[^\d.-]/g, '') }),
                  }),
                  h(IconButton, {
                    label: '移除此 LoRA',
                    size: 'xs',
                    onClick: () => removeLora(idx),
                  }, h(TrashIcon, { size: 14 })))))
              : h('p', { className: 'wa-empty-note' },
                availableLoras.length ? '点击「添加」叠加本机 ComfyUI 的 LoRA 权重' : '当前引擎没有检测到可用 LoRA 文件')))
        : h(React.Fragment, null,
          h('div', { className: 'wa-form-grid' },
            h('div', { className: 'wa-field' },
              h('span', { className: 'wa-field-label' }, '视频帧数'),
              h(WinAigcSelect, {
                label: '视频帧数',
                value: String(draft.frames),
                options: framesChoices.map((f) => ({
                  value: String(f),
                  label: `${f} 帧`,
                  note: `约 ${(f / 24).toFixed(1)} 秒`,
                })),
                onValueChange: (val) => onPatch({ frames: Number(val) }),
              })),
            h('label', { className: 'wa-field' },
              h('span', { className: 'wa-field-label' }, 'Shift'),
              h('input', {
                className: 'wa-input',
                type: 'text',
                value: draft.shift,
                placeholder: '7/3',
                'aria-label': 'Shift',
                onChange: (e) => onPatch({ shift: e.target.value }),
              }))),

          h('div', { className: 'wa-pop-row' },
            h('label', { htmlFor: 'wa-audio-switch', className: 'wa-pop-label' }, '生成内置音频'),
            h(ToggleSwitch, {
              id: 'wa-audio-switch',
              label: '生成内置音频',
              checked: draft.audio === 'generate',
              onCheckedChange: (checked) => onPatch({ audio: checked ? 'generate' : 'none' }),
            })),

          h('label', { className: 'wa-field' },
            h('span', { className: 'wa-field-label' }, '随机种子'),
            h('input', {
              className: 'wa-input',
              type: 'text',
              inputMode: 'numeric',
              value: draft.seed,
              placeholder: '留空每次随机',
              'aria-label': '随机种子',
              onChange: (e) => onPatch({ seed: e.target.value.replace(/[^\d]/g, '') }),
            }))))))
}

export function Composer({
  draft,
  onPatch,
  options,
  capabilities,
  imageAssets,
  submitting,
  importing,
  promptRef,
  onImportImage,
  onSubmit,
  onOpenChecklist,
}) {
  const fileInputRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
  const [fieldError, setFieldError] = useState('')

  const workflows = useMemo(() => {
    const all = options?.workflows ?? []
    return all.filter((wf) => !wf.disabled && wf.kind === draft.kind && (wf.kind === 'video' || !wf.inputs?.length))
  }, [options, draft.kind])

  const activeWorkflow = useMemo(() => {
    return workflows.find((wf) => wf.id === draft.workflowId)
      || workflows.find((wf) => wf.default)
      || workflows[0]
      || null
  }, [workflows, draft.workflowId])

  useEffect(() => {
    if (activeWorkflow && activeWorkflow.id !== draft.workflowId) {
      const presets = sizePresetsForWorkflow(activeWorkflow)
      const controls = Object.fromEntries((activeWorkflow.params ?? []).map(item => [item.key, item]))
      onPatch({
        workflowId: activeWorkflow.id,
        sizeKey: presets.find(p => p.ratio === controls.ratio?.default)?.key ?? presets[0].key,
        frames: Number(controls.frames?.default ?? draft.frames),
        shift: controls.shift?.default ?? draft.shift,
        audio: controls.audio?.default === false ? 'none' : 'generate',
      })
    }
  }, [activeWorkflow?.id])

  const sizePresets = useMemo(() => sizePresetsForWorkflow(activeWorkflow), [activeWorkflow])
  const selectedSize = sizePresets.find((p) => p.key === draft.sizeKey) || sizePresets[0]
  const cap = capabilities?.[draft.kind]
  const modeBlocked = cap ? !cap.available : false
  const availableLoras = options?.loras ?? []

  async function handleFiles(files) {
    const file = [...(files || [])].find((item) => item && (item.type?.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(item.name || '')))
    if (!file) return
    setFieldError('')
    try {
      const payload = await readImageFileForImport(file)
      const asset = await onImportImage(payload)
      if (asset) {
        onPatch({ kind: 'video', inputAsset: asset })
      }
    } catch (err) {
      setFieldError(err?.message || '导入首帧图片失败')
    }
  }

  function validateAndSubmit() {
    if (submitting || modeBlocked) return
    const prompt = draft.prompt.trim()
    if (!prompt) {
      setFieldError('请先输入提示词')
      promptRef.current?.focus()
      return
    }
    if (draft.kind === 'video' && !draft.inputAsset?.id) {
      setFieldError('图生视频需要先选择或导入一张首帧图片')
      return
    }
    const params = { ratio: selectedSize.ratio }
    const payload = { prompt, workflow_id: activeWorkflow?.id, params, inputs: {}, source: { by: 'me' } }
    if (draft.kind === 'image') params.count = draft.count
    if (draft.seed.trim() !== '') {
      const parsedSeed = Number.parseInt(draft.seed.trim(), 10)
      if (!Number.isSafeInteger(parsedSeed) || parsedSeed < 0) {
        setFieldError('随机种子必须是非负整数')
        return
      }
      params.seed = parsedSeed
    }
    if (draft.kind === 'image') {
      if (draft.steps !== '') {
        const steps = Number.parseInt(draft.steps, 10)
        if (!Number.isSafeInteger(steps) || steps < 1 || steps > 200) {
          setFieldError('步数必须是 1 到 200 之间的整数')
          return
        }
        params.steps = steps
      }
      if (draft.cfg !== '') {
        const cfg = Number(draft.cfg)
        if (!Number.isFinite(cfg) || cfg < 0 || cfg > 50) {
          setFieldError('CFG 数值无效')
          return
        }
        params.cfg = cfg
      }
      if (draft.loras.length) {
        const parsedLoras = []
        for (const item of draft.loras) {
          const weight = Number(item.weight)
          if (!Number.isFinite(weight) || weight < -4 || weight > 4) {
            setFieldError(`LoRA ${item.name} 的权重需在 -4 到 4 之间`)
            return
          }
          parsedLoras.push({ name: item.name, weight })
        }
        params.loras = parsedLoras
      }
    } else {
      payload.inputs.frame = draft.inputAsset.id
      params.frames = String(draft.frames)
      if (draft.shift.trim()) params.shift = draft.shift.trim()
      params.audio = draft.audio !== 'none'
    }
    setFieldError('')
    onSubmit(payload)
  }

  return h('div', { className: 'wa-composer-wrap' },
    h('div', {
      className: 'wa-composer',
      role: 'group',
      'aria-label': '生成提示词与参数',
      'data-drag-over': dragOver ? 'true' : undefined,
      onDragOver: (e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault()
          setDragOver(true)
        }
      },
      onDragLeave: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false)
      },
      onDrop: (e) => {
        e.preventDefault()
        setDragOver(false)
        if (e.dataTransfer?.files?.length) void handleFiles(e.dataTransfer.files)
      },
      onPaste: (e) => {
        const files = [...(e.clipboardData?.files || [])]
        if (files.length) {
          e.preventDefault()
          void handleFiles(files)
        }
      },
    },
    modeBlocked
      ? h('div', { className: 'wa-mode-hint', role: 'status' },
        h('span', null, draft.kind === 'video' ? '视频引擎 Tela 或模型未就绪，暂不可生成视频' : '生图引擎 ComfyUI 或模型未就绪，暂不可生图'),
        h(Button, { variant: 'quiet', size: 'sm', onClick: onOpenChecklist }, '查看检查清单'))
      : null,

    draft.kind === 'video'
      ? h('div', { className: 'wa-frame-strip', 'aria-label': '视频首帧' },
        draft.inputAsset
          ? h(React.Fragment, null,
            h('div', { className: 'wa-frame-thumb' },
              h(DecodedImage, {
                src: mediaUrl(draft.inputAsset.id, draft.inputAsset.has_thumb ? 'thumb' : 'file'),
                alt: '已选首帧',
              })),
            h('div', { className: 'wa-frame-info' },
              h('span', { className: 'wa-frame-title' }, '已选首帧图片'),
              h('span', { className: 'wa-frame-sub' }, `${draft.inputAsset.width}×${draft.inputAsset.height}`)),
            h('div', { className: 'wa-frame-actions' },
              h(FirstFramePicker, {
                imageAssets,
                selectedId: draft.inputAsset.id,
                onPick: (asset) => { setFieldError(''); onPatch({ inputAsset: asset }) },
                disabled: importing,
              }),
              h(Button, {
                variant: 'secondary',
                size: 'sm',
                busy: importing,
                onClick: () => fileInputRef.current?.click(),
              }, h(UploadIcon, { size: 14 }), '更换图片'),
              h(IconButton, {
                label: '移除首帧',
                size: 'xs',
                onClick: () => onPatch({ inputAsset: null }),
              }, h(CloseIcon, { size: 14 }))))
          : h(React.Fragment, null,
            h('div', { className: 'wa-frame-info' },
              h('span', { className: 'wa-frame-title' }, importing ? '正在导入首帧图片' : '选择视频首帧'),
              h('span', { className: 'wa-frame-sub' }, '可从成品库挑选、点击导入，或直接拖拽粘贴 PNG / JPG / WebP')),
            h('div', { className: 'wa-frame-actions' },
              h(FirstFramePicker, {
                imageAssets,
                selectedId: null,
                onPick: (asset) => { setFieldError(''); onPatch({ inputAsset: asset }) },
                disabled: importing,
              }),
              h(Button, {
                variant: 'secondary',
                size: 'sm',
                busy: importing,
                onClick: () => fileInputRef.current?.click(),
              }, h(UploadIcon, { size: 14 }), '导入图片'))),
        h('input', {
          ref: fileInputRef,
          type: 'file',
          accept: 'image/png,image/jpeg,image/webp,image/bmp',
          hidden: true,
          'aria-label': '导入首帧图片文件',
          onChange: (e) => {
            const list = e.currentTarget.files
            if (list?.length) void handleFiles(list)
            e.currentTarget.value = ''
          },
        }))
      : null,

    h('div', { className: 'wa-prompt-box' },
      h(FieldErrorBubble, { id: 'wa-composer-error', message: fieldError }),
      h('textarea', {
        ref: promptRef,
        className: 'wa-prompt-input',
        rows: 2,
        value: draft.prompt,
        placeholder: draft.kind === 'video'
          ? '描述首帧画面接下来的动作与镜头运动，按 Enter 提交'
          : '输入提示词描述想要的画面，按 Enter 提交（Shift+Enter 换行）',
        'aria-label': '提示词',
        'aria-invalid': fieldError ? 'true' : undefined,
        'aria-describedby': fieldError ? 'wa-composer-error' : undefined,
        onChange: (e) => {
          if (fieldError) setFieldError('')
          onPatch({ prompt: e.target.value })
        },
        onKeyDown: (e) => {
          if (e.nativeEvent?.isComposing) return
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            validateAndSubmit()
          }
        },
      })),

    h('div', { className: 'wa-composer-bar' },
      h('div', { className: 'wa-segment', role: 'radiogroup', 'aria-label': '生成类型' },
        h('button', {
          type: 'button',
          role: 'radio',
          className: 'wa-segment-btn',
          'aria-checked': draft.kind === 'image',
          onClick: () => { setFieldError(''); onPatch({ kind: 'image' }) },
        }, h(ImageIcon, { size: 14 }), '图片'),
        h('button', {
          type: 'button',
          role: 'radio',
          className: 'wa-segment-btn',
          'aria-checked': draft.kind === 'video',
          onClick: () => { setFieldError(''); onPatch({ kind: 'video' }) },
        }, h(VideoIcon, { size: 14 }), '视频')),

      workflows.length > 1
        ? h(WinAigcSelect, {
          label: '选择工作流',
          value: activeWorkflow?.id ?? '',
          options: workflows.map((wf) => ({ value: wf.id, label: wf.name })),
          onValueChange: (workflowId) => onPatch({ workflowId }),
          side: 'top',
        })
        : activeWorkflow
          ? h('span', { className: 'wa-select-trigger', 'aria-label': `当前工作流：${activeWorkflow.name}` },
            h('span', { className: 'wa-select-value' }, activeWorkflow.name))
          : null,

      h(WinAigcSelect, {
        label: '选择尺寸',
        value: selectedSize.key,
        options: sizePresets.map((p) => ({ value: p.key, label: p.label, note: p.detail })),
        onValueChange: (sizeKey) => onPatch({ sizeKey }),
        side: 'top',
      }),

      draft.kind === 'image'
        ? h(WinAigcSelect, {
          label: '生成数量',
          value: String(draft.count),
          options: COUNT_OPTIONS,
          onValueChange: (val) => onPatch({ count: Number(val) }),
          side: 'top',
        })
        : null,

      h('span', { className: 'wa-composer-spacer' }),

      h(MoreParamsPopover, {
        kind: draft.kind,
        workflow: activeWorkflow,
        availableLoras,
        draft,
        onPatch,
      }),

      h(Button, {
        variant: 'primary',
        size: 'md',
        busy: submitting,
        disabled: modeBlocked || importing,
        onClick: validateAndSubmit,
      }, '生成'))))
}
