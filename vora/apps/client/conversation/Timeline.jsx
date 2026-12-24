/** Render the existing Vora timeline using safe Markdown and workspace-scoped file actions. */
import React, { useEffect, useMemo, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button, Dialog, Menu, Message, Tooltip } from '../../../packages/ui/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { CrewFace } from '../partners/crew.jsx'
import { displayRow, maskText } from '../../../packages/client-api/tool-details.mjs'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { useGeneral } from '../general/index.jsx'
import { disclosures } from '../general/preferences.mjs'
import { Feedback } from '../tools/Feedback.jsx'
import { DecisionLine, Doing, HostNote, Images, MessageActions, PartnerSide, QuoteBlock, WorkItem, WorkspaceChangesCard } from './Cards.mjs'
import { presented, projectFile, saveDeliverable } from './files.mjs'
import { TaskResult } from './Work.jsx'
import { turnFailure } from './turn-failure.mjs'
import { foldWork, withoutModelNotes } from './work-rows.mjs'
import { turnEdges, workCopy } from './work-text.mjs'

// Where a link leads, unless its own text already says so.
const target = (address, text) => address === String(text) ? null : address

function Deliverable({ workspace, path, label, t, notify }) {
  const file = projectFile(workspace, path)
  if (!file) return <Tooltip label={target(path, label)}><span>{label}</span></Tooltip>
  const request = window.vora.request
  const handle = fn => () => { void fn().catch(() => notify(t.missing)) }
  return <Menu tooltip={target(file.path, label)} trigger={<Button variant="ghost" size="sm" className="pc-link">{label}</Button>} items={[
    { label: t.open, onSelect: handle(() => request('project-files/open', file)) },
    { label: t.reveal, onSelect: handle(() => request('project-files/reveal', file)) },
    { label: t.download, onSelect: handle(() => saveDeliverable(request, file)) },
  ]} />
}

function SentText({ text, lang }) {
  const [revealed, reveal] = useState(null)
  const display = maskText(text)
  if (display === text) return text
  const open = revealed === text
  const label = lang === 'en' ? (open ? 'Hide credentials' : 'Show credentials') : (open ? '隐藏敏感值' : '显示敏感值')
  return <>{open ? text : display} <Button variant="ghost" size="sm" aria-pressed={open}
    onClick={() => reveal(open ? null : text)}>{label}</Button></>
}

function MarkdownText({ text, ...props }) {
  const { openLink } = useGeneral()
  return <Markdown skipHtml remarkPlugins={[remarkGfm]} components={{
    a: ({ href, children }) => openLink && /^https?:\/\//iu.test(href)
      ? <Tooltip label={target(href, children)}><Button variant="ghost" size="sm" className="pc-link" onClick={() => openLink(href, props.workspace?.id)}>{children}</Button></Tooltip>
      : <Deliverable {...props} path={href} label={children} />,
    img: ({ src, alt }) => <Deliverable {...props} path={src} label={alt || props.t.image} />,
  }}>{text}</Markdown>
}

function Attachment({ file, chatId, t, notify }) {
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  async function read() {
    setBusy(true)
    try {
      const { data } = await window.vora.request('partners/file', { chatId, id: file.id })
      const bytes = atob(data.slice(0, 87380))
      const text = new TextDecoder().decode(Uint8Array.from(bytes, char => char.charCodeAt(0)))
      setPreview(text.includes('\0') || text.includes('\uFFFD') ? t.binary : text + (data.length > 87380 ? '…' : ''))
    } catch { notify(t.missing) }
    finally { setBusy(false) }
  }
  return <>
    <Button size="sm" disabled={busy} onClick={read}>{file.name}</Button>
    <Dialog open={preview !== null} onOpenChange={() => setPreview(null)} title={file.name} closeLabel={t.cancel}>
      <pre className="task-file-preview">{preview}</pre>
    </Dialog>
  </>
}

/** @param {object} props `partners` is everyone now: a reply given before its project task changed hands shows them as they are today. */
export function Timeline({ canvas, chat: given, chatId, partners = [], store, onQuote, onJump, onRetry, onFailureAction, onOpenChat, t, lang, notify, workspace, live: busy }) {
  // The message on its way to the engine: no turn runs yet, so what was said before it keeps its finished look.
  const departing = given.queue.inputs.find(input => input.departing)
  const live = busy && !departing
  const chat = useMemo(() => ({ ...given, messages: foldWork(given.partner ? withoutModelNotes(given.messages) : given.messages, given.work) }), [given])
  const items = useMemo(() => buildTimeline(chat.messages.map(displayRow)), [chat.messages])
  const { preferences } = useGeneral()
  const showCodeView = preferences.codeView && preferences.transcript !== 'compact'
  const [workspaceTurns, setWorkspaceTurns] = useState([])
  const [overrides, setOverrides] = useState(() => new Map())
  const { expanded, hidden } = disclosures(items, live, preferences, overrides)
  useEffect(() => {
    if (!showCodeView || !chatId || typeof window === 'undefined' || !window.vora?.request) {
      setWorkspaceTurns([])
      return
    }
    let active = true
    window.vora.request('workspace/changes', { chatId }).then(
      result => { if (active) setWorkspaceTurns(Array.isArray(result?.turns) ? result.turns : []) },
      () => { if (active) setWorkspaceTurns([]) },
    )
    return () => { active = false }
  }, [showCodeView, chatId, live, chat.messages.length])
  const { anchoredTurns, trailingTurns } = useMemo(() => {
    const anchored = new Map()
    if (!showCodeView || !workspaceTurns.length) return { anchoredTurns: anchored, trailingTurns: [] }
    const visibleItems = items.filter(item => !hidden.has(item.key))
    const firstSeq = visibleItems[0]?.seqs[0] ?? 0
    const trailing = []
    for (const summary of workspaceTurns) {
      const target = summary.anchorSeq !== null
        ? visibleItems.find(item => item.seqs.includes(summary.anchorSeq))
        : null
      if (target) {
        const list = anchored.get(target.key) ?? []
        list.push(summary)
        anchored.set(target.key, list)
      } else if (summary.anchorSeq === null || summary.anchorSeq >= firstSeq) {
        trailing.push(summary)
      }
    }
    return { anchoredTurns: anchored, trailingTurns: trailing }
  }, [showCodeView, workspaceTurns, items, hidden])
  // Who gave each reply. The row of a task changing hands names who did it until then.
  const handovers = chat.messages.filter(row => row.role === 'agent_switch' && row.content.reason === 'partner-change')
  const worker = chat.partner ?? chat.task?.partner ?? null
  const crew = Boolean(chat.task && (worker || handovers.length))
  const today = partner => partners.find(row => row.id === partner?.id) ?? partner
  function speakerAt(seq) {
    const next = handovers.find(row => row.seq > seq)
    return today(next ? next.content.from : worker)
  }
  const nameAt = seq => speakerAt(seq)?.name ?? 'Agent'
  const faceAt = seq => chat.partner ? <PartnerAvatar partner={chat.partner} /> : crew ? <CrewFace partner={speakerAt(seq)} /> : null
  const turns = turnEdges(items, live, hidden)
  const faceOf = item => turns.first.has(item.key) ? faceAt(item.seqs[0]) : null
  const liveFace = turns.open ? null : faceAt(Infinity)
  const previous = useMemo(() => new Map(chat.messages.map((row, index) => [row.id, chat.messages[index - 1]?.createdAt])), [chat.messages])
  const startOf = message => previous.get(message.id) ?? message.createdAt ?? NaN
  const copyText = text => { void navigator.clipboard.writeText(text).then(() => notify(t.copied), () => notify(t.failed)) }
  const props = { t, notify, workspace }
  const liveWork = live && items.at(-1)?.kind === 'work' && !chat.streaming?.text ? items.at(-1) : null
  const lastUser = chat.messages.findLast(row => row.role === 'user')
  const renderChanges = list => list?.map(summary => <PartnerSide key={'changes:' + summary.seq}>
    <WorkspaceChangesCard key={summary.seq + ':' + preferences.transcript} summary={summary} chatId={chatId} lang={lang}
      defaultOpen={preferences.transcript === 'verbose'} />
  </PartnerSide>)
  const sent = content => {
    const handed = canvas?.readCanvas(content.text ?? '')
    const text = handed ? handed.text : content.text
    return <Message role="user">
    {content.quote && <QuoteBlock quote={content.quote} partnerName={nameAt(chat.messages.find(row => row.id === content.quote.messageId)?.seq ?? Infinity)} onJump={() => onJump(content.quote.messageId)} />}
    <Images store={store} chatId={chatId} images={content.images} />
    {content.files?.map((file, index) => <Attachment key={index} file={file} chatId={chatId} t={t} notify={notify} />)}
    {text && <div className="pc-user-text"><SentText text={text} lang={lang} /></div>}
    {handed && <canvas.Place lang={lang} canvas={handed.canvas} />}
  </Message>
  }
  return <>
    {items.map((item, index) => {
      const { message, key } = item
      if (hidden.has(key)) return null
      const name = nameAt(item.seqs[0])
      const content = message?.content
      const changes = anchoredTurns.get(key)
      let row
      switch (item.kind) {
        case 'user':
          row = <div id={'pc-message-' + message.id} className="pc-row" data-role="user" data-seq={message.seq}>
            {sent(content)}
            <MessageActions lang={lang} at={message.createdAt} onQuote={() => onQuote(message)} onCopy={() => copyText(content.text ?? '')} />
          </div>
          break
        case 'assistant':
          row = <PartnerSide avatar={faceOf(item)} className="pc-row" data-role="assistant" data-seq={message.seq} id={'pc-message-' + message.id}>
            {content.task && <TaskResult {...{ task: content.task, lang, store, chatId, name, onJump }} transcript={preferences.transcript} />}
            {content.text && <Message role="assistant"><MarkdownText {...props} text={content.text} /></Message>}
            {presented(content.task?.item?.steps ?? []).map(path => <Deliverable {...props} key={path} path={path} label={path.split(/[\\/]/).at(-1)} />)}
            {content.interrupted && <div className="pc-meta">{t.interrupted}</div>}
            {turns.last.has(key) && <MessageActions lang={lang} by={message.model} at={message.createdAt} onQuote={() => onQuote(message)} onCopy={() => copyText(content.text)}>
              <Feedback lang={lang} chatId={chatId} seq={content.task?.seq ?? message.seq} />
            </MessageActions>}
          </PartnerSide>
          break
        case 'work':
          row = <PartnerSide avatar={faceOf(item)}>
            <WorkItem item={item} live={item === liveWork} lang={lang} startOf={startOf} transcript={preferences.transcript} codeView={preferences.codeView}
              expanded={expanded.get(key).open} onExpanded={open => setOverrides(prev => new Map(prev).set(key, { current: expanded.get(key).current, open }))}
              streamingReasoning={item === liveWork && Boolean(chat.streaming?.reasoning)} partnerName={name} store={store} chatId={chatId} />
            {presented(item.steps).map(path => <Deliverable {...props} key={path} path={path} label={path.split(/[\\/]/).at(-1)} />)}
          </PartnerSide>
          break
        case 'approval':
        case 'question':
          row = <PartnerSide avatar={faceOf(item)}><DecisionLine item={item} partnerName={name} /></PartnerSide>
          break
        default:
          if (item.kind === 'error' && content.kind === 'turn-failed') {
            const next = items[index + 1]
            const repeated = next?.kind === 'error' && next.message.content.kind === 'turn-failed' && next.message.content.code === content.code
            const title = turnFailure(content, message.engine)?.title ?? t.turnFailed
            const asked = content.asked ? chat.messages.find(row => row.id === content.asked) : lastUser
            const last = !live && !chat.queue.inputs.length && item === items.at(-1) && asked
            row = repeated
              ? <div className="pc-divider" role="separator" data-seq={message.seq} aria-label={title}><span>{title}</span></div>
              : <PartnerSide><HostNote item={item} partnerName={name} onFailureAction={!chat.partner || content.code !== 'thread-in-use' ? onFailureAction : undefined}
                onRetry={last ? () => onRetry(asked) : undefined}
                onCopy={copyText} /></PartnerSide>
          } else if (handovers.includes(message) && handovers.includes(items[index + 1]?.message)) row = null // Nobody spoke before the next change.
          else row = <HostNote item={item} partnerName={name} face={handovers.includes(message) ? <CrewFace partner={today(content.to)} /> : undefined} onFailureAction={onFailureAction} onOpenChat={onOpenChat} />
          break
      }
      return <React.Fragment key={key}>{row}{renderChanges(changes)}</React.Fragment>
    })}
    {renderChanges(trailingTurns)}
    {chat.streaming?.text && <PartnerSide avatar={liveFace} className="pc-row" data-role="assistant">
      <Message role="stream"><MarkdownText {...props} text={chat.streaming.text} /></Message>
    </PartnerSide>}
    {live && !chat.streaming?.text && !liveWork && !chat.interactions.length && <PartnerSide avatar={liveFace}>
      <div className="pc-pending" role="status"><Doing verb={chat.streaming?.reasoning ? workCopy[lang].thinking : t.replying} busy /></div>
    </PartnerSide>}
    {departing && <>
      <div className="pc-row" data-role="user">
        {sent(departing.content)}
        <div className="pc-unread" />
      </div>
      <PartnerSide avatar={faceAt(Infinity)}>
        <div className="pc-pending" role="status"><Doing verb={departing.departing === 'opening' ? t.opening : t.sending} busy /></div>
      </PartnerSide>
    </>}
    {chat.queue.inputs.filter(input => input.steering).map(input => <div key={input.id} className="pc-row" data-role="user" data-unread="true">
      {sent(input.content)}
      <div className="pc-meta pc-unread" role="status">{t.unread}</div>
    </div>)}
  </>
}
