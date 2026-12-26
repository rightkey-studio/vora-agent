/** Mock of 群聊. Product components and tokens are imported; only layout and new parts are written here. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Popover } from 'radix-ui'
import { Button, Composer, Dialog, Input, Keys, Menu, ScrollArea, Segmented, Select, Tooltip, UIProvider, WorkingLamp, useToast } from '../../../packages/ui/index.jsx'
import { SettingGroup, SettingRow } from '../../../packages/ui/settings.jsx'
import { Viewer, ViewerPicture } from '../../../packages/ui/viewer.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { attachMenuHighlight } from '../../../packages/ui/menu-highlight.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import '../../../apps/client/partners/partners.css'
import { CrewBadge, CrewFace } from '../../../apps/client/partners/crew.jsx'
import '../../../apps/client/shell.css'
import '../../../apps/client/conversation/conversation.css'
import '../../../apps/client/task.css'
import '../../../apps/client/conversation/work.css'
import '../../../apps/client/projects/projects.css'
import '../../canvas-nav-ui/mock.css'
import './mock.css'
import '../../../apps/client/canvas/canvas.css'
import { strings } from '../../../apps/client/locale.mjs'
import { text } from '../../../apps/client/canvas/text.mjs'
import images from 'mock-images'
import { PRESETS, PROJECTS, SAMPLES, TEAM, judge, mentioned, nameOf, newGroups, partner, parts, replyOf, sceneOf, siteTalk } from './data.mjs'

const Face = ({ who }) => <PartnerAvatar partner={partner(who)} />
const Small = ({ icon, label, ...props }) => <Button size="icon" variant="ghost" aria-label={label} {...props}><Icon name={icon} size={14} /></Button>
/** A group's picture, the size of its place. Without one it wears its members, four at most. */
function GroupFace({ avatar, members }) {
  const [kind, icon, hue] = avatar.split(':')
  if (kind === 'icon') return <span className="gc-tile" data-kind="icon" style={{ '--hue': hue }} aria-hidden="true"><Icon name={icon} /></span>
  if (avatar) return <span className="gc-tile" aria-hidden="true"><img src={avatar} alt="" /></span>
  return <span className="gc-tile" data-kind="faces" data-count={Math.min(4, members.length)} aria-hidden="true">{members.length ? members.slice(0, 4).map(id => <Face key={id} who={id} />) : <Icon name="chat" />}</span>
}

/** The product's own words, so the sidebar here is always the one that ships. */
const t = strings.zh, mode = text.zh
function Rail({ groups, view, go, states, state, create }) {
  const layer = useRef(null)
  useLayoutEffect(() => attachMenuHighlight(layer.current.parentElement, layer.current), [])
  const job = state.jobs.find(row => row.done < row.total)
  return <aside className="side-rail"><Segmented className="mode-switch" label={mode.mode} value="work" onValueChange={() => {}} options={[['canvas', mode.canvasMode], ['work', mode.workMode]].map(([value, label]) => ({ value, label: <Tooltip label={label} side="bottom"><span className="mode-face"><Icon name={value} size={16} /><b>{label}</b></span></Tooltip> }))} />
    <ScrollArea className="rail-scroll">
    <div id="task-create"><Button id="new" className="task-new" variant="ghost"><Icon name="addCircle" size={16} absoluteStrokeWidth={false} /><span>{t.newProjectChat}</span><kbd aria-hidden="true">⌘N</kbd></Button></div>
    <nav className="nav-rows" aria-label="工作"><span ref={layer} className="vora-highlight" aria-hidden="true" />
      {[['tasks', t['dsh-workbench']], ['more', t.more]].map(([icon, name]) => <Button key={name} variant="ghost" className="nav-row" data-menu-row=""><Icon name={icon} size={16} absoluteStrokeWidth={false} /><span>{name}</span></Button>)}</nav>
    <section className="side-group" aria-label="群聊"><Button className="side-group-toggle" variant="ghost">群聊<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
      <div className="mock-group-actions"><Small icon="plus" label="新建群聊" onClick={create} /></div>
      {groups.map(row => { const { talk, asks } = states[row.id], last = talk.findLast(item => item.text); return <div key={row.id} className="partner-item"><Button variant="ghost" className="partner-row" aria-current={view === row.id ? 'page' : undefined} onClick={() => go(row.id)}>
        <GroupFace {...row} /><span className="partner-label"><span><span>{row.name}</span>{asks.length ? <small className="gc-wants">等你</small> : last && <small>{row.at}</small>}</span>
          <small>{last ? (last.by === 'me' ? '' : nameOf(last.by) + '：') + last.text : '还没有消息'}</small></span></Button></div> })}</section>
    <section className="side-group" aria-label="伙伴"><Button className="side-group-toggle" variant="ghost">伙伴<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
      <div className="mock-group-actions"><Small icon="plus" label="新建伙伴" /></div>
      {TEAM.map(row => <div key={row.id} className="partner-item"><Button variant="ghost" className="partner-row"><Face who={row.id} /><span className="partner-label"><span><span>{row.name}</span>
        {job?.who === row.id ? <WorkingLamp label="正在工作" /> : <small>{row.at}</small>}</span><small>{job?.who === row.id ? job.title : row.last}</small></span></Button></div>)}</section>
    <section className="side-group"><Button className="side-group-toggle" variant="ghost">项目<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
      {PROJECTS.map(([id, name]) => <div key={id} className="project-item"><div className="project-head"><Button variant="ghost" className="nav-row"><Icon name="folder" size={16} /><span>{name}</span><Icon name="chevronDown" size={12} className="project-chevron" /></Button></div>
        {id === 'agent' && state.jobs.length > 0 && <div className="project-chats">{state.jobs.map(row => <div key={row.id} className="chat-item"><Button variant="ghost" className="nav-row" aria-current={view === 'job:' + row.id ? 'page' : undefined} onClick={() => go('job:' + row.id)}>
          <CrewFace partner={partner(row.who)} /><span>{row.title}</span>{row.done < row.total && <WorkingLamp label="正在工作" />}</Button></div>)}</div>}</div>)}</section>
  </ScrollArea><div className="rail-bottom"><div className="mock-account gc-account"><b>Castle</b></div></div></aside>
}

const Words = ({ text }) => parts(text).map((part, index) => part[0] === '@' && part.length > 1 ? <b key={index} className="gc-at">{part}</b> : part)

const STATES = { done: ['已回答', 'check'], typing: ['正在输入'], later: ['稍后回复'], yes: ['决定回答'], no: ['决定不回'], unread: ['还没读'] }
/** Where a reader stands: what it decided, then what became of that. */
const stateOf = (row, read, talk) => { const said = talk.find(item => item.to === row.id && item.by === read.who)
  return read.state !== 'yes' ? 'no' : !said ? 'yes' : said.typing === 'later' ? 'later' : said.typing ? 'typing' : 'done' }
const Mark = ({ state }) => <span className="gc-mark" data-state={state}>{STATES[state][1] && <Icon name={STATES[state][1]} size={12} />}{STATES[state][0]}</span>
const ORDER = Object.keys(STATES)

/** Who has read a message: faces while they think, one button when all have made up their mind. */
function Reads({ row, talk, wait, flag }) {
  const thinking = row.reads.some(read => read.state === 'thinking')
  if (!row.reads.length) return null
  if (thinking || row.hold) return <span className="gc-reads" role="status" aria-label={row.reads.length + ' 人已读'}>{row.reads.map(read => <span key={read.who} className="gc-read" data-state={read.state} data-read={row.id + read.who}><Face who={read.who} /></span>)}</span>
  const rows = [...row.reads.map(read => ({ ...read, now: stateOf(row, read, talk) })), ...(row.late ?? []).map(who => ({ who, now: 'unread', reason: `在忙，最多 ${wait} 分钟后看` }))].sort((a, b) => ORDER.indexOf(a.now) - ORDER.indexOf(b.now))
  return <Popover.Root><Popover.Trigger asChild><button type="button" className="gc-seen">{row.reads.length} 人已读</button></Popover.Trigger>
    <Popover.Portal><Popover.Content className="vora-pop vora-menu gc-pop" onOpenAutoFocus={event => event.preventDefault()} side="top" align="end" sideOffset={6} collisionPadding={12} aria-label="已读">
      <ul>{rows.map(read => <li key={read.who} data-state={read.now}><Face who={read.who} /><span className="gc-why"><span>{nameOf(read.who)}</span><small>{read.reason}</small></span>
        {read.now !== 'unread' && <Button size="icon" variant="ghost" aria-label={read.wrong ? '取消标记' : '判断错了'} aria-pressed={Boolean(read.wrong)} onClick={() => flag(row.id, read.who)}><Icon name="thumbDown" size={14} /></Button>}<Mark state={read.now} /></li>)}</ul></Popover.Content></Popover.Portal></Popover.Root>
}

/** The faces beside the group's name say how many there are and open the list of them. */
function Members({ group, jobs, mention }) {
  const [open, setOpen] = useState(false)
  return <Popover.Root open={open} onOpenChange={setOpen}><Tooltip label="查看成员" side="bottom"><Popover.Trigger asChild><Button variant="ghost" size="sm" className="gc-members" aria-label={'查看成员，共 ' + group.members.length + ' 位'}>
      <span className="partner-stack">{group.members.slice(0, 3).map(id => <Face key={id} who={id} />)}</span>{group.members.length}</Button></Popover.Trigger></Tooltip>
    <Popover.Portal><Popover.Content className="vora-pop vora-menu gc-pop gc-roster" side="bottom" align="start" sideOffset={6} collisionPadding={12} aria-label="成员" onOpenAutoFocus={event => event.preventDefault()}
      onCloseAutoFocus={event => event.preventDefault()}>
      <ul>{group.members.map(id => { const job = jobs.find(row => row.who === id && row.done < row.total)
        return <li key={id}><button type="button" aria-label={'@' + nameOf(id)} onClick={() => { setOpen(false); mention(id) }}><Face who={id} /><span className="gc-why"><span>{nameOf(id)}</span><small>{job ? '正在' + job.title : partner(id).role}</small></span>{job ? <WorkingLamp label="正在工作" /> : null}<i aria-hidden="true">@</i></button></li> })}</ul></Popover.Content></Popover.Portal></Popover.Root>
}

/** The work a message set off: one quiet line that opens the conversation it is done in. */
function Job({ job, open }) {
  const over = job.done === job.total
  return <button type="button" className="gc-job" onClick={() => open('job:' + job.id)}>{over ? <Icon name="check" size={14} /> : <Icon name="folder" size={14} />}<span>{job.title}</span><small>{over ? '已完成' : `${job.done}/${job.total}`}</small><Icon name="chevronRight" size={12} /></button>
}

const Shot = ({ pic, video, open }) => <button type="button" className="gc-shot" data-pic={pic} aria-label={video ? '播放 ' + video.name : '查看图片'} onClick={open}><img src={images[pic]} alt="" />{video && <span><Icon name="play" size={12} />{video.time}</span>}</button>

function Line({ row, first, act, jobs, quoted }) {
  const node = useRef(null)
  // The face of whoever answers travels from under the message to its own line.
  useLayoutEffect(() => {
    if (!row.from || still()) return
    const face = node.current.querySelector('.dshp-assistant-avatar'), start = document.querySelector(`[data-read="${row.from}"]`)?.getBoundingClientRect(), end = face?.getBoundingClientRect()
    if (!start || !end) return
    face.animate([{ transform: `translate(${start.x + start.width / 2 - end.x - end.width / 2}px,${start.y + start.height / 2 - end.y - end.height / 2}px) scale(${start.width / end.width})` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.25,1,.5,1)' })
    node.current.querySelector('.gc-body').animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }], { duration: 360 })
  }, [])
  const job = row.job && jobs.find(item => item.id === row.job)
  return <div ref={node} id={'m-' + row.id} className="pc-row pc-side gc-line" data-role="assistant" data-first={first || undefined}>
    {first ? <Tooltip label={'@' + nameOf(row.by)}><button type="button" className="gc-face" aria-label={'@' + nameOf(row.by)} onClick={() => act.mention(row.by)}><Face who={row.by} /></button></Tooltip> : <span className="pc-side-gap" />}
    <div className="gc-body">{first && <span className="gc-name">{nameOf(row.by)}</span>}
      <article className="gc-bubble" data-typing={row.typing || undefined}>
        {quoted && <button type="button" className="pc-quote" onClick={() => document.getElementById('m-' + quoted.id)?.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' })}><span className="pc-quote-text">{quoted.text}</span></button>}
        {row.typing === 'later' ? <Tooltip label="模型现在限流，恢复后自动接着回"><p className="gc-later">稍后回复</p></Tooltip>
          : row.typing ? <p className="gc-typing" role="status">正在输入<i /><i /><i /></p>
          : <p><Words text={row.text} />{(row.file ?? row.link) && <> <button type="button" className="pc-link">{row.file ?? row.link}</button></>}</p>}
        {row.pics && <span className="gc-pics">{row.pics.map(pic => <Shot key={pic} pic={pic} open={() => act.look(pic)} />)}</span>}
        {row.video && <span className="gc-pics"><Shot pic={row.video.poster} video={row.video} open={act.play} /></span>}
      </article>{job && <Job job={job} open={act.go} />}</div></div>
}

/** What waits for the user, above the composer: one at a time, whoever asked. */
function Waiting({ asks, act }) {
  const [at, setAt] = useState(0)
  const index = Math.min(at, asks.length - 1), ask = asks[index]
  if (!ask) return null
  const settle = words => act.settle(ask, words)
  return <section className="pc-card gc-wait" aria-label="等你处理" key={ask.id}>
    <header><span className="gc-asker"><Face who={ask.who} />{ask.with && <Face who={ask.with} />}</span><h3 className="pc-card-title">{ask.kind !== 'pause' && nameOf(ask.who) + (ask.kind === 'approve' ? '要' : '：')}{ask.title}</h3>
      {asks.length > 1 && <span className="gc-pager"><Small icon="chevronLeft" label="上一件" disabled={!index} onClick={() => setAt(index - 1)} /><small>{index + 1}/{asks.length}</small><Small icon="chevronRight" label="下一件" disabled={index === asks.length - 1} onClick={() => setAt(index + 1)} /></span>}</header>
    {ask.command && <pre className="pc-code">{ask.command}</pre>}
    <div className="pc-card-actions">{ask.kind === 'approve' && <Button variant="ghost" className="gc-look" onClick={() => act.go('job:login')}>查看过程</Button>}
      {ask.kind === 'ask' ? ask.options.map(option => <Button key={option} onClick={() => settle(option)}>{option}</Button>)
        : ask.kind === 'pause' ? <><Button onClick={() => settle('停止')}>停止</Button><Button variant="primary" onClick={() => settle('继续')}>继续</Button></>
        : <><Button onClick={() => settle('拒绝')}>拒绝</Button><Button variant="primary" onClick={() => settle('批准')}>批准</Button></>}</div>
  </section>
}

/** Members offered while a word starting with @ is typed. */
function Mentions({ rows, at, choose, field }) {
  const layer = useRef(null)
  useLayoutEffect(() => attachMenuHighlight(layer.current.parentElement, layer.current, { keyboardSource: field }), [])
  return <div className="vora-pop vora-menu gc-mentions" role="listbox" aria-label="提到伙伴"><span ref={layer} aria-hidden="true" className="vora-highlight" />
    {rows.map((id, index) => <div key={id} role="option" aria-selected={index === at} data-menu-row="" data-highlighted={index === at ? '' : undefined} className="vora-item" onPointerDown={event => { event.preventDefault(); choose(id) }}><Face who={id} /><span>{nameOf(id)}</span><small>{partner(id).role}</small></div>)}</div>
}

function Dock({ group, act, busy, text, setText, field, children, placeholder }) {
  const [at, setAt] = useState(0), [shut, setShut] = useState('')
  const word = group && text.match(/@([^\s@]*)$/)
  const rows = word && shut !== text ? group.members.filter(id => nameOf(id).includes(word[1])) : []
  useEffect(() => { setAt(0) }, [word?.[1]])
  const choose = id => { setText(text.slice(0, word.index) + '@' + nameOf(id) + ' '); field.current?.focus() }
  const keys = event => {
    if (!rows.length || event.nativeEvent.isComposing) return
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (move) setAt((at + move + rows.length) % rows.length)
    else if (['Enter', 'Tab'].includes(event.key)) choose(rows[at])
    else if (event.key === 'Escape') setShut(text)
    else return
    event.preventDefault(); event.stopPropagation()
  }
  const send = () => { act.send(text.trim()); setText('') }
  return <div className="gc-dock task-dock" onKeyDownCapture={keys}>{children}{rows.length > 0 && <Mentions {...{ rows, at, choose }} field={field.current} />}
    <Composer ref={field} value={text} onChange={setText} placeholder={placeholder} {...(busy && !text.trim() ? { sendId: 'stop', sendLabel: '停止', onSend: act.stop } : { onSend: send, sendDisabled: !text.trim() })}
      leading={<Menu side="top" trigger={<Button size="icon" variant="ghost" aria-label="添加"><Icon name="plus" size={16} /></Button>} items={[{ label: '添加文件、图片或视频…', icon: 'attachment' }]} />}>
      <Button size="icon" variant="ghost" className="mock-mic" aria-label="语音输入"><Icon name="mic" size={16} /></Button></Composer></div>
}

const HINT = { all: '和大家说，@ 可以指定谁来答', at: '@ 一位伙伴，它才会回答' }
function Chat({ group, state, act, text, setText, field }) {
  const end = useRef(null), { talk } = state
  const busy = talk.some(row => row.typing === true || row.reads?.some(read => read.state === 'thinking'))
  useLayoutEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [talk.length, talk.at(-1)?.typing, state.asks.length])
  const latest = talk.findLast(row => row.by === 'me')?.id
  return <section className="task-page gc-page" data-task="g" data-crew="true" data-empty={!talk.length || undefined}>
    {talk.length ? <ScrollArea className="gc-scroll"><div className="gc-talk">
      {talk.map((row, index) => row.note ? <div key={row.id} className="pc-divider"><span>{row.note}</span></div> : row.by === 'me'
        ? <div key={row.id} id={'m-' + row.id} className="pc-row gc-mine" data-role="user" data-latest={row.id === latest || undefined}><article className="pc-user"><div className="pc-user-text"><Words text={row.text} /></div></article>
          <div className="gc-under"><span className="gc-acts"><span className="pc-message-time">{row.at}</span><Small icon="copy" label="复制" onClick={() => act.copy(row.text)} /></span><Reads row={row} talk={talk} wait={group.wait} flag={act.flag} /></div></div>
        : <Line key={row.id} row={row} first={talk[index - 1]?.by !== row.by || Boolean(row.quote)} act={act} jobs={state.jobs} quoted={row.quote && talk.find(item => item.id === row.quote)} />)}
      <div ref={end} /></div></ScrollArea>
      : <div className="gc-hello"><GroupFace {...group} /><h1>{group.name}</h1></div>}
    <Dock {...{ group, act, busy, text, setText, field }} placeholder={HINT[group.who] ?? nameOf(group.who) + '来回答，@ 可以换别人'}><Waiting asks={state.asks} act={act} /></Dock>
  </section>
}

/** The conversation the work is done in, with where it came from on top. */
function Session({ job, group, act, text, setText, field }) {
  const over = job.done === job.total
  return <section className="task-page gc-page" data-task="j" data-crew="true"><ScrollArea className="gc-scroll"><div className="gc-talk">
    <div className="pc-divider"><span>{nameOf(job.by)}在「<button type="button" className="pc-link" onClick={() => act.go(group.id)}>{group.name}</button>」里交办</span></div>
    <div className="pc-row pc-side gc-line" data-role="assistant" data-first=""><Face who={job.by} /><div className="gc-body"><span className="gc-name">{nameOf(job.by)}</span><article className="gc-bubble"><p>在测试环境把这 22 条跑一遍，没过的写清楚怎么复现 <button type="button" className="pc-link">登录用例.md</button></p></article></div></div>
    <div className="pc-row pc-side" data-role="assistant"><Face who={job.who} /><div className="pc-side-body"><span className="pc-work-head">{over ? '工作了 41 分钟' : <><span className="pc-doing" data-busy="true"><span className="pc-doing-verb">{job.now}</span></span><span className="pc-elapsed">12 分钟</span></>}<Icon name="chevronRight" size={12} /></span>
      {over && <article className="pc-assistant"><p>22 条跑完，20 条通过。没过的是第 14 条和第 19 条，都和验证码有关。</p></article>}</div></div></div></ScrollArea>
    <Dock act={{ send: words => act.tell(job, words) }} {...{ text, setText, field }} placeholder={'给' + nameOf(job.who) + '补充要求'} /></section>
}

const KINDS = [['text', '消息'], ['pics', '图片'], ['video', '视频'], ['link', '链接'], ['file', '文件']].map(([value, label]) => ({ value, label }))
/** What was said and sent in this group. Choosing a result goes to it in the conversation. */
function Search({ talk, close, jump }) {
  const [kind, setKind] = useState('text'), [query, setQuery] = useState(''), [at, setAt] = useState(0), current = useRef(null)
  const term = query.trim().toLowerCase()
  const whose = row => row.by === 'me' ? '我' : nameOf(row.by)
  const found = talk.filter(row => row.text && !row.typing && (kind === 'text' || row[kind]) && [row.text, whose(row), row.file, row.link, row.video?.name].some(value => value?.toLowerCase().includes(term))).reverse()
  const shown = kind === 'text' && !term ? [] : found, index = Math.min(at, shown.length - 1)
  const media = kind === 'pics' || kind === 'video'
  useLayoutEffect(() => { current.current?.scrollIntoView({ block: 'nearest' }) }, [index])
  const mark = text => { const start = term ? text.toLowerCase().indexOf(term) : -1; return start < 0 ? text : <>{text.slice(0, start)}<mark>{text.slice(start, start + term.length)}</mark>{text.slice(start + term.length)}</> }
  const keys = event => { const move = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (event.nativeEvent.isComposing || !shown.length) return
    if (event.key === 'Enter') { event.preventDefault(); jump(shown[index].id) } else if (move && !media) { event.preventDefault(); setAt((index + move + shown.length) % shown.length) } }
  return <Dialog open className="chat-search gc-search" title="搜索聊天记录" onOpenChange={open => { if (!open) close() }}>
    <Input autoFocus type="search" aria-label="搜索聊天记录" placeholder={kind === 'text' ? '搜索消息或伙伴' : '搜索' + KINDS.find(item => item.value === kind).label} value={query} onChange={event => { setQuery(event.target.value); setAt(0) }} onKeyDown={keys} />
    <Segmented label="类型" value={kind} onValueChange={next => { setKind(next); setAt(0) }} options={KINDS} />
    <div className="chat-matches">{media ? <div className="gc-wall">{shown.flatMap(row => (row.pics ?? [row.video.poster]).map(pic => <Shot key={row.id + pic} pic={pic} video={row.video} open={() => jump(row.id)} />))}</div>
      : shown.map((row, order) => <Button key={row.id} variant="ghost" ref={order === index ? current : undefined} aria-current={order === index ? 'true' : undefined} onClick={() => jump(row.id)}>
        {row.by === 'me' ? <span className="gc-me">我</span> : <Face who={row.by} />}<span className="gc-why"><span>{mark(kind === 'text' ? row.text : row[kind])}</span><small>{whose(row)}</small></span><small>{row.at}</small></Button>)}
      {!shown.length && (kind !== 'text' || term) && <p role="status">{term ? '没有找到「' + query.trim() + '」' : '还没有' + KINDS.find(item => item.value === kind).label}</p>}</div>
  </Dialog>
}

const TYPES = ['image/png', 'image/jpeg', 'image/webp'], MAX = 10 * 1024 * 1024
/** Picture and name of a group, laid out as a partner's. */
function Identity({ group, name, placeholder, onName, onSettle, onAvatar, autoFocus }) {
  const [open, setOpen] = useState(false), [error, setError] = useState(''), file = useRef(null)
  const choose = avatar => { onAvatar(avatar); setOpen(false) }
  function upload(chosen) {
    if (!chosen) return
    if (!TYPES.includes(chosen.type)) return setError('头像只支持 PNG、JPEG 与 WebP 图片')
    if (chosen.size > MAX) return setError('头像图片不能超过 10 MB')
    const reader = new FileReader()
    reader.onload = () => choose(reader.result)
    reader.onerror = () => setError('图片没有读到，换一张试试')
    reader.readAsDataURL(chosen)
  }
  return <div className="partner-identity"><Popover.Root open={open} onOpenChange={next => { setOpen(next); setError('') }}>
    <Tooltip label="更换头像"><Popover.Trigger asChild><button type="button" className="partner-portrait" aria-label="更换头像"><GroupFace {...group} /><i><Icon name="edit" size={14} /></i></button></Popover.Trigger></Tooltip>
    <Popover.Portal><Popover.Content className="vora-pop vora-menu partner-faces" side="bottom" align="start" sideOffset={8} collisionPadding={12} aria-label="群头像" onOpenAutoFocus={event => { event.preventDefault(); event.currentTarget.focus() }} onCloseAutoFocus={event => event.preventDefault()}>
      <div role="radiogroup" aria-label="群头像">{['', ...PRESETS].map(avatar => { const face = <button key={avatar} type="button" role="radio" aria-checked={group.avatar === avatar} aria-label={avatar ? '图标头像' : '成员头像'} onClick={() => choose(avatar)}><GroupFace avatar={avatar} members={group.members} /><i><Icon name="check" size={12} /></i></button>
        return avatar ? face : <Tooltip key="own" label="成员头像">{face}</Tooltip> })}</div>
      <input ref={file} type="file" hidden accept={TYPES.join(',')} tabIndex={-1} onChange={event => { upload(event.target.files[0]); event.target.value = '' }} />
      <Button variant="ghost" onClick={() => file.current.click()}><Icon name="upload" size={16} />上传图片</Button>
      {error && <small role="alert" className="partner-error">{error}</small>}</Popover.Content></Popover.Portal></Popover.Root>
    <div className="partner-who"><input className="partner-name" aria-label="群名称" placeholder={placeholder} maxLength={40} value={name} autoFocus={autoFocus} data-autofocus={autoFocus || undefined} autoComplete="off" spellCheck={false} onChange={event => onName(event.target.value)} onBlur={onSettle}
      onKeyDown={event => { if (onSettle && event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }} /></div></div>
}

const NO_PROJECT = 'none'
const projectOptions = [{ value: NO_PROJECT, label: '未关联项目' }, ...PROJECTS.map(([value, label]) => ({ value, label }))]
const PEOPLE = TEAM.map(row => row.id)

function Create({ close, done }) {
  const [name, setName] = useState(''), [members, setMembers] = useState([]), [project, setProject] = useState(NO_PROJECT), [avatar, setAvatar] = useState('')
  const own = members.map(nameOf).join('、'), ready = members.length > 1
  const submit = () => { if (ready) done({ id: 'g' + Date.now(), avatar, at: '刚刚', name: name.trim() || own, members, project, who: 'all', wait: 5, most: 3 }) }
  return <Dialog open className="gc-dialog" title="新建群聊" closeButton onOpenChange={open => { if (!open) close() }}
    footer={<Button variant="primary" disabled={!ready} onClick={submit}>创建<Keys keys={['⌘', '↵']} /></Button>}>
    <div className="gc-form" onKeyDown={event => { if (event.key === 'Enter' && event.metaKey) submit() }}>
      <Identity autoFocus group={{ avatar, members }} name={name} placeholder={own || '群名称'} onName={setName} onAvatar={setAvatar} />
      <SettingGroup title="成员" hint={members.length === 1 ? '再选一位' : undefined}><ul className="gc-pick">{PEOPLE.map(id => { const on = members.includes(id)
        return <li key={id}><button type="button" role="checkbox" aria-checked={on} aria-label={nameOf(id)} onClick={() => setMembers(on ? members.filter(item => item !== id) : [...members, id])}>
          <Face who={id} /><span className="gc-why"><span>{nameOf(id)}</span><small>{partner(id).role}</small></span>{on && <Icon name="check" size={16} />}</button></li> })}</ul></SettingGroup>
      <SettingRow label="项目" help="伙伴接了活，默认去这个项目里做"><Select aria-label="项目" value={project} onValueChange={setProject} options={projectOptions} /></SettingRow>
    </div></Dialog>
}

function Settings({ group, change, close, remove }) {
  const [name, setName] = useState(group.name)
  const save = () => { const next = name.trim(); next ? change({ name: next }) : setName(group.name) }
  const [sure, setSure] = useState(false)
  const rest = PEOPLE.filter(id => !group.members.includes(id))
  const drop = id => change({ members: group.members.filter(item => item !== id), ...(group.who === id ? { who: 'all' } : {}) })
  return <Dialog open className="gc-dialog" title="群设置" closeButton onOpenChange={open => { if (!open) { save(); close() } }}>
    <div className="gc-form">
      <Identity group={group} name={name} placeholder="群名称" onName={setName} onSettle={save} onAvatar={avatar => change({ avatar })} />
      <SettingRow label="项目" help="伙伴接了活，默认去这个项目里做"><Select aria-label="项目" value={group.project} onValueChange={project => change({ project })} options={projectOptions} /></SettingRow>
      <SettingGroup title="回答">
        <SettingRow label="谁来回答" help="@ 了谁就由谁答，不受这里影响"><Select aria-label="谁来回答" value={group.who} onValueChange={who => change({ who })}
          options={[{ value: 'all', label: '所有人' }, { value: 'at', label: '仅被 @ 的' }, { label: '指定一位', options: group.members.map(id => ({ value: id, label: nameOf(id) })) }]} /></SettingRow>
        <SettingRow label="忙的时候" help="手上有活的伙伴多久看一次群消息，看了也可以不回；被 @ 时马上看"><Select aria-label="忙的时候" value={String(group.wait)} onValueChange={wait => change({ wait: Number(wait) })}
          options={[['0', '马上看'], ['1', '最多等 1 分钟'], ['2', '最多等 2 分钟'], ['5', '最多等 5 分钟']].map(([value, label]) => ({ value, label }))} /></SettingRow>
        <SettingRow label="同时回答" help="超出的排队。碰到限流会自动减少"><Select aria-label="同时回答" value={String(group.most)} onValueChange={most => change({ most: Number(most) })}
          options={[1, 2, 3, 5, 8].map(count => ({ value: String(count), label: `最多 ${count} 位` }))} /></SettingRow>
      </SettingGroup>
      <SettingGroup title="成员" action={rest.length > 0 && <Menu align="end" className="gc-people" trigger={<Button size="sm"><Icon name="plus" size={14} />添加</Button>} items={rest.map(id => ({ label: nameOf(id), note: partner(id).role, icon: <Face who={id} />, onSelect: () => change({ members: [...group.members, id] }) }))} />}>
        <ul className="gc-pick">{group.members.map(id => <li key={id}><div><Face who={id} /><span className="gc-why"><span>{nameOf(id)}</span><small>{partner(id).role}</small></span>
          {group.members.length > 2 && <Small icon="close" label={'移出' + nameOf(id)} onClick={() => drop(id)} />}</div></li>)}</ul></SettingGroup>
      <Button variant="ghost" className="gc-remove" onClick={() => setSure(true)}>删除群聊</Button>
    </div>
    {sure && <Dialog open className="gc-sure" title={`删除「${group.name}」？`} onOpenChange={() => setSure(false)} footer={<><Button data-autofocus onClick={() => setSure(false)}>取消</Button><Button variant="danger" onClick={remove}>删除</Button></>}><p>聊天记录会一起删除，不能恢复。</p></Dialog>}</Dialog>
}

const first = new URLSearchParams(location.search)
function Mock() {
  const notify = useToast(), field = useRef(null), timers = useRef(new Set()), count = useRef(0), sample = useRef(0)
  const [scene, setScene] = useState(first.get('scene') ?? 'normal'), [theme, setTheme] = useState(first.get('theme') ?? 'dark')
  const [groups, setGroups] = useState(newGroups), [states, setStates] = useState(() => ({ g1: sceneOf(first.get('scene') ?? 'normal'), g2: siteTalk() }))
  const [view, setView] = useState('g1'), [at, setAt] = useState('g1'), [text, setText] = useState(''), [panel, setPanel] = useState(first.get('panel')), [folded, setFolded] = useState(false), [seen, setSeen] = useState(null)
  const group = groups.find(row => row.id === at), state = states[at], job = view.startsWith('job:') && state.jobs.find(row => 'job:' + row.id === view)
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (wait, run) => { const id = setTimeout(() => { timers.current.delete(id); run() }, wait); timers.current.add(id) }
  const quiet = () => { timers.current.forEach(clearTimeout); timers.current.clear() }
  const update = change => setStates(old => ({ ...old, [at]: change(old[at]) }))
  const row = (id, patch) => update(old => ({ ...old, talk: old.talk.map(item => item.id === id ? { ...item, ...(typeof patch === 'function' ? patch(item) : patch) } : item) }))
  const add = item => update(old => ({ ...old, talk: [...old.talk, item] }))
  const go = id => { setText(''); setView(id); if (!id.startsWith('job:')) setAt(id) }
  const next = () => 'n' + ++count.current

  /** Those chosen write at the same time, `most` at once, and their messages come out one after another. */
  function answer(id, chosen, words, quote) {
    const start = who => add({ id: `${id}-${who}`, to: id, at: '刚刚', by: who, typing: true, from: id + who, ...(quote ? { quote } : {}) })
    chosen.slice(0, group.most).forEach((who, order) => later(order * 220, () => start(who)))
    chosen.forEach((who, order) => later(1700 + order * 1000, () => {
      const run = who === 'pip' && /跑|执行|重测/.test(words) && !quote
      if (run) update(old => ({ ...old, jobs: [...old.jobs, { id, who, by: 'claire', title: words.replace(/@\S+\s*/g, '').slice(0, 14), done: 0, total: 22, now: '正在准备测试账号' }] }))
      row(`${id}-${who}`, { typing: false, text: replyOf(who, words), ...(run ? { job: id } : {}) })
      const waiting = chosen[order + group.most]
      if (waiting) later(120, () => start(waiting))
    }))
  }
  function send(words) {
    const id = next(), named = mentioned(words, group.members), clock = new Date().toTimeString().slice(0, 5)
    const busy = state.jobs.filter(item => item.done < item.total).map(item => item.who)
    const asleep = named.length || group.who !== 'all' || !group.wait ? [] : group.members.filter(who => busy.includes(who)).slice(0, group.members.length - 1)
    const awake = named.length ? named : group.who === 'all' ? group.members.filter(who => !asleep.includes(who)) : group.who === 'at' ? [] : [group.who]
    add({ id, by: 'me', text: words, at: clock, reads: [], late: asleep })
    const verdict = named.length ? awake.map(who => ({ who, state: 'yes', reason: '你 @ 了它' })) : group.who !== 'all' ? awake.map(who => ({ who, state: 'yes', reason: '群里由它来答' })) : judge(words, awake)
    awake.forEach((who, order) => later(260 + order * 130, () => row(id, old => ({ reads: [...old.reads, { ...verdict[order], state: 'thinking' }] }))))
    const decided = 260 + awake.length * 130 + (named.length || group.who !== 'all' ? 100 : 1300)
    // Those who pass turn grey while the others are already writing; then the row becomes one button.
    later(decided, () => { row(id, old => ({ hold: true, reads: old.reads.map(read => ({ ...read, state: verdict.find(item => item.who === read.who).state })) })); answer(id, verdict.filter(item => item.state === 'yes').map(item => item.who), words) })
    later(decided + 1300, () => row(id, { hold: false }))
  }
  const act = {
    go, send, copy: words => navigator.clipboard?.writeText(words).then(() => notify('已复制'), () => notify('没有复制成功')),
    mention: who => { setText(old => old + (old && !/\s$/.test(old) ? ' ' : '') + '@' + nameOf(who) + ' '); field.current?.focus() },
    flag: (id, who) => row(id, old => ({ reads: old.reads.map(read => read.who === who ? { ...read, wrong: !read.wrong } : read) })),
    stop() { quiet(); update(old => ({ ...old, talk: old.talk.filter(item => !item.typing).map(item => item.reads ? { ...item, hold: false, reads: item.reads.map(read => read.state === 'thinking' ? { ...read, state: 'no', reason: '你按了停止' } : read) } : item) })) },
    settle: (ask, words) => update(old => ({ ...old, asks: old.asks.filter(item => item.id !== ask.id), talk: ask.kind === 'pause' ? words === '停止' ? [...old.talk, { id: next(), note: '已停止，发一句话就接着聊' }] : old.talk : ask.kind === 'ask' ? [...old.talk, { id: next(), by: 'me', text: `@${nameOf(ask.who)} ${ask.title.replace(/？$/, '')}：${words}`, at: '14:33', reads: [{ who: ask.who, state: 'yes', reason: '你回答了它的问题' }] }] : old.talk })),
    look: setSeen, play: () => notify('设计稿：播放视频'),
    tell: () => notify('设计稿：已补充要求'),
  }
  const review = id => { quiet(); setScene(id); setGroups(newGroups()); setStates({ g1: sceneOf(id), g2: siteTalk() }); setAt('g1'); setView('g1'); setText('') }
  // The work ends: its partner reads what it missed, then reports to whoever handed it over.
  const lateRow = state.talk.findLast(item => item.late?.length), open = state.jobs.find(item => item.done < item.total)
  function finish() {
    update(old => ({ ...old, jobs: old.jobs.map(item => item.id === open.id ? { ...item, done: item.total } : item) }))
    const id = next()
    if (lateRow) { row(lateRow.id, old => ({ late: [], reads: [...old.reads, { who: open.who, state: 'thinking', reason: '验证码那几条是我跑的' }] }))
      later(1100, () => row(lateRow.id, old => ({ reads: old.reads.map(read => read.who === open.who ? { ...read, state: 'yes' } : read) }))) }
    later(lateRow ? 1200 : 200, () => add({ id, at: '刚刚', by: open.who, typing: true, ...(lateRow ? { to: lateRow.id, quote: lateRow.id, from: lateRow.id + open.who } : {}) }))
    later(lateRow ? 2700 : 1500, () => row(id, { typing: false, text: '验证码有两条没过：第 14 条偶尔收不到，第 19 条过期了还能用' }))
    later(lateRow ? 3700 : 2500, () => add({ id: id + 'r', at: '刚刚', by: open.who, text: '@叶知微 22 条跑完了，20 条通过。@程骁 可以复核了', file: '测试结果.md' }))
  }
  const recover = () => state.talk.filter(item => item.typing === 'later').forEach((item, order) => { later(300 + order * 900, () => row(item.id, { typing: true })); later(1500 + order * 900, () => row(item.id, { typing: false, text: item.next })) })
  const create = made => { setGroups(old => [made, ...old]); setStates(old => ({ ...old, [made.id]: { talk: [], jobs: [], asks: [] } })); setPanel(null); go(made.id) }
  const remove = () => { quiet(); const left = groups.filter(item => item.id !== group.id), kept = left.length ? left : newGroups().slice(0, 1); setGroups(kept); if (!left.length) setStates({ g1: sceneOf('new') }); setPanel(null); go(kept[0].id); notify('已删除') }
  function jump(id) { setPanel(null); requestAnimationFrame(() => { const node = document.getElementById('m-' + id); node.scrollIntoView({ block: 'center' }); node.dataset.flash = 'true'; setTimeout(() => { delete node.dataset.flash }, 1600) }) }
  useEffect(() => { const keys = event => { if (event.key === 'f' && (event.metaKey || event.ctrlKey) && !job) { event.preventDefault(); setPanel('search') } }; addEventListener('keydown', keys); return () => removeEventListener('keydown', keys) }, [Boolean(job)])
  const limited = state.talk.some(item => item.typing === 'later')
  return <div className="mock-page">
    <div className="mock-review">
      <Segmented label="情况" value={scene} onValueChange={review} options={[['normal', '平时'], ['ask', '等你处理'], ['limit', '限流'], ['new', '刚建好']].map(([value, label]) => ({ value, label }))} />
      <Segmented label="主题" value={theme} onValueChange={setTheme} options={[{ value: 'dark', label: '暗色' }, { value: 'light', label: '亮色' }]} />
      <Button size="sm" disabled={Boolean(job)} onClick={() => send(SAMPLES[sample.current++ % SAMPLES.length])}>演示：发一条</Button>
      <Button size="sm" disabled={!limited && !open} onClick={limited ? recover : finish}>{limited ? '演示：限流恢复' : '演示：阿冲跑完'}</Button>
    </div>
    <div className="mock-window"><div className="mock-lights" aria-hidden="true"><i /><i /><i /></div>
      <div className={'app-shell' + (folded ? ' is-collapsed' : '')}>
        <div className="mock-collapse"><Small icon="panelLeft" label={folded ? '展开导航' : '折叠导航'} onClick={() => setFolded(!folded)} /></div>
        <Rail {...{ groups, view, go, states, state }} create={() => setPanel('create')} />
        <div className="mock-area"><main className="mock-main">
          <div className="content-band mock-band">{job ? <><Small icon="chevronLeft" label="返回群聊" onClick={() => go(at)} /><CrewBadge partner={partner(job.who)} /><h1>{job.title}</h1></>
            : <><div className="gc-title"><GroupFace {...group} /><h1>{group.name}</h1><Members {...{ group, mention: act.mention }} jobs={state.jobs} /></div>
              <div className="mock-band-end gc-tools"><Tooltip label="搜索聊天记录" keys={['⌘', 'F']} side="bottom"><Button size="icon" variant="ghost" aria-label="搜索聊天记录" disabled={!state.talk.length} onClick={() => setPanel('search')}><Icon name="search" size={16} /></Button></Tooltip>
                <Button size="icon" variant="ghost" aria-label="群设置" onClick={() => setPanel('settings')}><Icon name="settings" size={16} /></Button></div></>}</div>
          <div className="mock-stage">{job ? <Session {...{ job, group, act, text, setText, field }} /> : <Chat key={at} {...{ group, state, act, text, setText, field }} />}</div>
        </main></div></div></div>
    {panel === 'search' && <Search talk={state.talk} close={() => setPanel(null)} jump={jump} />}
    {seen !== null && <Viewer items={images.slice(0, 2).map((src, pic) => ({ key: String(pic), name: '背景 ' + (pic + 1), src }))} at={String(seen)} go={key => setSeen(Number(key))} close={() => setSeen(null)} origin={key => document.querySelector(`.gc-talk [data-pic="${key}"]`)} draw={item => <ViewerPicture src={item.src} name={item.name} />} t={{ close: '关闭', previous: '上一张', next: '下一张' }} />}
    {panel === 'create' && <Create close={() => setPanel(null)} done={create} />}
    {panel === 'settings' && <Settings group={group} change={patch => setGroups(old => old.map(item => item.id === group.id ? { ...item, ...patch } : item))} close={() => setPanel(null)} remove={remove} />}
  </div>
}
createRoot(document.getElementById('root')).render(<UIProvider><Mock /></UIProvider>)
