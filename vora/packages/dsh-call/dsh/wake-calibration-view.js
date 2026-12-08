import React, { useEffect, useRef, useState } from 'react'

const h = React.createElement
export function WakeCalibrationPanel({ client, state, ui, busy, ready, start }) {
  const [open, setOpen] = useState(false), [pending, setPending] = useState(false), [error, setError] = useState('')
  const alive = useRef(false), ownedId = useRef(null), prompt = useRef(null)
  const calibration = state.wakeCalibration
  const cancel = id => client.rpc('voice/wake-calibration-cancel', { id, surfaceId: client.surfaceId }).catch(() => {})
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; const id = ownedId.current || client.snapshot().wakeCalibration?.id; if (id) cancel(id) }
  }, [])
  useEffect(() => { if (['ready', 'complete'].includes(calibration?.phase)) prompt.current?.focus({ preventScroll: true }) }, [calibration?.phase, calibration?.step])
  const perform = async action => {
    setPending(true); setError('')
    try { await action() }
    catch (failure) { if (alive.current) setError(failure.message) }
    finally { if (alive.current) setPending(false) }
  }
  const begin = async () => {
    const id = crypto.randomUUID(); ownedId.current = id
    await start(id)
    if (!alive.current) await cancel(id)
  }
  const close = async () => {
    const id = calibration?.id || ownedId.current
    if (id) await client.command('voice/wake-calibration-cancel', { id })
    ownedId.current = null; setOpen(false)
  }
  const blocked = busy || pending
  const step = calibration?.step || 0, wordIndex = Math.min(2, Math.floor(step / 3))
  const { Button } = ui
  const names = state.wake?.names || []
  return h(React.Fragment, null,
    h(ui.Row, {
      label: '发音录入',
      help: '直接说出平时的叫法，不用先填文字：录入 3 个叫法，每个说 3 遍，录满自动保存。只在本机保存发音特征，原始录音处理后释放；录入期间不会接通对话。',
      value: state.wakeCalibrated ? `已录入 ${names.length || 3} 个叫法` : '未录入',
    }, !open && !calibration && h(React.Fragment, null,
      state.wakeCalibrated && h(Button, { disabled: blocked || !ready, onClick: () => perform(() => client.command('voice/wake-calibration-reset')) }, '清除录入'),
      h(Button, { disabled: blocked || !ready, onClick: () => { setOpen(true); setError('') } }, state.wakeCalibrated ? '重新录入' : '开始录入'))),
    (open || calibration) && h('div', { className: 'dsh-wake-flow dsh-wake-calibration', 'aria-label': '发音录入' },
      open && !calibration && h(React.Fragment, null,
        h('p', null, '想一个习惯的叫法，用平常语气连续录三遍；每次点击开始后说一次，然后停顿。'),
        h('div', { className: 'dsh-wake-actions' }, h(Button, { variant: 'primary', disabled: blocked || !ready, onClick: () => perform(begin) }, '开始录入'), h(Button, { disabled: blocked, onClick: () => setOpen(false) }, '返回'))),
      calibration && h(React.Fragment, null,
        h('ol', { className: 'dsh-calibration-steps' }, ...[0, 1, 2].map(index => h('li', { key: index, 'aria-current': wordIndex === index && step < 9 ? 'step' : undefined }, h('strong', null, `叫法 ${index + 1}`), h('span', null, index < calibration.savedCount ? '已保存' : `${Math.min(3, Math.max(0, step - index * 3))} / 3 遍`)))),
        calibration.phase === 'loading' && h('p', { role: 'status' }, '正在准备本地声音匹配…'),
        ['ready', 'recording'].includes(calibration.phase) && h(React.Fragment, null,
          h('h4', { className: 'dsh-calibration-phrase', tabIndex: -1, ref: prompt }, step % 3 === 0 ? `说出第 ${wordIndex + 1} 个叫法` : '再说一次同样的叫法'),
          h('p', { role: 'status' }, calibration.phase === 'recording' ? '正在听，说完停顿一下。' : `叫法 ${wordIndex + 1} / 3 · 第 ${step % 3 + 1} / 3 遍`),
          calibration.phase === 'recording' ? h('progress', { value: calibration.progress, max: 1, 'aria-label': '正在录入叫法' }) : h('div', { className: 'dsh-wake-actions' }, h(Button, { variant: 'primary', disabled: blocked || !ready, onClick: () => perform(() => client.command('voice/wake-calibration-record', { id: calibration.id, step })) }, calibration.error ? '重录这一遍' : `开始第 ${step % 3 + 1} 遍`))),
        calibration.phase === 'extracting' && h('p', { role: 'status' }, '正在记住这一遍的发音…'),
        calibration.phase === 'saving' && h('p', { role: 'status' }, '三遍已收好，正在保存这个叫法…'),
        calibration.phase === 'complete' && h('h4', { className: 'dsh-calibration-phrase', tabIndex: -1, ref: prompt }, '三个叫法已自动保存'),
        calibration.samples?.length > 0 && h('div', { className: 'dsh-wake-table' }, h('table', null,
          h('thead', null, h('tr', null, h('th', null, '发音样本'), h('th', null, '文字参考（不参与匹配）'))),
          h('tbody', null, ...calibration.samples.map((sample, index) => h('tr', { key: index }, h('td', null, `叫法 ${sample.group + 1} · 第 ${sample.take} 遍`), h('td', null, sample.text || '未转写出文字，发音已收好')))))),
        calibration.error && h('p', { className: 'dsh-wake-alert', role: 'alert' }, calibration.error),
        h('div', { className: 'dsh-wake-actions' },
          calibration.phase === 'save-error' && h(Button, { disabled: blocked || !ready, onClick: () => perform(() => client.command('voice/wake-calibration-retry', { id: calibration.id })) }, '重试保存'),
          h(Button, { disabled: blocked, onClick: () => perform(close) }, calibration.phase === 'complete' ? '完成' : calibration.phase === 'error' ? '返回重新录入' : '结束录入')))),
    error && h('p', { className: 'dsh-wake-alert', role: 'alert' }, error))
}
