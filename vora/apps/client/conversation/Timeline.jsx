/** Render the existing Vora timeline using safe Markdown; the files and pages it names open from it. */
import React, { useEffect, useMemo, useState } from 'react'
import { Button, Dialog, Message } from '../../../packages/ui/index.jsx'
import { IconButton } from '../../../packages/partners/ui/controls.js'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { CrewFace } from '../partners/crew.jsx'
import { displayRow } from '../../../packages/client-api/tool-details.mjs'
import { buildTimeline, delegating, everyStep, opensTurn } from '../../../packages/partners/ui/timeline.js'
import { useGeneral } from '../general/index.jsx'
import { disclosures } from '../general/preferences.mjs'
import { Feedback } from '../tools/Feedback.jsx'
import { Failed, Fired, useRetry, useTasksOf } from '../schedules/Told.jsx'
import { failedAt } from '../schedules/words.mjs'
import { Doing, HostNote, Images, MessageActions, PartnerSide, QuoteBlock, WorkItem, WorkspaceChangesCard } from './Cards.mjs'
import { Decision, decisionsOf } from './Decision.jsx'
import { Answered, Handed, Opened, Reported } from '../groups/Handed.jsx'
import { presented, sameFile, shownIn } from './files.mjs'
import { Gallery, ReplyContext, ReplyFile } from './ReplyFile.jsx'
import { MarkdownText, SentText } from './Text.jsx'
import { Reference } from './references.jsx'
import { Sources } from './Sources.jsx'
import { TaskResult } from './Work.jsx'
import { turnFailure } from './turn-failure.mjs'
import { PlanCard } from './Plan.jsx'
import { Made } from '../groups/Made.jsx'
import { planPage, planStates } from './plan-state.mjs'
import { StepList } from './Steps.mjs'
import { foldLists, openList } from './step-list.mjs'
import { foldWork, withoutModelNotes } from './work-rows.mjs'
import { turnEdges, workCopy } from './work-text.mjs'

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

/**
 * What the user sent, as it stands in the bubble. Pictures and files on their way are drawn from what the composer had.
 * @param {object} props `canvas` reads the canvas a message was handed over from; `name` is who the quoted words are from.
 */
export function SentContent({ content, canvas, store, chatId, name, onJump, t, lang, notify }) {
  const { quote, images = [], files = [] } = content
  const handed = canvas?.readCanvas(content.text ?? '')
  const text = handed ? handed.text : content.text
  const drafted = images.filter(image => image.data)
  return <>
    {quote && <QuoteBlock quote={quote} partnerName={name} onJump={() => onJump(quote.messageId)} />}
    <Images store={store} chatId={chatId} images={images.filter(image => !image.data)} />
    {drafted.length > 0 && <div className="pc-thumbs">{drafted.map(image => <img key={image.key} className="pc-thumb" alt={image.name} src={'data:' + image.mediaType + ';base64,' + image.data} draggable={false} />)}</div>}
    {files.map((file, index) => file.conversation ? <Reference key={index} conversation={file.conversation} /> : file.data ? <Button key={index} size="sm" disabled>{file.name}</Button> : <Attachment key={index} {...{ file, chatId, t, notify }} />)}
    {text && <div className="pc-user-text"><SentText text={text} lang={lang} /></div>}
    {handed && <canvas.Place lang={lang} canvas={handed.canvas} />}
  </>
}

/** @param {object} props `partners` is everyone now: a reply given before its project task changed hands shows them as they are today. */
export function Timeline({ canvas, chat: given, chatId, partners = [], store, onQuote, onJump, onRetry, onFailureAction, onOpenChat, onOpenGroup, onStartPlan, onGrow, t, lang, notify, live: busy }) {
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
  // The files each turn's answers show, for the work that made them.
  const drawn = useMemo(() => new Map(items.filter(item => item.kind === 'assistant').map(({ key, message }) => [key, shownIn(message.content.text ?? '')])), [items])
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
  // The steps each answer goes back to: those of its turn so far, or of the task it ends.
  const behind = useMemo(() => {
    const found = new Map()
    let steps = []
    for (const item of items) {
      if (opensTurn(item)) steps = []
      if (item.kind === 'work') steps = [...steps, ...item.steps]
      if (item.kind === 'assistant') found.set(item.key, item.message.content.task ? item.message.content.task.item?.steps ?? [] : steps)
    }
    return found
  }, [items])
  const brought = useMemo(() => chat.messages.flatMap(row => row.role === 'user' ? row.content.files ?? [] : []), [chat.messages])
  const liveWork = live && items.at(-1)?.kind === 'work' && !chat.streaming?.text ? items.at(-1) : null
  // Work the agent spoke after goes on while a sub-agent it sent off does.
  const lastTurn = live ? items.findLastIndex(opensTurn) : items.length
  const working = new Set(items.slice(lastTurn + 1).filter(item => item.kind === 'work' && (item === liveWork || delegating(item.steps))))
  const going = openList(items, live)
  const plans = planStates(items, starting?.planId)
  const scheduled = useTasksOf(chatId), again = useRetry()
  const failed = useMemo(() => failedAt(items, scheduled, opensTurn), [items, scheduled])
  const lastUser = chat.messages.findLast(row => row.role === 'user')
  const renderChanges = list => list?.map(summary => <PartnerSide key={'changes:' + summary.seq}>
    <WorkspaceChangesCard key={summary.seq + ':' + preferences.transcript} summary={summary} chatId={chatId} lang={lang}
      defaultOpen={preferences.transcript === 'verbose'} />
  </PartnerSide>)
  const sent = content => <Message role="user">
    <SentContent {...{ content, canvas, store, chatId, onJump, t, lang, notify }} name={content.quote && nameAt(chat.messages.find(row => row.id === content.quote.messageId)?.seq ?? Infinity)} />
  </Message>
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
            <MessageActions lang={lang} at={message.createdAt} onQuote={() => onQuote(message)} onCopy={() => copyText(content.text ?? '')} />
          </div>
          break
        case 'assistant':
          row = <PartnerSide avatar={faceOf(item)} className="pc-row" data-role="assistant" data-seq={message.seq} id={'pc-message-' + message.id}>
            {content.task && <TaskResult {...{ task: content.task, lang, store, chatId, name, onJump }} shown={pictures.get(key)} transcript={preferences.transcript} />}
            {content.text && <Message role="assistant"><MarkdownText messageId={message.id} text={content.text} /></Message>}
            {handedOver(content.task?.item?.steps ?? [], key)}
            {content.interrupted && <div className="pc-meta">{t.interrupted}</div>}
            {turns.last.has(key) && <Sources work={behind.get(key)} sent={brought} folder={chat.task?.project?.folders?.[0]?.path} lang={lang} />}
            {turns.last.has(key) && <MessageActions lang={lang} by={message.model} at={message.createdAt} onQuote={() => onQuote(message)} onCopy={() => copyText(content.text)}>
              <Feedback lang={lang} chatId={chatId} seq={content.task?.seq ?? message.seq} />
            </MessageActions>}
          </PartnerSide>
          break
        case 'work':
          row = <PartnerSide avatar={faceOf(item)}>
            <WorkItem item={item} live={working.has(item)} lang={lang} startOf={startOf} transcript={preferences.transcript} codeView={preferences.codeView}
              expanded={expanded.get(key).open} onExpanded={open => setOverrides(prev => new Map(prev).set(key, { current: expanded.get(key).current, open }))}
              streamingReasoning={item === liveWork && Boolean(chat.streaming?.reasoning)} store={store} chatId={chatId} shown={pictures.get(key)}>{decisionsOf(item, name)}</WorkItem>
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
        case 'made':
          row = <PartnerSide avatar={faceOf(item)}><Made rows={item.rows} {...{ lang, onOpenGroup }} /></PartnerSide>
          break
        case 'start': // The plan above says so.
          break
        case 'approval':
        case 'question':
          row = <PartnerSide avatar={faceOf(item)}><Decision item={item} partnerName={name} /></PartnerSide>
          break
        default:
          if (content.kind === 'group-work') row = <Handed {...{ message, partners, lang, onOpenGroup }} />
          else if (content.kind === 'result-sent') row = <Reported {...{ message, lang, onOpenGroup }} />
          else if (content.kind === 'request-answer') row = <Answered {...{ message, lang, onOpenGroup }} />
          else if (content.kind === 'conversation-opened') row = <Opened {...{ message, partners, lang }} />
          else if (['schedule-fired', 'schedule-missed'].includes(content.kind)) row = <div id={'pc-message-' + message.id} className="pc-row sc-row-time" data-seq={message.seq}><Fired message={message} lang={lang} /></div>
          else if (item.kind === 'error' && content.kind === 'turn-failed') {
            const next = items[index + 1]
            const repeated = next?.kind === 'error' && next.message.content.kind === 'turn-failed' && next.message.content.code === content.code
            const title = turnFailure(content, message.engine)?.title ?? t.turnFailed
            const asked = content.asked ? chat.messages.find(row => row.id === content.asked) : lastUser
            const last = !live && !chat.queue.inputs.length && item === items.at(-1) && asked
            row = repeated
              ? <div className="pc-divider" role="separator" data-seq={message.seq} aria-label={title}><span>{title}</span></div>
              : <PartnerSide><HostNote item={item} partnerName={name} onFailureAction={!chat.partner || content.code !== 'thread-in-use' ? onFailureAction : undefined}
                onRetry={failed.has(key) ? () => void again(failed.get(key)) : last ? () => onRetry(asked) : undefined}
                onCopy={copyText} /></PartnerSide>
          } else if (handovers.includes(message) && handovers.includes(items[index + 1]?.message)) row = null // Nobody spoke before the next change.
          else row = <HostNote item={item} partnerName={name} face={handovers.includes(message) ? <CrewFace partner={today(content.to)} /> : undefined} onFailureAction={onFailureAction} onOpenChat={onOpenChat} />
          break
      }
      const broken = content?.kind !== 'turn-failed' && failed.get(key)
      return <React.Fragment key={key}>{row}{broken && <PartnerSide><Failed task={broken} silent={item.kind === 'notice'} lang={lang} /></PartnerSide>}{renderChanges(changes)}</React.Fragment>
    })}
    {renderChanges(trailingTurns)}
    {chat.streaming?.text && <PartnerSide avatar={liveFace} className="pc-row" data-role="assistant">
      <Message role="stream"><MarkdownText text={chat.streaming.text} /></Message>
    </PartnerSide>}
    {chat.compacting && <div className="pc-divider" role="status"><span><Doing verb={t.compacting} busy /></span></div>}
    {live && !chat.compacting && !chat.streaming?.text && !working.size && !chat.interactions.length && <PartnerSide avatar={liveFace}>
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
