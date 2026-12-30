/** Every LoRA on this computer: found, named and sorted here, used from the input. */
import { useMemo, useRef, useState } from 'react'
import { Button, ClippedText, Input, Menu, MenuHighlight, ScrollArea, Select, Textarea, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { Popup } from '../canvas/board/generate/Popup.jsx'
import { useAssets } from './data.jsx'
import { Shot, Small } from './parts.jsx'
import { Face, Find, Layout, Order, Star, Starred, Strength, TagInput, Tags, useKept } from './LoraFields.jsx'
import { ago, bare, folderOf, matches, sized, sorted, tagsOf, titleOf } from './loras.mjs'

/** Saved on leaving the field or on Enter; Escape takes the change back. */
function Line({ label, value, placeholder, save, long, end }) {
  const [draft, setDraft] = useState(null), Field = long ? Textarea : Input, dropped = useRef(false)
  return <label className="wl-field"><span>{label}{end}</span><Field value={draft ?? value} placeholder={placeholder} aria-label={label} maxLength={long ? 500 : 200} rows={long ? 2 : undefined} spellCheck={false}
    onChange={event => setDraft(event.target.value)} onBlur={() => { if (!dropped.current && draft !== null && draft.trim() !== value) save(draft.trim()); dropped.current = false; setDraft(null) }}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Escape' && draft !== null) { event.stopPropagation(); dropped.current = true; event.currentTarget.blur() }
      else if (event.key === 'Enter' && !(long && event.shiftKey)) { event.preventDefault(); event.currentTarget.blur() }
    }} /></label>
}

function Pictures({ row, act, visible, back }) {
  const [mine, setMine] = useState(true), [busy, setBusy] = useState(false)
  async function sample(item) {
    setBusy(true)
    if (await act.tune([row.name], { sample: item.id })) back()
    else setBusy(false)
  }
  const { items, cursor, more, loading } = useAssets({ enabled: visible, criteria: { kind: 'image', origin: 'generated', ...mine && { lora: row.name } }, revision: act.revision, notify: act.notify, limit: 24 })
  return <aside className="wl-about"><header><Small icon="chevronLeft" label="返回" onClick={back} /><b>选示例图</b></header>
    <Select className="wn-filter" aria-label="哪些作品" value={mine ? 'mine' : 'all'} onValueChange={value => setMine(value === 'mine')} options={[{ value: 'mine', label: '用它做的作品' }, { value: 'all', label: '全部作品' }]} />
    <div className="wl-about-body">{items.length > 0 && <div className="wl-pictures">{items.map(item => <button key={item.id} type="button" aria-label="用这张" disabled={busy} onClick={() => sample(item)}><Shot item={item} /></button>)}</div>}
      {!loading && !items.length && <div className="wl-bare"><p>{mine ? '还没用它做过图' : '还没有作品'}</p>{mine && <Button size="sm" onClick={() => setMine(false)}>看全部作品</Button>}</div>}
      {cursor && <Button size="sm" busy={loading} onClick={more}>加载更多</Button>}</div></aside>
}

function About({ row, known, act, visible, close }) {
  const [picking, setPicking] = useState(false), [draft, setDraft] = useState(null), file = useRef(null)
  const { items } = useAssets({ enabled: visible && !picking, criteria: { kind: 'image', origin: 'generated', lora: row.name }, revision: act.revision, notify: act.notify, limit: 4 })
  if (picking) return <Pictures {...{ row, act, visible }} back={() => setPicking(false)} />
  const save = patch => act.tune([row.name], patch), strength = draft ?? row.strength ?? 0.8
  const keep = (value = draft) => { if (value !== null) void save({ strength: value }); setDraft(null) }
  return <aside className="wl-about" aria-label={titleOf(row)}>
    <header><b>详情</b><Star {...{ row, act }} /><Small icon="close" label="关闭" onClick={close} /></header>
    <div className="wl-about-body">
      <div className="wl-face"><Face row={row} /><Menu align="end" trigger={<Button size="sm">{row.sample ? '换示例图' : '选示例图'}</Button>} items={[{ label: '从作品选择', icon: 'image', onSelect: () => setPicking(true) }, { label: '从电脑选择', icon: 'upload', onSelect: () => file.current.click() }]} />
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => { const [one] = event.target.files; if (one) void act.sample(row.name, one); event.target.value = '' }} /></div>
      <Line label="名称" value={row.alias} placeholder={bare(row.name)} save={alias => save({ alias })} />
      <div className="wl-field"><span>标签</span><TagInput has={row.tags} known={known} add={tag => save({ add: [tag] })} drop={tag => save({ drop: [tag] })} /></div>
      <Line label="触发词" value={row.words} placeholder="没有写明" save={words => save({ words })} end={row.words && <Small icon="copy" size={14} label="复制触发词" onClick={event => { event.preventDefault(); void act.copy(row.words) }} />} />
      <div className="wl-field"><span>常用强度</span><Strength label="常用强度" value={strength} onChange={setDraft} save={keep} /></div>
      <Line label="备注" value={row.note} placeholder="写给自己看的" long save={note => save({ note })} />
      {items.length > 0 && <div className="wl-field"><span>用它做的作品<Button size="sm" variant="ghost" onClick={() => act.worksOf(row.name)}>查看全部</Button></span><div className="wl-strip">{items.map(item => <button key={item.id} type="button" data-work={item.id} aria-label="查看图片" onClick={() => act.look(item.id)}><Shot item={item} /></button>)}</div></div>}
      <dl className="wn-facts"><div className="wl-wide"><dt>文件</dt><dd>{row.name}</dd></div><div><dt>适用模型</dt><dd>{row.family ?? '没有写明'}</dd></div><div><dt>大小</dt><dd>{sized(row.size)}</dd></div><div><dt>添加时间</dt><dd>{ago(row.added_at)}</dd></div><div><dt>使用次数</dt><dd>{row.uses} 次</dd></div><div><dt>最近使用</dt><dd>{row.used_at ? ago(row.used_at) : '还没用过'}</dd></div></dl>
    </div>
    <footer><Button variant="primary" onClick={() => act.withLora(row)}>用它生成</Button><Small icon="folderOpen" variant="secondary" label="打开文件位置" onClick={() => act.revealLora(row.name)} /></footer>
  </aside>
}

function Entry({ row, view, open, marking, on, act, press }) {
  const name = titleOf(row)
  return <div className="wl-entry" data-open={open || undefined} data-on={on || undefined} data-menu-row={view === 'list' ? '' : undefined}>
    <button type="button" aria-label={name} aria-description={row.name} {...marking ? { role: 'checkbox', 'aria-checked': on } : { 'aria-expanded': open }} onClick={press}>
      {marking && <i className="wl-check">{on && <Icon name="check" size={12} />}</i>}<Face row={row} />
      <span className="wl-words"><b>{name}</b>{view === 'list' && <ClippedText as="small" text={row.alias ? row.name : folderOf(row.name)} />}</span>
      {view === 'list' && <><span className="wl-cell-tags">{Tags({ row })}</span><ClippedText className="wl-cell-words" text={row.words} /><span className="wl-cell-family">{row.family}</span><span className="wl-cell-size">{sized(row.size)}</span><span className="wl-cell-used">{row.used_at ? ago(row.used_at) : ''}</span></>}
    </button>
    {!marking && <Star {...{ row, act }} quiet />}
  </div>
}

const NONE = null, ALL = undefined
/** @param {object} props `rows` is every LoRA with what the user keeps about it; `act.tune` changes one or several at once. */
export function Library({ rows, act, visible }) {
  const notify = useToast(), [query, setQuery] = useState(''), [star, setStar] = useState(false), [by, setBy] = useState({ tag: ALL, family: ALL, folder: ALL })
  const [sort, setSort] = useKept('sort', 'used'), [view, setView] = useKept('page-view', 'list'), [open, setOpen] = useState(null), [marked, setMarked] = useState(null)
  const known = useMemo(() => tagsOf(rows).map(([tag]) => tag), [rows])
  const tests = { tag: row => by.tag === ALL || (by.tag === NONE ? !row.tags.length : row.tags.includes(by.tag)), family: row => by.family === ALL || (row.family ?? NONE) === by.family, folder: row => by.folder === ALL || folderOf(row.name) === by.folder }
  /** What every other filter leaves over, for the counts of this one. */
  const but = key => rows.filter(row => (!star || row.star) && matches(row, query) && Object.entries(tests).every(([one, test]) => one === key || test(row)))
  const shown = sorted(but(), sort), current = !marked && rows.find(row => row.name === open), filtered = star || query || Object.values(by).some(value => value !== ALL)
  const clear = () => { setStar(false); setQuery(''); setBy({ tag: ALL, family: ALL, folder: ALL }) }
  const count = (list, read) => [...Map.groupBy(list, read)].map(([key, { length }]) => [key, length]).sort(([, a], [, b]) => b - a)
  const pick = (key, name, found, none) => <Select key={key} className="wn-filter" aria-label={name} align="start"
    value={by[key] === ALL ? 'all' : by[key] === NONE ? 'none' : 'v:' + by[key]} data-set={by[key] !== ALL || undefined}
    onValueChange={value => setBy(old => ({ ...old, [key]: value === 'all' ? ALL : value === 'none' ? NONE : value.slice(2) }))}
    options={[{ value: 'all', label: name }, ...found.filter(([value]) => value !== NONE).map(([value, number]) => ({ value: 'v:' + value, label: (value || '没有文件夹') + ' ' + number })), ...none ? [{ value: 'none', label: none }] : []]} />
  const lone = but('tag').filter(row => !row.tags.length).length, unknown = but('family').filter(row => !row.family).length
  const names = marked && [...marked], chosen = marked && rows.filter(row => marked.has(row.name)), every = shown.length > 0 && marked && shown.every(row => marked.has(row.name))
  function mark(next) {
    if (next.size > 4096) return notify('一次最多整理 4096 个 LoRA')
    setMarked(next)
  }
  function press(row) {
    if (!marked) return setOpen(open === row.name ? null : row.name)
    const next = new Set(marked)
    if (!next.delete(row.name)) next.add(row.name)
    mark(next)
  }
  if (!rows.length) return <div className="wl-bare wl-none"><p>还没有 LoRA</p><Button variant="primary" onClick={() => act.folder('comfyui', 'loras')}>打开文件夹</Button><Button onClick={act.rescan}>重新检查</Button></div>
  const starAll = chosen?.some(row => !row.star)
  return <div className="wn-works wl-library" data-about={current ? '' : undefined} onKeyDown={event => {
    if (event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing) {
      if (marked) setMarked(null)
      else setOpen(null)
    }
  }}>
    {marked ? <div className="wn-filters wl-marking" role="toolbar" aria-label="批量整理"><Small icon="close" label="退出选择" onClick={() => setMarked(null)} /><b>已选 {marked.size} 个</b>
      <Button size="sm" variant="ghost" onClick={() => mark(every ? new Set() : new Set(shown.map(row => row.name)))}>{every ? '取消全选' : '全选'}</Button>
      <span className="wl-ends"><Popup label="标签" end disabled={!marked.size} sheet="wl-tag-sheet" chip="vora-button wl-tag-open" face="打标签">{() => <TagInput autoFocus known={known} has={known.filter(tag => chosen.length && chosen.every(row => row.tags.includes(tag)))} add={tag => act.tune(names, { add: [tag] })} drop={tag => act.tune(names, { drop: [tag] })} />}</Popup>
        <Button disabled={!marked.size} onClick={async () => { if (await act.tune(names, { star: starAll })) notify((starAll ? '已收藏 ' : '已取消收藏 ') + names.length + ' 个') }}>{starAll || !marked.size ? '收藏' : '取消收藏'}</Button></span></div>
      : <div className="wn-filters" role="toolbar" aria-label="筛选"><div className="wn-filter-row" onWheel={event => { if (!event.deltaX && !event.shiftKey) event.currentTarget.scrollLeft += event.deltaY }}>
        <Starred on={star} set={setStar} />{pick('tag', '全部标签', tagsOf(but('tag')), lone && '没有标签 ' + lone)}{pick('family', '全部模型', count(but('family'), row => row.family ?? NONE), unknown && '没有写明 ' + unknown)}{pick('folder', '全部文件夹', count(but('folder'), row => folderOf(row.name)))}
        {filtered && <Button variant="ghost" size="sm" onClick={clear}>清除</Button>}</div>
        <Find value={query} set={setQuery} /><Order value={sort} set={setSort} /><Layout value={view} set={setView} />
        <Tooltip label="批量整理"><Button size="icon" variant="ghost" aria-label="批量整理" onClick={() => { setMarked(new Set()); setOpen(null) }}><Icon name="tasks" size={16} /></Button></Tooltip>
        <Menu align="end" trigger={<Button size="icon" variant="ghost" aria-label="更多"><Icon name="more" size={16} /></Button>} items={[{ label: '打开文件夹', icon: 'folderOpen', onSelect: () => act.folder('comfyui', 'loras') }, { label: '重新检查', icon: 'refresh', onSelect: act.rescan }]} /></div>}
    <div className="wl-body"><ScrollArea className="wl-wall"><div className="wl-entries" data-view={view} data-marking={marked ? '' : undefined}>{view === 'list' && <MenuHighlight />}
      {view === 'list' && shown.length > 0 && <div className="wl-head" aria-hidden="true"><span>名称</span><span className="wl-cell-tags">标签</span><span className="wl-cell-words">触发词</span><span className="wl-cell-family">适用模型</span><span className="wl-cell-size">大小</span><span className="wl-cell-used">最近使用</span></div>}
      {shown.map(row => <Entry key={row.name} {...{ row, view, act }} open={open === row.name} marking={Boolean(marked)} on={marked?.has(row.name) ?? false} press={() => press(row)} />)}
      {!shown.length && <div className="wl-bare wl-none"><p>没有符合的 LoRA</p><Button onClick={clear}>清除筛选</Button></div>}</div></ScrollArea>
      {current && <About key={current.name} row={current} {...{ known, act, visible }} close={() => setOpen(null)} />}</div>
  </div>
}
