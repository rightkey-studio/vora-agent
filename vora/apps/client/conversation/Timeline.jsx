/** Render the existing Vora timeline using safe Markdown; the files and pages it names open from it. */
import React, { useContext, useEffect, useMemo, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button, Dialog, Message } from '../../../packages/ui/index.jsx'
import { IconButton } from '../../../packages/partners/ui/controls.js'
import { ContextIcon } from '../../../packages/partners/ui/icons.js'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { CrewFace } from '../partners/crew.jsx'
import { displayRow, maskText } from '../../../packages/client-api/tool-details.mjs'
import { buildTimeline, delegating, everyStep, opensTurn } from '../../../packages/partners/ui/timeline.js'
import { useGeneral } from '../general/index.jsx'
import { disclosures } from '../general/preferences.mjs'
import { Feedback } from '../tools/Feedback.jsx'
import { DecisionLine, Doing, HostNote, Images, MessageActions, PartnerSide, QuoteBlock, WorkItem, WorkspaceChangesCard } from './Cards.mjs'
import { slashed } from '../../../packages/client-api/reply-files.mjs'
import { isFile, markAlone, picturesIn, presented, replyAddress, sameFile } from './files.mjs'
import { Gallery, ReplyContext, ReplyFile, WebLink } from './ReplyFile.jsx'
import { TaskResult } from './Work.jsx'
import { turnFailure } from './turn-failure.mjs'
import { PlanCard } from './Plan.jsx'
import { planPage, planStates } from './plan-state.mjs'
import { StepList } from './Steps.mjs'
import { foldLists, openList } from './step-list.mjs'
import { foldWork, withoutModelNotes } from './work-rows.mjs'
import { turnEdges, workCopy } from './work-text.mjs'

function SentText({ text, lang }) {
  const [revealed, reveal] = useState(null)
  const display = maskText(text)
  if (display === text) return text
  const open = revealed === text
  const label = lang === 'en' ? (open ? 'Hide credentials' : 'Show credentials') : (open ? '隐藏敏感值' : '显示敏感值')
  return <>{open ? text : display} <Button variant="ghost" size="sm" aria-pressed={open}
    onClick={() => reveal(open ? null : text)}>{label}</Button></>
}

// `messageId` is absent while the answer is still being written: its files are looked at once it is kept.
function MarkdownText({ text, messageId }) {
  const { t } = useContext(ReplyContext)
  const components = useMemo(() => ({
    a({ node, href, children }) {
      if (isFile(href)) return <ReplyFile messageId={messageId} href={href} label={children} alone={'dataAlone' in node.properties} />
      return /^https?:\/\//iu.test(href) ? <WebLink href={href}>{children}</WebLink> : children
    },
    img({ node, src, alt }) {
      if (isFile(src)) return <ReplyFile messageId={messageId} href={src} label={alt || t.image} alone={'dataAlone' in node.properties} picture />
      return /^https?:\/\//iu.test(src) ? <WebLink href={src}>{alt || t.image}</WebLink> : alt || t.image
    },
  }), [messageId, t])
  return <Markdown skipHtml urlTransform={replyAddress} remarkPlugins={[remarkGfm]} rehypePlugins={[markAlone]} components={components}>{slashed(text)}</Markdown>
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
export function Timeline({ canvas, chat: given, chatId, partners = [], store, onQuote, onJump, onRetry, onFailureAction, onOpenChat, onStartPlan, onGrow, t, lang, notify, live: busy }) {
  // The message on its way to the engine: no turn runs yet, so what was said before it keeps its finished look.
  const departing = given.queue.inputs.find(input => input.departing)
  const { starting } = given.queue
  const live = busy && !departing && !starting
  const chat = useMemo(() => ({ ...given, messages: foldWork(given.partner ? withoutModelNotes(given.messages) : given.messages, given.work) }), [given])
  const items = useMemo(() => foldLists(buildTimeline(chat.messages.map(displayRow))), [chat.messages])
  const { preferences, openPage } = useGeneral()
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
  const reply = useMemo(() => ({ chatId, t, notify, onGrow, revision: chat.messages.length }), [chatId, t, notify, onGrow, chat.messages.length])
  // The pictures each turn's answers show, for the work that made them.
  const drawn = useMemo(() => new Map(items.filter(item => item.kind === 'assistant').map(({ key, message }) => [key, picturesIn(message.content.text ?? '')])), [items])
  const pictures = new Map()
  let turn = []
  for (const { kind, key } of items) {
    if (kind === 'user' || kind === 'start') turn = []
    if (drawn.has(key) && !hidden.has(key)) turn.push(...drawn.get(key))
    pictures.set(key, turn)
  }
  // Files handed over, but for those the answer shows itself.
  const handedOver = (steps, key) => presented(everyStep(steps)).filter(file => !pictures.get(key).some(address => sameFile(address, file.href)))
    .map(file => <ReplyFile key={file.href} {...file} label={file.href.split(/[\\/]/).at(-1)} alone />)
  const liveWork = live && items.at(-1)?.kind === 'work' && !chat.streaming?.text ? items.at(-1) : null
  // Work the agent spoke after goes on while a sub-agent it sent off does.
  const lastTurn = live ? items.findLastIndex(opensTurn) : items.length
  const working = new Set(items.slice(lastTurn + 1).filter(item => item.kind === 'work' && (item === liveWork || delegating(item.steps))))
  const going = openList(items, live)
  const plans = planStates(items, starting?.planId)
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
  return <ReplyContext.Provider value={reply}><Gallery>
    {items.map((item, index) => {
      const { message, key } = item
      if (hidden.has(key)) return null
      const name = nameAt(item.seqs[0])
      const content = message?.content
      const changes = anchoredTurns.get(key)
      let row = null
      switch (item.kind) {
        case 'user':
          row = <div id={'pc-message-' + message.id} className="pc-row" data-role="user" data-seq={message.seq}>
            {sent(content)}
            <MessageActions lang={lang} at={message.createdAt} onQuote={() => onQuote(message)} onCopy={() => copyText(content.text ?? '')}>
              <IconButton label={workCopy[lang].context} onClick={() => openPage({ type: 'context', key: 'context', messageId: message.id })}><ContextIcon /></IconButton>
            </MessageActions>
          </div>
          break
        case 'assistant':
          row = <PartnerSide avatar={faceOf(item)} className="pc-row" data-role="assistant" data-seq={message.seq} id={'pc-message-' + message.id}>
            {content.task && <TaskResult {...{ task: content.task, lang, store, chatId, name, onJump }} shown={pictures.get(key)} transcript={preferences.transcript} />}
            {content.text && <Message role="assistant"><MarkdownText messageId={message.id} text={content.text} /></Message>}
            {handedOver(content.task?.item?.steps ?? [], key)}
            {content.interrupted && <div className="pc-meta">{t.interrupted}</div>}
            {turns.last.has(key) && <MessageActions lang={lang} by={message.model} at={message.createdAt} onQuote={() => onQuote(message)} onCopy={() => copyText(content.text)}>
              <Feedback lang={lang} chatId={chatId} seq={content.task?.seq ?? message.seq} />
            </MessageActions>}
          </PartnerSide>
          break
        case 'work':
          row = <PartnerSide avatar={faceOf(item)}>
            <WorkItem item={item} live={working.has(item)} lang={lang} startOf={startOf} transcript={preferences.transcript} codeView={preferences.codeView}
              expanded={expanded.get(key).open} onExpanded={open => setOverrides(prev => new Map(prev).set(key, { current: expanded.get(key).current, open }))}
              streamingReasoning={item === liveWork && Boolean(chat.streaming?.reasoning)} partnerName={name} store={store} chatId={chatId} shown={pictures.get(key)} />
            {handedOver(item.steps, key)}
          </PartnerSide>
          break
        case 'steps':
          row = <PartnerSide avatar={faceOf(item)}><StepList steps={item.list} going={item === going || preferences.transcript === 'verbose'} lang={lang} /></PartnerSide>
          break
        case 'plan':
          row = <PartnerSide avatar={faceOf(item)}><PlanCard plan={content} state={plans.get(key)} lang={lang} onOpen={() => openPage(planPage(chatId, message))}
            onStart={chat.plan?.on && !busy ? () => onStartPlan(message.id) : undefined}><Message role="assistant"><MarkdownText text={content.text} /></Message></PlanCard></PartnerSide>
          break
        case 'start': // The plan above says so.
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
      <Message role="stream"><MarkdownText text={chat.streaming.text} /></Message>
    </PartnerSide>}
    {live && !chat.streaming?.text && !working.size && !chat.interactions.length && <PartnerSide avatar={liveFace}>
      <div className="pc-pending" role="status"><Doing verb={chat.streaming?.reasoning ? workCopy[lang].thinking : t.replying} busy /></div>
    </PartnerSide>}
    {departing && <>
      <div className="pc-row" data-role="user">
        {sent(departing.content)}
        <div className="pc-unread" />
      </div>
    </>}
    {(departing || starting) && <PartnerSide avatar={faceAt(Infinity)}>
      <div className="pc-pending" role="status"><Doing verb={(departing?.departing ?? starting.at) === 'opening' ? t.opening : t.sending} busy /></div>
    </PartnerSide>}
    {chat.queue.inputs.filter(input => input.steering).map(input => <div key={input.id} className="pc-row" data-role="user" data-unread="true">
      {sent(input.content)}
      <div className="pc-meta pc-unread" role="status">{t.unread}</div>
    </div>)}
  </Gallery></ReplyContext.Provider>
}
