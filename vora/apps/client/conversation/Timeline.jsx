/** Render the existing Vora timeline using safe Markdown and workspace-scoped file actions. */
import React, { useEffect, useMemo, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button, Dialog, Menu, Message } from '../../../packages/ui/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { displayRow, maskText } from '../../../packages/client-api/tool-details.mjs'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { useGeneral } from '../general/index.jsx'
import { disclosures } from '../general/preferences.mjs'
import { Feedback } from '../tools/Feedback.jsx'
import { DecisionLine, HostNote, Images, MessageActions, PartnerSide, QuoteBlock, WorkingLamp, WorkItem, WorkspaceChangesCard } from './Cards.mjs'
import { presented, projectFile, saveDeliverable } from './files.mjs'
import { turnFailure } from './turn-failure.mjs'

function Deliverable({ workspace, path, label, t, notify }) {
  const file = projectFile(workspace, path)
  if (!file) return <span title={path}>{label}</span>
  const request = window.vora.request
  const handle = fn => () => { void fn().catch(() => notify(t.missing)) }
  return <Menu trigger={<Button variant="ghost" size="sm" className="pc-link" title={file.path}>{label}</Button>} items={[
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
      ? <Button variant="ghost" size="sm" className="pc-link" title={href} onClick={() => openLink(href, props.workspace?.id)}>{children}</Button>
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

export function Timeline({ chat, chatId, store, onQuote, onJump, onRetry, onFailureAction, t, lang, notify, workspace, live }) {
  const items = useMemo(() => buildTimeline(chat.messages.map(displayRow)), [chat.messages])
  const { preferences } = useGeneral()
  const showCodeView = preferences.codeView && !['standard', 'compact'].includes(preferences.transcript)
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
  const name = chat.partner?.name ?? 'Agent'
  const avatar = chat.partner ? <PartnerAvatar partner={chat.partner} /> : null
  const props = { t, notify, workspace }
  const liveWork = live && items.at(-1)?.kind === 'work' && !chat.streaming?.text ? items.at(-1) : null
  const lastUser = chat.messages.findLast(row => row.role === 'user')
  const renderChanges = list => list?.map(summary => <PartnerSide key={'changes:' + summary.seq}>
    <WorkspaceChangesCard key={summary.seq + ':' + preferences.transcript} summary={summary} chatId={chatId} lang={lang}
      defaultOpen={preferences.transcript === 'verbose'} />
  </PartnerSide>)
  return <>
    {items.map((item, index) => {
      const { message, key } = item
      if (hidden.has(key)) return null
      const content = message?.content
      const changes = anchoredTurns.get(key)
      let row
      switch (item.kind) {
        case 'user':
          row = <div id={'pc-message-' + message.id} className="pc-row" data-role="user" data-seq={message.seq}>
            <Message role="user">
              {content.quote && <QuoteBlock quote={content.quote} partnerName={name} onJump={() => onJump(content.quote.messageId)} />}
              <Images store={store} chatId={chatId} images={content.images} />
              {content.files?.map((file, index) => <Attachment key={index} file={file} chatId={chatId} t={t} notify={notify} />)}
              {content.text && <div className="pc-user-text"><SentText text={content.text} lang={lang} /></div>}
            </Message>
            <MessageActions onQuote={() => onQuote(message)} />
          </div>
          break
        case 'assistant':
          row = <PartnerSide avatar={avatar} className="pc-row" data-role="assistant" data-seq={message.seq} id={'pc-message-' + message.id}>
            {content.text && <Message role="assistant"><MarkdownText {...props} text={content.text} /></Message>}
            {content.interrupted && <div className="pc-meta">{t.interrupted}</div>}
            {content.text && <div className="task-actions">
              <MessageActions onQuote={() => onQuote(message)} onCopy={() => { void navigator.clipboard.writeText(content.text).then(() => notify(t.copied), () => notify(t.failed)) }} />
              <Feedback lang={lang} chatId={chatId} seq={message.seq} />
            </div>}
          </PartnerSide>
          break
        case 'work':
          row = <PartnerSide>
            <WorkItem item={item} live={item === liveWork} transcript={preferences.transcript} codeView={preferences.codeView}
              expanded={expanded.get(key).open} onExpanded={open => setOverrides(prev => new Map(prev).set(key, { current: expanded.get(key).current, open }))}
              streamingReasoning={item === liveWork && Boolean(chat.streaming?.reasoning)} partnerName={name} store={store} chatId={chatId} />
            {presented(item.steps).map(path => <Deliverable {...props} key={path} path={path} label={path.split(/[\\/]/).at(-1)} />)}
          </PartnerSide>
          break
        case 'approval':
        case 'question':
          row = <PartnerSide><DecisionLine item={item} partnerName={name} /></PartnerSide>
          break
        default:
          if (item.kind === 'error' && content.kind === 'turn-failed') {
            const next = items[index + 1]
            const repeated = next?.kind === 'error' && next.message.content.kind === 'turn-failed' && next.message.content.code === content.code
            const title = turnFailure(content, message.engine)?.title ?? t.turnFailed
            const last = !live && !chat.queue.inputs.length && item === items.at(-1) && lastUser
            row = repeated
              ? <div className="pc-divider" role="separator" data-seq={message.seq} aria-label={title}><span>{title}</span></div>
              : <PartnerSide><HostNote item={item} partnerName={name} onFailureAction={onFailureAction}
                onRetry={last ? () => onRetry(lastUser) : undefined}
                onCopy={text => { void navigator.clipboard.writeText(text).then(() => notify(t.copied), () => notify(t.failed)) }} /></PartnerSide>
          } else row = <HostNote item={item} partnerName={name} onFailureAction={onFailureAction} />
          break
      }
      return <React.Fragment key={key}>{row}{renderChanges(changes)}</React.Fragment>
    })}
    {renderChanges(trailingTurns)}
    {chat.streaming?.text && <PartnerSide avatar={avatar}>
      <Message role="stream"><MarkdownText {...props} text={chat.streaming.text} /></Message>
    </PartnerSide>}
    {live && !chat.streaming?.text && !liveWork && !chat.interactions.length && <PartnerSide avatar={avatar}>
      <div className="pc-pending"><WorkingLamp label={t.replying} />{t.replying}</div>
    </PartnerSide>}
  </>
}
