import { createElement as h, useState, useEffect } from 'react'

export function ContextPanel({ plugin, rpc, Select }) {
  const [open, setOpen] = useState(false)
  const [context, setContext] = useState(null), [usage, setUsage] = useState(null), [error, setError] = useState('')
  const [view, setView] = useState('preview'), [date, setDate] = useState(''), [model, setModel] = useState(''), [callId, setCallId] = useState('')
  const [revision, reload] = useState(0)
  useEffect(() => {
    if (!open) return
    let live = true
    ;(async () => {
      try {
        const [c, u] = await Promise.all([rpc(plugin.contextRpc, 'context/preview', {}), rpc(plugin.contextRpc, 'context/usage', { ...(date ? { date } : {}), ...(model ? { model } : {}), ...(callId && plugin.id === 'dsh-call' ? { callId } : {}) })])
        if (live) { setContext(c); setUsage(u); setError('') }
      } catch (e) { if (live) setError(e.message) }
    })()
    return () => { live = false }
  }, [open, plugin.contextRpc, plugin.revision, date, model, callId, revision])
  const snapshot = context?.[view], records = usage?.records ?? usage?.rows ?? []
  const models = [...new Set(records.map(r => r.model).filter(Boolean))]
  const calls = [...new Set(records.map(r => r.callId).filter(Boolean))]
  const block = row => h('details', { key: row.id, className: 'dshp-config-group' },
    h('summary', null, row.category, ' · ', [...(row.text ?? '')].length, ' 字', row.editable ? ' · 可编辑' : ' · 只读'),
    row.editOwner ? h('a', { href: '#dshp-plugin-' + row.editOwner }, '前往个人助理修改') : null,
    h('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 320, overflow: 'auto', fontSize: 12 } }, row.text))
  const select = (label, value, update, options) => h('label', { className: 'dshp-field', 'data-inline': 'true' }, h('span', { className: 'dshp-field-label' }, label), h(Select, { value: value || '__all__', ariaLabel: label, options: [{ value: '__all__', label: '全部' }, ...options.map(item => ({ value: item, label: item }))], onValueChange: item => update(item === '__all__' ? '' : item) }))
  const number = value => value === null || value === undefined ? '—' : value.toLocaleString()
  const metrics = usage?.totals ? [['响应次数', usage.requests], ['未缓存输入', usage.totals.inputUncached], ['缓存输入', usage.totals.inputCached], ['输入总计', usage.totals.inputTotal], ['输出 Token', usage.totals.output]] : [['响应事件', usage?.responses], ['含用量事件', usage?.availableResponses]]
  return h('details', { className: 'dshp-config-group dshp-context-panel', 'aria-label': plugin.name + '上下文与用量', onToggle: e => setOpen(e.currentTarget.open) },
    h('summary', null, '上下文与用量诊断'),
    open ? h('div', { className: 'dshp-context-body' },
      h('div', { className: 'dshp-preview-controls' }, ...[['preview', '配置预览'], ['sent', '最近发送'], ['applied', '已生效']].map(([value, label]) => h('button', { key: value, type: 'button', className: 'dshp-btn dshp-btn-ghost dshp-btn-sm', 'aria-pressed': view === value, onClick: () => setView(value) }, label)), h('button', { type: 'button', className: 'dshp-btn dshp-btn-ghost dshp-btn-sm', onClick: () => reload(r => r + 1) }, '刷新')),
      error || context?.error ? h('p', { role: 'alert' }, error || context.error) : null,
      context?.pending ? h('p', { role: 'status', className: 'dshp-note' }, '规则已保存，等待下轮生效') : null,
      snapshot ? h('div', null, h('p', { className: 'dshp-note' }, snapshot.at ? new Date(snapshot.at).toLocaleString() + ' · ' : '', '共 ', number((snapshot.blocks ?? []).reduce((sum, row) => sum + [...(row.text ?? '')].length, 0)), ' 字'), ...(snapshot.blocks ?? []).map(block)) : h('p', { className: 'dshp-note' }, '暂无记录'),
      h('label', { className: 'dshp-field', 'data-inline': 'true' }, h('span', { className: 'dshp-field-label' }, '日期'), h('input', { type: 'date', className: 'dshp-input', value: date, onChange: e => setDate(e.target.value) })),
      select('模型', model, setModel, [...new Set([...models, ...(model ? [model] : [])])]),
      plugin.id === 'dsh-call' ? select('通话', callId, setCallId, [...new Set([...calls, ...(callId ? [callId] : [])])]) : null,
      usage ? h('div', null, usage.error ? h('p', { role: 'alert' }, usage.error) : null,
        h('dl', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 12px', fontSize: 12, margin: '8px 0' } }, ...metrics.flatMap(([label, value]) => [h('dt', { key: label, style: { color: 'var(--dsw-alias-label-secondary)' } }, label), h('dd', { key: label + '-value', style: { margin: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }, number(value))])),
        h('details', { className: 'dshp-config-group' }, h('summary', null, '逐次记录'),
          h('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 280, overflow: 'auto', fontSize: 12 } }, JSON.stringify(records, null, 2)))) : null) : null)
}
