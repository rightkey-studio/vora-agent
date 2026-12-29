/** 作品: everything made here, found by what it was made with. */
import { useLayoutEffect, useRef, useState } from 'react'
import { Button, ContextMenu, Input, Menu, ScrollArea, Select } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { loraName, titleOf } from './flows.mjs'
import { Next, Shot, Small, lengthOf, nextOf, promptOf, ratioOf } from './parts.jsx'

export const allOf = { kind: '', workflow_id: '', lora: '', ratio: '', time: '', source: '', q: '' }
const DAY = 86_400_000, GAP = 6
const since = { today: () => new Date().setHours(0, 0, 0, 0), week: () => Date.now() - 7 * DAY, month: () => Date.now() - 30 * DAY }
export function criteria({ time, ...filter }, gone) {
  if (gone) return { deleted: 'only' }
  const chosen = Object.fromEntries(Object.entries(filter).filter(([, value]) => value))
  if (time) chosen.since = since[time]() / 1000
  return { ...chosen, origin: 'generated' }
}
/** Rows of one height each that end on the same edge; the last one keeps the usual height. */
function rowsOf(items, width, usual) {
  const rows = []
  let row = [], sum = 0
  for (const item of items) {
    row.push(item); sum += ratioOf(item)
    const height = (width - GAP * (row.length - 1)) / sum
    if (height <= usual) { rows.push([height, row]); row = []; sum = 0 }
  }
  if (row.length) rows.push([usual, row])
  return rows
}

function Card({ item, height, gone, act }) {
  const [near, setNear] = useState(false), prompt = promptOf(item)
  const menu = gone ? [{ label: '恢复', icon: 'undo', onSelect: () => act.restore(item) }] : [{ label: '查看', icon: 'expand', onSelect: () => act.look(item.id) }, { label: '再次编辑', icon: 'edit', onSelect: () => act.again(item) }, ...item.kind === 'image' && nextOf(item, act).length ? [{ label: '接着做', icon: 'arrowRight', items: nextOf(item, act) }] : [],
    ...item.prompt ? [{ label: '复制提示词', icon: 'copy', onSelect: () => act.copy(prompt) }] : [], { label: '打开文件位置', icon: 'folderOpen', onSelect: () => act.reveal(item) }, { label: '删除', icon: 'trash', onSelect: () => act.remove(item) }]
  return <ContextMenu items={menu}><div className="wn-card canvas-case" style={{ width: height * ratioOf(item), height }} onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)}>
    <button type="button" className="wn-open" data-work={item.id} aria-label={prompt} onClick={() => act.look(item.id)}><Shot item={item} size={512} playing={near} /></button>
    {item.kind === 'video' && item.duration_ms > 0 && <span className="wn-length">{lengthOf(item)}</span>}
    <span className="canvas-case-tools">{gone ? <Button size="sm" onClick={() => act.restore(item)}>恢复</Button> : <>{item.kind === 'image' && <Next {...{ item, act }} size={14} />}
      <Small icon="edit" size={14} variant="secondary" label="再次编辑" onClick={() => act.again(item)} /></>}</span>
    <span className="canvas-case-by"><span>{prompt}</span></span></div></ContextMenu>
}

export function Works({ act, filter, setFilter, query, setQuery, create, gone, setGone, page, loras, workflows }) {
  const [width, setWidth] = useState(0), wall = useRef(null)
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    watch.observe(wall.current)
    return () => watch.disconnect()
  }, [])
  const { items, cursor, more, loading } = page
  const chosen = Object.values(filter).some(Boolean)
  const usual = width < 700 ? 190 : 250
  const ratios = [...new Set(workflows.flatMap(flow => flow.params.filter(spec => spec.type === 'ratio').flatMap(spec => spec.options.map(([name]) => name))))]
  const clear = () => { setFilter(allOf); setQuery('') }
  const pick = (key, name, rows) => <Select key={key} className="wn-filter" aria-label={name} align="start" value={filter[key] ? 'v:' + filter[key] : 'all'}
    data-set={filter[key] ? true : undefined} onValueChange={value => setFilter(old => ({ ...old, [key]: value === 'all' ? '' : value.slice(2) }))}
    options={[{ value: 'all', label: name }, ...rows.map(([value, label]) => ({ value: 'v:' + value, label }))]} />
  return <div className="wn-works">
    <div className="wn-filters" role="toolbar" aria-label="筛选">{gone ? <><Small icon="chevronLeft" label="返回作品" onClick={() => setGone(false)} /><b>回收站</b></> : <>
      <div className="wn-filter-row" onWheel={event => { if (!event.deltaX && !event.shiftKey) event.currentTarget.scrollLeft += event.deltaY }}>{pick('kind', '全部类型', [['image', '图片'], ['video', '视频']])}{pick('workflow_id', '全部工作流', [...new Map(workflows.map(flow => [flow.id, titleOf(flow)]))])}{pick('lora', '全部 LoRA', [...loras.map(lora => [lora, loraName(lora)]), ['none', '没用 LoRA']])}
        {pick('ratio', '全部比例', ratios.map(ratio => [ratio, ratio]))}{pick('time', '全部时间', [['today', '今天'], ['week', '最近 7 天'], ['month', '最近 30 天']])}{pick('source', '全部来源', [['me', '我提交的'], ['vora', '伙伴提交的']])}
        {chosen && <Button variant="ghost" size="sm" onClick={clear}>清除</Button>}</div>
      <label className="wn-search"><Icon name="search" size={14} /><Input value={query} maxLength={200} placeholder="搜索作品" aria-label="搜索作品" onChange={event => setQuery(event.target.value)} /></label>
      <Menu align="end" trigger={<Button size="icon" variant="ghost" aria-label="更多"><Icon name="more" size={16} /></Button>} items={[{ label: '打开作品文件夹', icon: 'folderOpen', onSelect: () => act.reveal() }, { label: '回收站', icon: 'trash', onSelect: () => setGone(true) }]} /></>}</div>
    <ScrollArea className="wn-wall"><div ref={wall} aria-busy={loading}>
      {width > 0 && rowsOf(items, width, usual).map(([height, row]) => <div key={row[0].id} className="wn-row">{row.map(item => <Card key={item.id} {...{ item, height, gone, act }} />)}</div>)}
      {cursor && <Button className="wn-older" busy={loading} onClick={more}>加载更多</Button>}
      {!loading && !items.length && <div className="wn-none"><p>{gone ? '回收站是空的' : chosen ? '没有符合的作品' : '还没有作品'}</p>
        {!gone && (chosen ? <Button onClick={clear}>清除筛选</Button> : <Button variant="primary" onClick={create}>去生成</Button>)}</div>}
    </div></ScrollArea>
  </div>
}
