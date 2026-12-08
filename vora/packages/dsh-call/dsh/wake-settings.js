import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { parseWakeWords } from './wake-config.js'
import { WakeCalibrationPanel } from './wake-calibration-view.js'

const h = React.createElement
const decibels = level => level > 0 ? `${(20 * Math.log10(level)).toFixed(0)} dBFS` : '无信号'

export function WakeTestDetails({ test, learned = false, ui }) {
  const transcript = test?.transcription, isLearned = test?.learned ?? learned
  const status = !test ? '开始测试后说一句、停顿一下，这里逐句显示识别文字。' : transcript?.status === 'loading' ? '正在加载本地转写模型…' : transcript?.status === 'finishing' ? '正在转写最后一句…' : transcript?.status === 'error' ? transcript.error : transcript?.status === 'stopped' ? '转写已停止。' : !transcript?.segments.length ? transcript?.status === 'finished' ? '没有检测到可转写的语音。' : '等待说话，停顿后显示文字。' : ''
  return h('div', { className: 'dsh-wake-details' },
    h(ui.Section, { title: '逐句识别', help: isLearned ? '文字仅供参考，不决定唤醒。声音与录入的三遍发音分别比较，匹配且达到声量阈值才唤醒。' : '文字由独立的本地 ASR 转写，仅供对照；是否唤醒由关键词检测决定。' },
      status && h('p', { className: 'dsh-wake-note', role: 'status' }, status),
      transcript?.segments.length > 0 && h('div', { className: 'dsh-wake-table' }, h('table', null,
        h('thead', null, h('tr', null, h('th', null, '时间'), h('th', null, '听到的文字（ASR）'), h('th', null, '最高声量'))),
        h('tbody', null, ...transcript.segments.map(segment => h('tr', { key: segment.id },
          h('td', null, `${segment.start.toFixed(1)}–${segment.end.toFixed(1)} 秒`),
          h('td', null, segment.status === 'processing' ? '转写中…' : segment.text || '检测到语音，但未转写出文字'),
          h('td', null, decibels(segment.peakLevel)))))))),
    isLearned && h(ui.Section, { title: '发音匹配', help: '逐句显示最接近的叫法，以及与三遍样本各自的相似度。相似度不是准确率；转写失败不影响声音匹配。' },
      test?.comparisons?.length ? h('div', { className: 'dsh-wake-table' }, h('table', null,
        h('thead', null, h('tr', null, ...['时间', '最接近的叫法', '第 1 遍', '第 2 遍', '第 3 遍', '结果'].map(title => h('th', { key: title }, title)))),
        h('tbody', null, ...test.comparisons.map((item, index) => h('tr', { key: index },
          h('td', null, `${item.start.toFixed(1)} 秒`), h('td', null, item.phrase || '—'),
          ...[0, 1, 2].map(i => h('td', { key: i }, Number.isFinite(item.distances?.[i]) ? `${Math.round(Math.max(0, 1 - item.distances[i]) * 100)}%` : '—')),
          h('td', null, item.error || (item.matched ? '发音匹配' : '发音未匹配'))))))) : h('p', { className: 'dsh-wake-note' }, '等待说话，说完叫法后停顿一下。')),
    h(ui.Section, { title: '检测记录' },
      test?.detections?.length ? h('ul', { className: 'dsh-wake-hits' }, ...test.detections.map((hit, index) => h('li', { key: index }, `${hit.seconds.toFixed(1)} 秒 · “${hit.keyword}” · ${decibels(hit.inputLevel)} · ${hit.belowVolume ? `低于 ${test.minDbfs} dBFS，未唤醒` : '达到阈值'}`))) : h('p', { className: 'dsh-wake-note' }, isLearned ? '尚未匹配到录入的叫法。' : '尚未检测到唤醒词。')))
}

// Rendered inside the dsh-call card of Super DSH: the card's schema form owns the wake words and threshold and their
// saving; this panel only adds calibration and the live test, which always run against the saved settings.
export function WakePanel({ client, draft, dirty, save, ui }) {
  const state = useSyncExternalStore(client.subscribe, client.snapshot)
  const alive = useRef(false), testId = useRef(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const stop = id => client.rpc('voice/wake-test-stop', { id, clear: true, surfaceId: client.surfaceId }).catch(() => {})
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; const id = testId.current || client.snapshot().wakeTest?.id; if (id) stop(id) }
  }, [])
  const running = state.wakeTest?.status === 'running'
  const calibrating = state.wakeCalibration && !['cancelled', 'error', 'complete'].includes(state.wakeCalibration.phase)
  const ready = client.surfaceOwned && state.phase === 'active' && state.attention === 'listening' && !state.attentionChanging && !state.micOff && state.wakeReady && !state.connectionUnavailable
  let hint = state.wake?.source === 'custom' ? '' : state.wake?.hint || '伊万'
  if (state.wakeCalibrated) hint = state.wake?.hint || hint
  else try { hint = parseWakeWords(draft.wakeWords)[0] || hint } catch {}
  const startCalibration = async id => {
    setBusy(true); setError('')
    try { await client.command('voice/wake-calibration-start', { id }) }
    finally { if (alive.current) setBusy(false) }
  }
  const startTest = async () => {
    setBusy(true); setError('')
    const id = crypto.randomUUID()
    testId.current = id
    try {
      // The card reports a failed save itself; the test only starts once the settings it measures are stored.
      if (dirty) { try { await save() } catch { return } }
      if (!alive.current) return
      await client.command('voice/wake-test-start', { id })
      if (!alive.current) await stop(id)
    } catch (failure) { if (alive.current) setError(failure.message) }
    finally { if (alive.current) setBusy(false) }
  }
  const test = state.wakeTest
  const result = test?.hits ? `识别成功 ${test.hits} 次，最近一次“${test.lastHit.keyword}”。` : running ? test.learned ? '用平常声量说出录入的叫法，说完停顿一下。' : `用平常声量说“${state.wake?.hint || hint}”。` : !test ? '' : test.frames === 0 ? '没有收到麦克风采样，请检查输入设备。' : test.peakLevel === 0 ? '麦克风采样全为零，请检查设备或系统静音。' : test.processedFrames === 0 ? '识别器没有处理音频，请重新进入聆听。' : test.belowVolumeHits > 0 ? '识别到唤醒词，但声音低于阈值，可把阈值调低（更负）。' : test.learned ? '未匹配到录入的发音，请用录入时的叫法再试。' : '有声音，但未识别到唤醒词。'
  const blocked = !client.surfaceOwned ? '语音已由其他页面接管' : state.micOff ? '请先打开麦克风' : '请先进入聆听模式'
  const progress = running ? `测试中 · 剩余 ${Math.max(0, Math.ceil((test.endsAt - Date.now()) / 1000))} 秒` : !ready ? blocked : test ? (test.hits ? '上次已命中' : '上次未命中') : '未开始'
  const stats = test && [test.reason, `最高输入 ${decibels(test.peakLevel)}`, `收到 ${(test.frames * .02).toFixed(1)} 秒音频，已分析 ${((test.processedFrames || 0) * .02).toFixed(1)} 秒`, test.belowVolumeHits > 0 && `${test.belowVolumeHits} 次命中被声量过滤`].filter(Boolean).join('\n')
  const alert = error || state.error || state.wakeError || state.wake?.warning || state.inputWarning
  return h('div', { className: 'dsh-wake-panel' },
    h(ui.Section, { title: '唤醒方式' },
      h(ui.Row, { label: '当前叫法', help: state.wakeCalibrated ? '正在使用录入的发音，上方文字唤醒词暂不生效。' : '按上方唤醒词识别；留空时跟随人设名称，未指定时为“伊万”。', value: state.wakeCalibrated ? (state.wake?.names || []).join('、') || '录入的发音' : `“${hint}”` }),
      h(WakeCalibrationPanel, { client, state, ui, busy: busy || running, ready, start: startCalibration })),
    h(ui.Section, { title: '唤醒测试', help: '测试持续 15 秒，使用已保存的设置；有未保存修改时会先保存。命中只更新测试结果，不会接通对话。' },
      h(ui.Row, { label: '麦克风', value: state.microphoneName || '尚未开启' }),
      h(ui.Row, { label: '当前输入', value: decibels(state.wakeInputLevel) },
        h('meter', { className: 'dsh-wake-meter', min: -80, max: 0, value: state.wakeInputLevel > 0 ? Math.max(-80, 20 * Math.log10(state.wakeInputLevel)) : -80, 'aria-label': '当前输入电平' })),
      h(ui.Row, { label: '测试', help: stats || undefined, value: progress, tone: !running && !ready ? 'warn' : undefined },
        h(ui.Button, { variant: running ? 'ghost' : 'primary', disabled: busy || calibrating || (!running && !ready), onClick: () => running ? client.command('voice/wake-test-stop', { id: test.id }).catch(failure => setError(failure.message)) : startTest() }, running ? '停止测试' : dirty ? '保存并测试' : '开始测试')),
      result && h('p', { className: 'dsh-wake-note', role: 'status' }, result)),
    test && h(WakeTestDetails, { test, learned: state.wakeCalibrated, ui }),
    alert && h('p', { className: 'dsh-wake-alert', role: 'alert' }, alert))
}

export const WAKE_SETTINGS_CSS = `
.dsh-wake-panel{color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;padding-bottom:8px}
.dsh-wake-note{margin:0;padding:0 0 10px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-wake-alert{margin:8px 0 0;padding:8px 12px;border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#c43c3c) 9%,transparent);color:var(--dsw-alias-state-error-primary,#c43c3c);font-size:12px}
.dsh-wake-meter{width:120px}
.dsh-wake-table{overflow-x:auto;padding-bottom:10px}.dsh-wake-panel table{width:100%;border-collapse:collapse;font-size:12px;text-align:left}.dsh-wake-panel th,.dsh-wake-panel td{padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1,#8884);vertical-align:top}.dsh-wake-panel th{color:var(--dsw-alias-label-tertiary);font-weight:500}.dsh-wake-details td:first-child,.dsh-wake-details td:last-child{white-space:nowrap;font-variant-numeric:tabular-nums}.dsh-wake-details td:nth-child(2){overflow-wrap:anywhere}
.dsh-wake-hits{margin:0;padding:0 0 10px 18px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.dsh-wake-actions{display:flex;gap:8px;flex-wrap:wrap}
.dsh-wake-flow{display:flex;flex-direction:column;gap:8px;margin:0 0 12px;padding:12px;border:1px solid var(--dsw-alias-border-l1,#8884);border-radius:12px}
.dsh-wake-flow p{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px}
.dsh-calibration-steps{display:flex;gap:8px;list-style:none;padding:0;margin:0}.dsh-calibration-steps li{flex:1;min-width:0;border-bottom:2px solid var(--dsw-alias-border-l2,#8886);padding-bottom:6px;overflow-wrap:anywhere;font-size:12px}.dsh-calibration-steps li[aria-current]{border-color:var(--dsw-alias-state-business-primary,#3b76f6)}.dsh-calibration-steps span{display:block;color:var(--dsw-alias-label-tertiary)}
/* The phrase only receives focus as each step starts and never draws a ring: Chromium marks it focus-visible on any key press. */
.dsh-calibration-phrase{margin:0;font-size:18px;font-weight:600}.dsh-calibration-phrase:focus-visible{outline:none}.dsh-wake-flow progress{width:100%;accent-color:var(--dsw-alias-state-business-primary,#3b76f6)}
`
