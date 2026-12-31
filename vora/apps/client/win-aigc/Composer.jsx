/** The composer renders the selected declaration and remembers each workflow's settings. */
import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { Popup } from '../canvas/board/generate/Popup.jsx'
import { ReferenceButton, ReferenceRow } from '../canvas/board/generate/References.jsx'
import { shake } from '../canvas/board/generate/Notice.jsx'
import { call, readImageFileForImport } from './api.mjs'
import { Loras } from './Picker.jsx'
import { applies, current, issueOf, keep, placeOf, savedOf, switchTo, titleOf, valueOf } from './flows.mjs'
import { MainParams, MoreParams } from './Fields.jsx'
import { glyph, LoraFace, Shot, Small } from './parts.jsx'

const KINDS = [['image', 'makeImage', '图片生成'], ['video', 'makeVideo', '视频生成']]

function Kinds({ kind, onPick }) {
  const [, icon, name] = KINDS.find(row => row[0] === kind)
  return <Popup label="类型" hint={'类型 · ' + name} value={name} rows sheet="wn-pick" face={<><Icon name={icon} size={14} /><span className="board-summary"><span>{name}</span></span><Icon name="chevronDown" size={14} /></>}>
    {close => <div role="radiogroup" aria-label="类型">{KINDS.map(([id, glyph, words]) => <button key={id} type="button" role="radio" className="board-model" data-menu-row="" aria-checked={id === kind} onClick={() => { close(); onPick(id) }}>
      <Icon name={glyph} size={16} /><span><b><span>{words}</span></b></span>{id === kind && <Icon name="check" size={14} />}</button>)}</div>}</Popup>
}

function Flows({ shelves, flow, onPick, bring }) {
  const groups = shelves.map(group => ({ ...group, rows: group.rows.filter(row => row.kind === flow.kind) })).filter(group => group.rows.length)
  const model = !flow.own && flow.model
  const alone = model && groups.some(group => group.rows.length === 1 && group.rows[0].id === flow.id)
  const title = titleOf(flow)
  return <Popup label="工作流" hint={'工作流 · ' + title} value={title} rows sheet="wn-pick wn-flows" chip="board-chip wn-flow-chip" face={<>
    <Icon name={glyph(flow.icon)} size={14} />
    <span className="board-summary">{model && !alone && <span className="wn-model-name">{model.name}</span>}<span>{alone ? model.name : flow.name}</span></span>
    <Icon name="chevronDown" size={14} /></>}>
    {close => <><div className="board-sheet-scroll" role="radiogroup" aria-label="工作流">{groups.map(({ key, name, rows }) => <section key={key}><p className="vora-menu-label">{name}</p>{rows.map(row => { const off = issueOf(row)
      return <div key={row.id} className="wn-flow"><button type="button" role="radio" className="board-model" data-menu-row="" aria-checked={row.id === flow.id} aria-disabled={off ? true : undefined} data-disabled={off ? true : undefined} onClick={() => { if (!off) { close(); onPick(row) } }}>
        <Icon name={glyph(row.icon)} size={18} /><span><b><span>{row.name}</span></b><small>{off || row.about}</small></span>{row.id === flow.id && <Icon name="check" size={14} />}</button>
        {row.editable && <Small icon="edit" size={14} label="编辑" onClick={() => { close(); bring(row) }} />}</div> })}</section>)}</div>
      <footer><button type="button" className="board-row" data-menu-row="" onClick={() => { close(); bring(null) }}><Icon name="upload" size={16} /><span>导入工作流</span></button></footer></>}</Popup>
}

const labels = { searchNodes: '搜索图片', onCanvas: '最近的图片', nothingToAdd: '还没有图片', referenceNone: '没有符合的图片', upload: '从电脑选择', locate: '查看图片', swapFrames: '交换两张图' }
const say = (key, args) => key === 'takeReference' ? '移除' + args.name : labels[key]
const Preview = ({ item }) => <Shot item={item} />

/** @param {object} props Slots for a workflow or its preview, sharing import, selection and swapping. */
export function Inputs({ dropRef, flow, inputs, change, pictures, look, notify, busy, setBusy, trial }) {
  const file = useRef(null), slot = useRef(null), pending = useRef(false)
  const give = (key, item) => change(old => {
    const next = { ...old }
    if (item) next[key] = item
    else delete next[key]
    return next
  })
  const swap = (a, b) => change(old => {
    const next = { ...old }
    delete next[a]; delete next[b]
    if (old[b]) next[a] = old[b]
    if (old[a]) next[b] = old[a]
    return next
  })
  async function take(files, key) {
    if (pending.current || !files.length) return
    pending.current = true
    setBusy(true)
    const slots = key ? [key] : flow.inputs.map(row => row.key).sort((a, b) => Boolean(inputs[a]) - Boolean(inputs[b]))
    try {
      for (const [i, one] of [...files].slice(0, slots.length).entries()) {
        const { asset } = await call('assets/import', { ...await readImageFileForImport(one), ...(trial && { trial }) })
        give(slots[i], asset)
      }
      if (files.length > slots.length) notify('只放入了前 ' + slots.length + ' 张图')
    } catch (error) { notify(error.message) }
    finally { pending.current = false; setBusy(false) }
  }
  useImperativeHandle(dropRef, () => ({ take }))
  const refs = flow.inputs.filter(input => inputs[input.key]).map(input => ({
    ...inputs[input.key], edge: input.key, slot: input.key, tag: input.label, label: input.label,
  }))
  return <div className="wn-inputs" aria-busy={busy} onDragOver={event => event.preventDefault()} onDrop={event => {
    event.preventDefault()
    event.stopPropagation()
    void take(event.dataTransfer.files, event.target.closest('[data-slot]')?.dataset.slot)
  }}>
    <ReferenceRow say={say} references={refs} preview={Preview} onSwap={swap} onRemove={row => give(row.slot, null)} onLocate={row => look(row.id)}
      places={flow.inputs.map(({ key, label }) => ({ slot: key, name: label, add: <span data-slot={key}><ReferenceButton say={say} preview={Preview}
        label={'加' + label} name={label} others={() => pictures.map(item => ({ ...item, label: item.prompt || item.workflow?.name || '图片' }))}
        onPick={item => give(key, item)} onUpload={() => { slot.current = key; file.current.click() }} /></span> }))} />
    <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/bmp" hidden onChange={event => { void take(event.target.files, slot.current); event.target.value = '' }} />
  </div>
}

/** @param {object} props Submission keeps a draft intact until the queue acknowledges it. */
export function Composer({ flows, flow, draft, setDraft, loras, pictures, focus, act, blocked, sending, timings }) {
  const { params, inputs } = savedOf(draft, flow)
  const [over, setOver] = useState(false), [busy, setBusy] = useState(false)
  const field = useRef(null), go = useRef(null), images = useRef(null)
  useEffect(() => { field.current?.focus({ preventScroll: true }) }, [flow.id, focus])
  const update = change => setDraft(old => keep(old, flow, change(savedOf(old, flow))))
  const param = (key, value) => update(old => ({ params: { ...old.params, [key]: value } }))
  const pick = next => {
    if (!next) return act.notify('没有可用的工作流')
    setDraft(old => switchTo(old, flow, next))
  }
  const empty = flow.inputs.find(input => input.required && !inputs[input.key])
  const issue = issueOf(flow)
  const why = issue || blocked || (busy ? '正在放入图片' : empty ? '先加' + empty.label : flow.prompt?.required && !draft.prompt.trim() ? '先写提示词' : '')
  async function press() {
    if (sending) return
    if (why) {
      shake(go.current)
      if (blocked) act.remedy(flow).run()
      else act.notify(why)
      return
    }
    if (await act.send(flow, { prompt: draft.prompt, inputs, params })) setDraft(old => {
      if (old !== draft) return old
      return keep({ ...old, prompt: '' }, flow, { inputs: {} })
    })
  }
  const lora = flow.params.find(spec => spec.type === 'loras' && placeOf(spec) !== 'hidden' && applies(flow, spec, params))
  const chosen = lora ? valueOf(lora, params) : [], names = chosen.map(row => act.loraName(row.name))
  function addWords(words) {
    const prompt = draft.prompt.trim() ? draft.prompt.trimEnd().replace(/[，,]$/, '') + '，' + words : words
    if (prompt.length > 10000) return act.notify('加上触发词后提示词超过 10000 字，请先缩短提示词')
    setDraft(old => ({ ...old, prompt }))
  }
  const editor = lora && <Loras prompt={draft.prompt} addWords={flow.prompt && addWords} loras={loras} model={flow.model} act={act} most={lora.max} chosen={chosen} onChange={next => param(lora.key, next)} />
  const accepts = event => flow.inputs.length && !issue && event.dataTransfer.types.includes('Files')
  return <div className="wn-box vora-composer-surface" data-over={over || undefined}
    onDragOver={event => { if (accepts(event)) { event.preventDefault(); setOver(true) } }}
    onDragLeave={() => setOver(false)} onDropCapture={() => setOver(false)}
    onDrop={event => {
      event.preventDefault()
      if (accepts(event)) void images.current.take(event.dataTransfer.files)
    }}>
    {flow.inputs.length > 0 && !issue && <Inputs dropRef={images} {...{ flow, inputs, pictures, busy, setBusy }} look={act.look} notify={act.notify}
      change={fn => update(old => ({ inputs: fn(old.inputs) }))} />}
    {flow.prompt && <textarea ref={field} className="wn-words" rows={1} value={draft.prompt} aria-label="提示词" placeholder={flow.prompt.hint} maxLength={10000}
      onChange={event => { const prompt = event.target.value; setDraft(old => ({ ...old, prompt })) }}
      onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void press() } }} />}
    <footer>
      <Kinds kind={flow.kind} onPick={kind => pick(current(flows, draft, kind))} />
      <i className="wn-line" aria-hidden="true" />
      <Flows shelves={act.shelves} flow={flow} onPick={pick} bring={act.bring} />
      {!issue && <MainParams {...{ flow, params, timings }} onChange={param} />}
      {!issue && lora && placeOf(lora) === 'main' && <Popup label={lora.label} hint={names.join('、') || lora.label} value={names.join('、')} sheet="wn-lora-sheet" chip="board-chip wn-lora-chip" face={<>{names.length ? <span className="wn-stack">{chosen.slice(0, 3).map(({ name }) => <LoraFace key={name} sample={act.loraInfo.get(name)?.sample} />)}</span> : <Icon name="layers" size={14} />}
        <span className="board-summary"><span>{names.length > 1 ? names.length + ' 个 LoRA' : names[0] ?? lora.label}</span></span><Icon name="chevronDown" size={14} /></>}>
        {() => editor}</Popup>}
      <span className="board-editor-end">{!issue && <MoreParams {...{ flow, params }} onChange={param}
        onReset={() => update(old => ({ params: Object.fromEntries(Object.entries(old.params).filter(([key]) => flow.params.some(spec => spec.key === key && placeOf(spec) === 'main'))) }))}>
        {lora && placeOf(lora) === 'more' && <div className="wn-lora-sheet">{editor}</div>}
      </MoreParams>}
        <Tooltip label={why || '生成'} keys={why || !flow.prompt ? undefined : ['Enter']}><Button ref={go} size="icon" variant="primary" className="wn-go" aria-label={why || '生成'} busy={sending} aria-disabled={blocked || issue || busy ? true : undefined} data-hold={why ? true : undefined} onClick={press}><Icon name="arrowUp" size={18} /></Button></Tooltip></span>
    </footer>
  </div>
}
