/**
 * The frame of what waits for the user: an approval, a plan, a question (DESIGN.md §7.7). Looking closer is at the left of its foot,
 * deciding at the right, and every button is one outcome. The folder follows React Bits' AgentGate (packages/ui/ReactBits-LICENSE.md).
 */
import React, { createContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Button, ScrollArea, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { PlanIcon, QuestionIcon } from '../../../packages/partners/ui/icons.js'
import { deletesIn } from '../../../packages/partners/core/engine/wants.js'
import { useGeneral } from '../general/index.jsx'
import { askWords } from './ask-words.mjs'
import { Question } from './Question.jsx'
import './ask.css'

const HOLD = 1100
const GOOD = new Set(['allowed', 'started'])

/** @returns {typeof askWords.zh} */
export const useAskWords = () => askWords[useGeneral().preferences.lang] ?? askWords.zh

/**
 * What the lines in a conversation need of it: `allowed`, the marks of what the user is no longer asked about, `forget` to be asked
 * again, and `settling`, the IDs whose card still stands, so that the line does not say it a second time.
 */
export const Asks = createContext({ allowed: [], settling: new Set() })

/** Its papers stand out while it asks, and go in or stay out with the answer. */
const Folder = () => <svg className="ak-folder" viewBox="0 0 52 52"><path className="ak-folder-back" d="M4 13a5 5 0 015-5h10c4 0 4 5 8 5h16a5 5 0 015 5v21a5 5 0 01-5 5H9a5 5 0 01-5-5Z" />
  <g className="ak-papers"><rect x="8" y="16" width="36" height="24" rx="3" transform="rotate(-4 26 28)" /><rect x="10" y="15" width="33" height="23" rx="3" transform="rotate(5 26 27)" /><path d="M15 19h12m-12 3h19" strokeLinecap="round" /></g>
  <path className="ak-folder-front" d="M3 25a4 4 0 014-4h13c4 0 4-3 8-3h17a4 4 0 014 4l-1.6 17a6 6 0 01-6 5H10.6a6 6 0 01-6-5Z" /></svg>
const SIGNS = {
  files: <Folder />, path: <Folder />, command: <span className="ak-prompt"><i>&gt;</i><b /></span>, url: <Icon name="globe" size={18} />, other: <Icon name="puzzle" size={18} />, clear: <Icon name="trash" size={18} />,
  plan: <PlanIcon width={18} height={18} />, question: <QuestionIcon width={18} height={18} />,
}
const Sign = ({ kind, state }) => <span className="ak-sign" data-kind={kind} aria-hidden="true">{SIGNS[kind]}{state !== 'asking' && <em data-good={GOOD.has(state) || undefined}><Icon name={GOOD.has(state) ? 'check' : 'close'} size={11} emphasis /></em>}</span>

/** Long words, a few lines of them first. How many are left is always said, and whether something is deleted there. */
export function Clip({ text, lines = 8, command = false }) {
  const t = useAskWords(), notify = useToast(), box = useRef(null), [total, setTotal] = useState(0), [open, setOpen] = useState(false), [copied, setCopied] = useState(false)
  useLayoutEffect(() => {
    const measure = () => setTotal(Math.round(box.current.scrollHeight / 20)), watch = new ResizeObserver(measure)
    watch.observe(box.current)
    measure()
    return () => watch.disconnect()
  }, [text])
  const rows = text.split('\n'), bad = command ? rows.filter(deletesIn).length : 0
  const long = total > lines + 2, tall = long && !open ? lines : total
  const take = () => navigator.clipboard.writeText(text).then(() => {
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }, () => notify(t.copyFailed))
  return <div className="ak-well ak-clip" data-open={open || undefined} data-long={long || undefined}><div className="ak-lines" style={total ? { height: Math.min(tall * 20, 360) } : undefined} tabIndex={open && total > 18 ? 0 : undefined}><pre ref={box}>{rows.map((row, at) => <span key={at} data-deletes={command && deletesIn(row) || undefined}>{at < rows.length - 1 ? row + '\n' : row}</span>)}</pre></div>
    <Tooltip label={copied ? t.copied : t.copy}><Button size="icon" variant="ghost" className="ak-copy" aria-label={t.copy} onClick={() => void take()}><Icon name={copied ? 'check' : 'copy'} size={14} /></Button></Tooltip>
    {long && <button type="button" className="ak-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.fold : <>{t.unfold(total - lines)}{bad > 0 && <em>{t.deletes(bad)}</em>}</>}<Icon name="chevronDown" size={14} /></button>}</div>
}

const Hunk = ({ text }) => <pre className="ak-diff">{text.split('\n').map((row, at) => <span key={at} data-line={{ '+': 'new', '-': 'old', '@': 'at' }[row[0]]}>{row + '\n'}</span>)}</pre>
const Count = ({ file }) => <span>{file.added > 0 && <u>+{file.added}</u>} {file.kind !== 'delete' && file.removed > 0 && <s>-{file.removed}</s>}</span>
/** What is under a file's name: the change, or why there is none to see. */
const Change = ({ file, t }) => file.diff ? <><Hunk text={file.diff} />{file.cut && <p className="ak-cut">{t.cut}</p>}</> : <p>{file.kind === 'delete' ? t.removed : file.cut ? t.cut : t.unseen}</p>
const cutOf = path => Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))

function FileRow({ file, t }) {
  const [open, setOpen] = useState(false), cut = cutOf(file.path), id = useId()
  return <li><button type="button" aria-expanded={file.diff ? open : undefined} aria-controls={file.diff ? id : undefined} disabled={!file.diff} onClick={() => setOpen(!open)}><b>{file.path.slice(cut + 1)}</b><small><bdi>{file.path.slice(0, Math.max(cut, 0))}</bdi></small>
    {file.outside && <em>{t.outside}</em>}<i data-kind={file.kind}>{t.edits[file.kind]}</i><Count file={file} /><Icon name="chevronDown" size={12} /></button>{open && <div id={id}><Change {...{ file, t }} /></div>}</li>
}

/** What deserves a look comes first: files outside the project, then those that go away. */
const weight = file => file.outside ? 0 : ['delete', 'add', 'write', 'update'].indexOf(file.kind) + 1
const sorted = files => files.toSorted((a, b) => weight(a) - weight(b))
const summed = (files, t) => Object.entries(t.edits).map(([kind, name]) => [name, files.filter(row => row.kind === kind).length]).filter(([, count]) => count).map(row => row.join(' ')).join(t.and)
const FIRST = 5

/** @param {{ files: ReturnType<typeof import('../../../packages/partners/core/engine/wants.js').filesOf> }} props */
export function FileList({ files }) {
  const t = useAskWords(), [all, setAll] = useState(false), rows = sorted(files), some = rows.length > FIRST + 1, shown = some && !all ? rows.slice(0, FIRST) : rows
  const list = <ul>{shown.map((row, at) => <FileRow key={row.path + at} file={row} t={t} />)}</ul>
  return <div className="ak-well ak-files">{files.length > 1 && <p><b>{t.files(files.length)}</b><span>{summed(files, t)}</span></p>}{all && some ? <ScrollArea className="ak-files-scroll">{list}</ScrollArea> : list}
    {some && <button type="button" className="ak-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t.fold : t.others(rows.length - FIRST)}<Icon name="chevronDown" size={14} /></button>}</div>
}

/** The workspace page with all that a call changes; `page.files` as `wantOf` gives them. */
export function ChangesPage({ page }) {
  const t = useAskWords()
  return <ScrollArea className="ak-scroll"><div className="ak-page">{page.files.length > 1 && <p>{t.files(page.files.length)}{t.and}{summed(page.files, t)}</p>}
    {sorted(page.files).map((file, at) => <section key={file.path + at} className="ak-change"><h4><bdi>{file.path}</bdi><Count file={file} /></h4><Change {...{ file, t }} /></section>)}</div></ScrollArea>
}

/**
 * The frame. Once answered it says so; when it `stays` it becomes a line after a moment, which opens again on what was answered.
 * @param {object} props
 * @param {string} props.state `asking` or an outcome of `askWords.state`.
 * @param {string} [props.name] What kind of thing it is, above the title.
 * @param {boolean} [props.stays] Whether the card itself becomes the line; otherwise another line takes its place.
 * @param {React.ReactNode} [props.note] What the outcome goes on to mean, beside the line.
 * @param {() => void} [props.onLine] What pressing the line does instead of opening it.
 * @param {string} [props.by] The phone it was answered on.
 */
export function Frame({ id, ask, kind, name, title, state, stays = true, by, note, seq, children, look, choices, onLine }) {
  const t = useAskWords(), heading = useId(), done = state !== 'asking', [line, setLine] = useState(done && stays), [open, setOpen] = useState(false)
  useEffect(() => {
    if (!done || !stays) return
    const timer = setTimeout(() => setLine(true), HOLD)
    return () => clearTimeout(timer)
  }, [done, stays])
  const shown = !done || open, small = done ? by ? t.by(t.state[state], by) : t.state[state] : name
  const words = <><Sign {...{ kind, state }} /><span className="ak-title">{small && <small>{small}</small>}{title && <b id={heading}>{title}</b>}</span></>
  const pressed = onLine || children
  return <section id={id} className="ak" data-ask={done ? undefined : ask} data-kind={kind} data-outcome={done ? state : undefined} data-state={line ? 'line' : done ? 'done' : 'asking'} data-open={open || undefined} data-seq={seq} aria-labelledby={title ? heading : undefined}>
    {line ? <div className="ak-line">{pressed ? <button type="button" className="ak-head" aria-expanded={onLine ? undefined : open} onClick={onLine ?? (() => setOpen(!open))}>{words}<Icon name={onLine ? 'chevronRight' : 'chevronDown'} size={14} /></button> : <div>{words}</div>}{note}</div>
      : <header className="ak-head" role={done ? 'status' : undefined}>{words}</header>}
    {children && <div className="ak-fold" data-shown={shown || undefined} inert={!shown}><div><div className="ak-body">{children}</div></div></div>}
    {(look || choices) && <div className="ak-fold" data-shown={!done || undefined} inert={done}><div><footer className="ak-foot">{look && <div>{look}</div>}<div>{choices}</div></footer></div></div>}
  </section>
}

/** @param {{ name: string, title: string }} connector An app and which of its tools. */
export const toolName = connector => `${connector.name} · ${connector.title}`

/** What an approval is about, under its title. @param {object} props `want` as `wantOf` gives it. */
export function Wanted({ want, interaction, titled }) {
  const t = useAskWords(), { connector, folder } = interaction
  const facts = [[t.place, want.want === 'command' && folder], [t.tool, connector && toolName(connector) !== titled && toolName(connector)], [t.from, want.from.match(/「(.+)」/u)?.[1] ?? want.from], [t.reason, want.why !== titled && want.why], [t.reach, want.escapes && t.escapes]].filter(([, value]) => value)
  return <>{want.files.length > 0 ? <FileList files={want.files} /> : want.what && <Clip text={want.what} command={want.want === 'command'} />}
    {facts.length > 0 && <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}</>
}

/** The words for what "always allow" covers. */
export const scopeName = (scope, t) => t.scope[scope.kind](scope.name)

/** The product's own question card, inside the frame. */
export const AskQuestion = props => <section className="ak" data-kind="question" data-state="asking"><Sign kind="question" state="asking" /><Question {...props} /></section>
