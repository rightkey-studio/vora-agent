/** What one call was told, what it could use, how it was set and how it went, while it goes on and afterwards (DESIGN.md §7.11). */
import React, { useEffect, useMemo, useState } from 'react'
import { Button, Dialog, ScrollArea, Segmented, Select, Textarea, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { SettingRow } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { explain } from '../voice/reasons.mjs'
import { CALL_FIELDS, wordsOf } from '../voice/call-settings.mjs'
import { addedLater, count, measure, plain, readEntries, seconds } from './reading.mjs'
import { calls } from './store.mjs'
import { showCall, useShownCall, useTrace } from './trace.mjs'
import '../workspace/workspace.css'
import './details.css'

const labels = {
  zh: {
    title: name => `与 ${name} 的通话`, close: '关闭', view: '查看', copy: '复制全部', copied: '已复制', copyFailed: '复制失败', loading: '读取中', none: '没有这通电话的记录', empty: '还没有事件',
    views: { events: '过程', context: '上下文', tools: '工具', settings: '设置' }, scope: '范围', main: '要点', all: '全部',
    answer: (many, usual) => `接话 ${many} 次，通常等 ${usual} 秒`, stop: (tries, stops, usual) => `说话时被插话 ${tries} 次，停下 ${stops} 次` + (usual ? `，通常用 ${usual} 秒` : ''), during: '伙伴正在说',
    app: '发出', moss: '收到', persona: '人设和通话规则', background: '背景资料', manner: '接话说明', greeting: '接通后的第一个要求', later: '通话中补充的', of: (size, limit) => `${size.toLocaleString()} / ${limit.toLocaleString()} 字`, size: size => `${size.toLocaleString()} 字`,
    partner: '交给伙伴', partnerHint: 'MOSS 自带的能力，不在工具列表里。它答不了的事由它决定何时交出，伙伴用自己的模型和工具去办', used: many => `用过 ${many} 次`, sync: '等结果再说话', async: '边等边聊', parameters: '参数',
    model: '模型', voice: '音色', byMoss: 'MOSS 默认', receipts: 'MOSS 的回执',
    send: '发送', event: '发给 MOSS 的事件', template: '常用事件', pick: '选一个事件', sent: '已发出', notSent: '没有发出，线路不通', invalid: '不是有效的 JSON', refused: '这个事件由通话库管理，不能手动发',
  },
  en: {
    title: name => 'Call with ' + name, close: 'Close', view: 'View', copy: 'Copy all', copied: 'Copied', copyFailed: 'Copy failed', loading: 'Loading', none: 'This call was not logged', empty: 'No events yet',
    views: { events: 'Events', context: 'Context', tools: 'Tools', settings: 'Settings' }, scope: 'Scope', main: 'Main', all: 'All',
    answer: (many, usual) => `Answered ${many} times, usually after ${usual} s`, stop: (tries, stops, usual) => `Spoken over ${tries} times, stopped ${stops} times` + (usual ? `, usually within ${usual} s` : ''), during: 'While the partner spoke',
    app: 'Sent', moss: 'Received', persona: 'Persona and call rules', background: 'Background', manner: 'When to speak', greeting: 'First request', later: 'Added during the call', of: (size, limit) => `${size.toLocaleString()} / ${limit.toLocaleString()} characters`, size: size => `${size.toLocaleString()} characters`,
    partner: 'Hand over to the partner', partnerHint: 'Built into MOSS, not a tool on the list. MOSS decides when to hand over what it cannot answer, and the partner works with its own model and tools', used: many => `Used ${many} times`, sync: 'Waits for the result', async: 'Talks while waiting', parameters: 'Parameters',
    model: 'Model', voice: 'Voice', byMoss: 'MOSS default', receipts: 'What MOSS confirmed',
    send: 'Send', event: 'Event for MOSS', template: 'Common events', pick: 'Choose an event', sent: 'Sent', notSent: 'Not sent. The line is down', invalid: 'Not valid JSON', refused: 'The call library manages this event itself',
  },
}
const VIEWS = ['events', 'context', 'tools', 'settings']
const PERSONA_LIMIT = 8000, INSTRUCTIONS_LIMIT = 16_000, MANNER_LIMIT = 4000
const RECEIPTS = ['session_attached', 'session.updated', 'media.input.configured', 'media.output.configured', 'voice_changed']
const templates = [
  ['照读一句话', 'Read a line aloud', { action: 'response.create', response: { speech: '你好，这是一句测试。', interrupt: true } }],
  ['按要求说一句', 'Speak as told', { action: 'response.create', response: { instructions: '用一句话介绍你自己', interrupt: true } }],
  ['切换音色', 'Change the voice', { action: 'change_voice', voice_name: '' }],
  ['改开口门槛', 'Speech threshold', { action: 'media.input.configure', vad_threshold: 0.5 }],
  ['改语速和音量', 'Speed and volume', { action: 'media.output.configure', speed: 1.2, volume_db: 0 }],
  ['改接话方式', 'When to speak', { action: 'session.update', session: { scenario: { preset: 'cautious', description: '' } } }],
  ['悄悄补充事实', 'Add a fact', { action: 'session.thinking.append', content: '' }],
  ['追加要求', 'Add an instruction', { action: 'session.instructions.append', content: '' }],
  ['停下这句', 'Stop talking', { action: 'response.cancel' }],
]
const size = text => Array.from(text).length
const pretty = value => JSON.stringify(value, null, 2)
const clock = ms => { const at = Math.floor(ms / 100); return String(Math.floor(at / 600)).padStart(2, '0') + ':' + String(Math.floor(at / 10) % 60).padStart(2, '0') + '.' + at % 10 }

function Event({ row, t }) {
  const [open, setOpen] = useState(false)
  const body = React.useId()
  return <li className="context-row">
    <button type="button" className="context-head call-event" aria-expanded={open} aria-controls={body} onClick={() => setOpen(!open)}>
      <Icon name="chevronRight" size={14} /><time>{clock(row.at)}</time><span>{t[row.from]}</span>
      <span className="context-name">{row.label || row.action}{row.during && <b>{t.during}</b>}</span>
      <span className="context-preview">{open ? '' : row.gist}</span>
    </button>
    {open && <div id={body} className="context-body"><pre>{pretty(row.event)}</pre></div>}
  </li>
}

function Events({ entries, scope, lang, t }) {
  const rows = useMemo(() => readEntries(entries, lang), [entries, lang])
  const { answers, answer, tries, stops, stop } = useMemo(() => measure(entries), [entries])
  const shown = scope === 'all' ? rows : rows.filter(row => row.label)
  return <>
    {answers + tries > 0 && <p className="context-note">{[answers && t.answer(answers, seconds(answer)), tries && t.stop(tries, stops, stop === null ? '' : seconds(stop))].filter(Boolean).join(lang === 'en' ? '. ' : '；')}</p>}
    {shown.length ? <ul>{shown.map(row => <Event key={row.key} row={row} t={t} />)}</ul> : <p className="setting-empty">{t.empty}</p>}
  </>
}

function Part({ title, note, children }) {
  return <section className="call-part"><header><h3>{title}</h3>{note && <small>{note}</small>}</header>{children}</section>
}

function Told({ call: { session, greeting }, entries, lang, t }) {
  const manner = session.scenario?.description, later = readEntries(addedLater(entries), lang)
  return <>
    <Part title={t.persona} note={t.of(size(session.persona.prompt), PERSONA_LIMIT)}><pre>{session.persona.prompt}</pre></Part>
    <Part title={t.background} note={t.of(size(session.instructions), INSTRUCTIONS_LIMIT)}><pre>{session.instructions}</pre></Part>
    {manner && <Part title={t.manner} note={t.of(size(manner), MANNER_LIMIT)}><pre>{manner}</pre></Part>}
    <Part title={t.greeting} note={t.size(size(greeting))}><pre>{greeting}</pre></Part>
    {later.length > 0 && <Part title={t.later}><ul>{later.map(row => <Event key={row.key} row={row} t={t} />)}</ul></Part>}
  </>
}

function Tools({ call, entries, t }) {
  return <>
    {call.session.tools.map(({ name, description, parameters, execution_mode: mode = 'sync' }) => <Part key={name} title={name} note={[t[mode === 'sync' ? 'sync' : 'async'], t.used(count(entries, 'response.function_call_arguments.done', name))].join(' · ')}>
      <p>{description}</p>
      {Object.keys(parameters?.properties ?? {}).length > 0 && <pre>{pretty(parameters)}</pre>}
    </Part>)}
    <Part title={t.partner} note={t.used(count(entries, 'session.delegation.created'))}><p>{t.partnerHint}</p></Part>
  </>
}

function Held({ call, entries, lang, t }) {
  const receipts = RECEIPTS.map(action => entries.findLast(({ from, event }) => from === 'moss' && event.action === action)?.event).filter(Boolean)
  return <>
    <SettingRow label={t.model}><span>{call.model}</span></SettingRow>
    <SettingRow label={t.voice}><span>{call.voice?.name ?? t.byMoss}</span></SettingRow>
    {CALL_FIELDS.filter(key => key !== 'manner').map(key => { const { label, value } = wordsOf(key, call.settings[key], lang); return <SettingRow key={key} label={label}><span>{value}</span></SettingRow> })}
    {receipts.length > 0 && <Part title={t.receipts}><pre>{receipts.map(pretty).join('\n\n')}</pre></Part>}
  </>
}

function Sender({ lang, t }) {
  const notify = useToast()
  const [text, setText] = useState(''), [chosen, setChosen] = useState(), [error, setError] = useState('')
  function pick(index) { setChosen(index); setText(pretty(templates[index][2])); setError('') }
  function send() {
    let event
    try { event = JSON.parse(text) } catch { return setError(t.invalid) }
    try { notify(calls.send(event) ? t.sent : t.notSent) } catch { setError(t.refused) }
  }
  return <div className="call-sender">
    <Textarea aria-label={t.event} placeholder={t.event} spellCheck={false} rows={4} value={text} aria-invalid={Boolean(error)} onChange={event => { setText(event.target.value); setError('') }} />
    <div><Select aria-label={t.template} placeholder={t.pick} side="top" align="start" value={chosen} options={templates.map(([zh, en], index) => ({ value: String(index), label: lang === 'en' ? en : zh }))} onValueChange={pick} />
      {error && <small role="alert">{error}</small>}<Button variant="primary" disabled={!text.trim()} onClick={send}>{t.send}</Button></div>
  </div>
}

function Details({ id, lang }) {
  const t = labels[lang], notify = useToast(), trace = useTrace()
  const [kept, setKept] = useState(null), [failed, setFailed] = useState('')
  const [view, setView] = useState(VIEWS[0]), [scope, setScope] = useState('main')
  const now = trace?.call.id === id ? trace : null
  useEffect(() => {
    if (now) return
    window.vora.request('voice/calls/get', { id }).then(setKept, ({ code }) => setFailed(code === 'not-found' ? t.none : explain(lang, code)))
  }, [id, Boolean(now)])
  const shown = now ?? kept
  const copy = () => navigator.clipboard.writeText(plain(shown.call, shown.entries)).then(() => notify(t.copied), () => notify(t.copyFailed))
  return <Dialog open className="call-details" title={shown ? t.title(shown.call.name) : t.view} closeLabel={t.close} onOpenChange={open => { if (!open) showCall(null) }}>
    {!shown ? <p className="setting-empty" role={failed ? 'alert' : 'status'}>{failed || t.loading}</p> : <>
      <div className="call-views">
        <Segmented label={t.view} value={view} onValueChange={setView} options={VIEWS.map(value => ({ value, label: t.views[value] }))} />
        {view === 'events' && <Segmented label={t.scope} value={scope} onValueChange={setScope} options={['main', 'all'].map(value => ({ value, label: t[value] }))} />}
        <Tooltip label={t.copy}><Button size="icon" variant="ghost" aria-label={t.copy} onClick={copy}><Icon name="copy" size={16} /></Button></Tooltip>
      </div>
      <ScrollArea className="context-scroll"><div className="context-list" key={view}>
        {view === 'events' && <Events {...{ scope, lang, t }} entries={shown.entries} />}
        {view === 'context' && <Told {...shown} {...{ lang, t }} />}
        {view === 'tools' && <Tools {...shown} t={t} />}
        {view === 'settings' && <Held {...shown} {...{ lang, t }} />}
      </div></ScrollArea>
      {view === 'events' && now?.live && <Sender {...{ lang, t }} />}
    </>}
  </Dialog>
}

/** Mounted once, over the app. */
export function CallDetails({ lang }) {
  const id = useShownCall()
  return id && <Details key={id} {...{ id, lang }} />
}
