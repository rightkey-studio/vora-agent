/** Only labels, placement and required flags leave the editor. The core owns the graph and trial. */
import { useEffect, useRef, useState } from 'react'
import { Button, Dialog, Input, Select } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { call, isAbort } from './api.mjs'
import { Inputs } from './Composer.jsx'
import { Field } from './Fields.jsx'
import { placeOf, shownIn, submission } from './flows.mjs'
import { Shot } from './parts.jsx'

const PLACES = [{ value: 'main', label: '外面' }, { value: 'more', label: '更多参数' }, { value: 'hidden', label: '不显示' }]
const NEEDS = [{ value: 'yes', label: '必填' }, { value: 'no', label: '选填' }]
const fieldsOf = flow => ({
  name: flow.name,
  inputs: Object.fromEntries(flow.inputs.map(({ key, label, required }) => [key, { label, required }])),
  params: Object.fromEntries(flow.params.map(spec => [spec.key, { label: spec.label, group: placeOf(spec) }])),
})

function Pick({ onPick, busy, issue }) {
  const input = useRef(null)
  async function pick(file) {
    if (!file || busy) return
    if (!/\.json$/i.test(file.name)) return issue('请在 ComfyUI 里用「导出（API）」保存 JSON 文件')
    if (!file.size || file.size > 1024 * 1024) return issue('请选择不超过 1 MB 的工作流文件')
    try { onPick({ name: file.name.slice(0, -5).trim().slice(0, 64) || '我的工作流', json: await file.text() }) }
    catch (error) { issue('无法读取工作流文件，请重新选择') }
  }
  return <>
    <button type="button" className="wn-drop" onClick={() => input.current.click()} disabled={busy}
      onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void pick(event.dataTransfer.files[0]) }}>
      <Icon name="upload" size={22} /><b>{busy ? '正在检查' : '选择工作流文件'}</b>
      <small>在 ComfyUI 里用「导出（API）」存下来的 JSON</small>
    </button>
    <input ref={input} type="file" accept=".json,application/json" hidden onChange={event => { void pick(event.target.files[0]); event.target.value = '' }} />
  </>
}

function Lacking({ rows, again, busy }) {
  return <section className="wn-lacking"><h3>这台电脑还缺 {rows.length} 样东西</h3>
    <ul>{rows.map(({ type, name, where }) => <li key={where + name}><Icon name={type === 'node' ? 'puzzle' : 'model'} size={16} />
      <div><b>{name}</b><small>{where}</small></div></li>)}</ul>
    <Button busy={busy} onClick={again}>重新检查</Button></section>
}

function Found({ flow, setFlow, origin, models }) {
  function section(list, title, options) {
    const input = list === 'inputs'
    if (!flow[list].length) return null
    return <><h3>{title}</h3><ul>{flow[list].map(item => {
      const from = origin[item.key], value = input ? item.required ? 'yes' : 'no' : placeOf(item)
      const change = patch => setFlow(old => ({ ...old, [list]: old[list].map(row => row.key === item.key ? { ...row, ...patch } : row) }))
      return <li key={item.key} data-off={value === 'hidden' || undefined}>
        <Input value={item.label} aria-label={'名称，' + from} maxLength={64} onChange={event => change({ label: event.target.value })} />
        <small title={from}>{from}</small>
        <Select aria-label={item.label + (input ? '是否必填' : '放在哪')} value={value} options={options}
          onValueChange={next => change(input ? { required: next === 'yes' } : { group: next })} />
      </li>
    })}</ul></>
  }
  return <div className="wn-found">
    <label className="wn-called"><span>名称</span><Input value={flow.name} maxLength={64} onChange={event => setFlow({ ...flow, name: event.target.value })} /></label>
    {section('inputs', '输入', NEEDS)}
    {flow.inputs.some(item => !item.required) && <p>选填的图片留空时，使用 1 × 1 透明图。</p>}
    {section('params', '参数', PLACES)}
    {models.length > 0 && <><h3>模型（不显示）</h3>{models.map((model, index) => <p key={index}>{model}</p>)}</>}
  </div>
}

function Preview({ flow, id, result, params, setParams, prompt, setPrompt, inputs, setInputs, pictures, look, notify, busy, setBusy }) {
  const field = open => spec => <Field key={spec.key} {...{ spec, params, open }} onChange={(key, value) => setParams(old => ({ ...old, [key]: value }))} />
  const more = shownIn(flow, params, 'more')
  return <section className="wn-preview" aria-label="预览"><h3>用起来是这样</h3>
    {flow.inputs.length > 0 && <Inputs {...{ flow, inputs, pictures, look, notify, busy, setBusy }} change={setInputs} trial={id} />}
    {flow.prompt && <textarea className="wn-words" rows={2} value={prompt} aria-label="提示词" placeholder={flow.prompt.hint}
      maxLength={10000} onChange={event => setPrompt(event.target.value)} />}
    {shownIn(flow, params, 'main').map(field(true))}
    {more.length > 0 && <><h3>更多参数</h3>{more.map(field(false))}</>}
    {result && <figure><button type="button" aria-label="查看试跑结果" onClick={() => look(result.asset_id)}><Shot item={{ id: result.asset_id, kind: 'image' }} /></button>
      <figcaption><Icon name="check" size={14} />试跑成功，用时 {Math.round((result.finished_at - result.started_at) * 10) / 10} 秒</figcaption></figure>}
  </section>
}

/** @param {object} props A new dialog owns a single checked import until unmount, including late file reads. */
export function Import({ given, close, done, drop, act, pictures }) {
  const [file, setFile] = useState(null), [draft, setDraft] = useState(null), [flow, setFlow] = useState(null)
  const [checking, setChecking] = useState(false), [issue, setIssue] = useState(''), [writing, setWriting] = useState(false)
  const [params, setParams] = useState({}), [inputs, setInputs] = useState({}), [prompt, setPrompt] = useState('')
  const [job, setJob] = useState(null), [busy, setBusy] = useState(false)
  const [picture, look] = useState(null)
  const running = ['running', 'queued'].includes(job?.status), result = job?.status === 'succeeded' && job
  const ready = result || given, id = draft?.id
  useEffect(() => {
    if (!given && !file) return
    let closed = false, token
    const release = () => call('workflows/close', { id: token }).catch(error => act.notify(error.message))
    setChecking(true)
    setIssue('')
    const request = given ? call('workflows/edit', { id: given.id, hash: given.content_hash }) : call('workflows/inspect', file)
    request.then(value => {
      token = value.id
      if (closed) { if (token) void release(); return }
      setDraft(value)
      setFlow(value.flow)
      setPrompt(value.prompt ?? '')
    }).catch(error => { if (!closed) setIssue(error.message) }).finally(() => { if (!closed) setChecking(false) })
    return () => { closed = true; if (token) void release() }
  }, [file, given])

  function update(next) {
    setJob(next)
    setIssue(next.error_detail || (next.status === 'canceled' ? '试跑已取消' : ''))
  }
  useEffect(() => {
    if (!running || issue) return
    const abort = new AbortController()
    const timer = setTimeout(() => {
      call('workflows/status', { id }, abort.signal).then(update).catch(error => { if (!isAbort(error)) setIssue(error.message) })
    }, 700)
    return () => { clearTimeout(timer); abort.abort() }
  }, [id, job, issue])

  async function submit(remove = false) {
    if (writing || running || busy) return
    const fields = fieldsOf(flow), missing = flow.inputs.find(item => item.required && !inputs[item.key])
    if (!ready && missing) return setIssue('先加' + missing.label)
    setWriting(true)
    setIssue('')
    try {
      if (remove) {
        await call('workflows/delete', { id })
        drop(id)
      } else if (ready) {
        const saved = await call('workflows/save', { id, fields })
        done(saved.flow)
      } else {
        const data = submission(flow, { prompt, inputs, params })
        update(await call('workflows/trial', { id, fields, prompt: data.prompt, inputs: data.inputs, params: data.params }))
      }
    } catch (error) { setIssue(error.message) }
    finally { setWriting(false) }
  }
  const bare = flow && [flow.name, ...flow.inputs.map(one => one.label), ...flow.params.map(spec => spec.label)].some(name => !name.trim())
  const cancel = () => { if (!writing || !ready) close() }
  return <Dialog open dirty={Boolean(flow) && !(writing && ready)} onOpenChange={open => { if (!open) cancel() }} className={'wn-import' + (flow ? ' wn-import-set' : '')}
    title={given ? '编辑工作流' : '导入工作流'} footer={flow ? <>
      {given && <Button variant="ghost" className="wn-left" disabled={writing} onClick={() => submit(true)}>删除</Button>}
      {issue ? <span className="wn-import-error" role="alert">{issue}</span>
        : running && <span className="wn-trying" role="status"><i className="wn-bar" data-wait={job.progress == null || job.status === 'queued' || undefined}
          style={{ '--part': job.progress / 100 }} />{job.status === 'queued' ? job.queue_reason || '正在排队' : '正在试跑'}</span>}
      <Button onClick={cancel}>取消</Button>
      {running && issue ? <Button onClick={() => setIssue('')}>重新检查</Button>
        : <Button variant="primary" busy={writing || running || busy} disabled={bare} onClick={() => submit()}>{ready ? '保存' : '试跑一次'}</Button>}
    </> : undefined}>
    {flow ? <div className="wn-import-body board-frame" inert={writing || running ? '' : undefined}>
      <Found {...{ flow, setFlow, origin: draft.origin, models: draft.models }} />
      <Preview {...{ flow, id, result, params, setParams, prompt, setPrompt, inputs, setInputs, pictures, busy, setBusy }}
        look={look} notify={setIssue} />
      {picture && <Dialog open title="预览图片" className="wn-trial-picture" onOpenChange={open => { if (!open) look(null) }}>
        <Shot item={{ id: picture, kind: 'image' }} original />
      </Dialog>}
    </div> : <>
      {draft?.missing ? <Lacking rows={draft.missing} busy={checking} again={() => setFile({ ...file })} />
        : given ? checking && <p role="status">正在读取</p> : <Pick busy={checking} onPick={setFile} issue={setIssue} />}
      {issue && <p className="wn-import-error" role="alert">{issue}</p>}
    </>}
  </Dialog>
}
