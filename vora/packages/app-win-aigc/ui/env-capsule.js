// Top-right environment status capsule and popover (GPU VRAM, engine health, pause switch, release VRAM).
import * as React from 'react'
import { Popover } from 'radix-ui'
import { Button, ToggleSwitch, usePortalContainer } from './controls.js'
import { RefreshIconGlyph, SettingsIcon, VramRing } from './icons.js'
import { engineLabel, formatGb, statusBadgeInfo } from './model.js'

const h = React.createElement

export function EnvCapsule({
  status,
  activeJobsCount,
  pausing,
  releasingId,
  checking,
  onTogglePause,
  onReleaseEngine,
  onRunDoctor,
  onShowChecklist,
  onOpenSettings,
}) {
  const container = usePortalContainer()
  const [open, setOpen] = React.useState(false)
  const info = statusBadgeInfo(status, activeJobsCount)
  const gpu = status?.gpu ?? null
  const engines = Object.values(status?.engines ?? {})
  const runningCount = Number(status?.queue?.running ?? 0)
  const isMock = status?.engine_mode === 'mock'

  // Prefer releasing ComfyUI (or any available non-mock engine that can hold VRAM).
  const releasable = engines.find((e) => e.engine_id === 'comfyui' && e.available)
    || engines.find((e) => e.available && e.engine_id !== 'mock')
    || engines[0]

  const usedPct = gpu && gpu.total_mib > 0 ? Math.round((gpu.used_mib / gpu.total_mib) * 100) : 0

  return h(Popover.Root, { open, onOpenChange: setOpen },
    h(Popover.Trigger, {
      type: 'button',
      className: 'wa-env-capsule',
      'aria-label': `运行环境状态：${info.text}${info.vramText ? `，${info.vramText}` : ''}`,
    },
    h(VramRing, { ratio: isMock ? 0.25 : info.ratio, tone: info.tone, size: 15 }),
    h('span', { className: 'wa-env-text' }, info.text),
    info.vramText ? h('span', { className: 'wa-env-vram' }, info.vramText) : null),
    h(Popover.Portal, { container },
      h(Popover.Content, {
        className: 'wa-menu wa-popover-panel wa-env-popover',
        align: 'end',
        sideOffset: 8,
        collisionPadding: 12,
        'aria-label': '运行环境与显存控制',
      },
      h('div', { className: 'wa-pop-head' },
        h('h2', { className: 'wa-pop-title' }, '本地生成环境'),
        h('span', { className: 'wa-pop-val' }, isMock ? 'Mock 模式' : (gpu?.name || '显卡检测中'))),

      gpu
        ? h('div', { className: 'wa-field' },
          h('div', { className: 'wa-pop-row' },
            h('span', { className: 'wa-pop-label' }, `显存占用 ${usedPct}%`),
            h('span', { className: 'wa-pop-val' }, `剩余 ${formatGb(gpu.free_gb)} / ${formatGb(gpu.total_gb)}`)),
          h('div', {
            className: 'wa-meter',
            role: 'progressbar',
            'aria-label': '显存占用比例',
            'aria-valuemin': 0,
            'aria-valuemax': 100,
            'aria-valuenow': usedPct,
          }, h('i', { style: { width: `${usedPct}%` } })))
        : null,

      h('div', { className: 'wa-env-engines' },
        engines.length
          ? engines.map((eng) => h('div', { key: eng.engine_id, className: 'wa-env-engine' },
            h('div', { className: 'wa-env-engine-info' },
              h('span', { className: 'wa-env-engine-name' }, engineLabel(eng.engine_id) + (eng.version ? ` ${eng.version}` : '')),
              h('span', { className: 'wa-env-engine-msg' }, eng.message || (eng.available ? '已连接' : '不可用'))),
            h('span', {
              className: 'wa-status-dot',
              'data-tone': eng.available ? 'ok' : 'error',
              role: 'img',
              'aria-label': eng.available ? '可用' : '不可用',
            })))
          : h('p', { className: 'wa-empty-note' }, '正在读取引擎状态')),

      h('div', { className: 'wa-pop-sep' }),

      h('div', { className: 'wa-pop-row' },
        h('label', { htmlFor: 'wa-pause-switch', className: 'wa-pop-label' }, '暂停生成'),
        h(ToggleSwitch, {
          id: 'wa-pause-switch',
          label: '暂停生成',
          checked: Boolean(status?.paused),
          disabled: !status || pausing,
          onCheckedChange: onTogglePause,
        })),

      h('div', { className: 'wa-env-actions' },
        releasable
          ? h(Button, {
            variant: 'secondary',
            size: 'sm',
            busy: releasingId === releasable.engine_id,
            disabled: runningCount > 0 || !releasable.available,
            onClick: () => onReleaseEngine(releasable.engine_id),
          }, runningCount > 0 ? '任务运行中，暂不可释放' : '释放显存')
          : null,
        h(Button, {
          variant: 'quiet',
          size: 'sm',
          busy: checking,
          onClick: () => {
            onRunDoctor()
            onShowChecklist?.()
            setOpen(false)
          },
        }, h(RefreshIconGlyph, { size: 14 }), '环境检查'),
        h(Button, {
          variant: 'quiet',
          size: 'sm',
          onClick: () => {
            setOpen(false)
            onOpenSettings?.()
          },
        }, h(SettingsIcon, { size: 14 }), '引擎设置')))))
}
