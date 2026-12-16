/** Render the existing Vora timeline using safe Markdown and workspace-scoped file actions. */
import React, { useMemo, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button, Dialog, Menu, Message } from '../../../packages/ui/index.jsx'
import { PartnerAvatar } from '../../../packages/dsh-assistant/dsh/ui/avatars.js'
import { displayRow, maskText } from '../../../packages/client-api/tool-details.mjs'
import { buildTimeline } from '../../../packages/dsh-assistant/dsh/ui/timeline.js'
import { useGeneral } from '../general/index.jsx'
import { disclosures } from '../general/preferences.mjs'
import { Feedback } from '../tools/Feedback.jsx'
import { DecisionLine, HostNote, Images, MessageActions, PartnerSide, QuoteBlock, WorkingLamp, WorkItem } from './Cards.mjs'
import { presented, projectFile, saveDeliverable } from './files.mjs'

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

export function Timeline({ chat, chatId, store, onQuote, onJump, onRetry, t, lang, notify, workspace, live }) {
  const items = useMemo(() => buildTimeline(chat.messages.map(displayRow)), [chat.messages])
  const { preferences } = useGeneral()
  const [overrides, setOverrides] = useState(() => new Map())
  const { expanded, hidden } = disclosures(items, live, preferences, overrides)
  const name = chat.partner?.name ?? 'Agent'
  const avatar = chat.partner ? <PartnerAvatar partner={chat.partner} /> : null
  const props = { t, notify, workspace }
  const liveWork = live && items.at(-1)?.kind === 'work' && !chat.streaming?.text ? items.at(-1) : null
  const lastUser = chat.messages.findLast(row => row.role === 'user')
  return <>
    {items.map(item => {
      const { message, key } = item
      if (hidden.has(key)) return null
      const content = message?.content
      switch (item.kind) {
        case 'user':
          return <div key={key} id={'pc-message-' + message.id} className="pc-row" data-role="user" data-seq={message.seq}>
            <Message role="user">
              {content.quote && <QuoteBlock quote={content.quote} partnerName={name} onJump={() => onJump(content.quote.messageId)} />}
              <Images store={store} chatId={chatId} images={content.images} />
              {content.files?.map((file, index) => <Attachment key={index} file={file} chatId={chatId} t={t} notify={notify} />)}
              {content.text && <div className="pc-user-text"><SentText text={content.text} lang={lang} /></div>}
            </Message>
            <MessageActions onQuote={() => onQuote(message)} />
          </div>
        case 'assistant':
          return <PartnerSide key={key} avatar={avatar} className="pc-row" data-role="assistant" data-seq={message.seq} id={'pc-message-' + message.id}>
            {content.text && <Message role="assistant"><MarkdownText {...props} text={content.text} /></Message>}
            {content.interrupted && <div className="pc-meta">{t.interrupted}</div>}
            {content.text && <div className="task-actions">
              <MessageActions onQuote={() => onQuote(message)} />
              <Feedback lang={lang} chatId={chatId} seq={message.seq} />
            </div>}
          </PartnerSide>
        case 'work':
          return <PartnerSide key={key}>
            <WorkItem item={item} live={item === liveWork} transcript={preferences.transcript} codeView={preferences.codeView}
              expanded={expanded.get(key).open} onExpanded={open => setOverrides(prev => new Map(prev).set(key, { current: expanded.get(key).current, open }))}
              streamingReasoning={item === liveWork && Boolean(chat.streaming?.reasoning)} partnerName={name} store={store} chatId={chatId} />
            {presented(item.steps).map(path => <Deliverable {...props} key={path} path={path} label={path.split(/[\\/]/).at(-1)} />)}
          </PartnerSide>
        case 'approval':
        case 'question':
          return <PartnerSide key={key}><DecisionLine item={item} partnerName={name} /></PartnerSide>
        default:
          return <React.Fragment key={key}>
            <HostNote item={item} partnerName={name} />
            {!live && !chat.queue.inputs.length && item.kind === 'error' && content.kind === 'turn-failed' && item === items.at(-1) && lastUser &&
              <Button size="sm" onClick={() => onRetry(lastUser)}>{t.retry}</Button>}
          </React.Fragment>
      }
    })}
    {chat.streaming?.text && <PartnerSide avatar={avatar}>
      <Message role="stream"><MarkdownText {...props} text={chat.streaming.text} /></Message>
    </PartnerSide>}
    {live && !chat.streaming?.text && !liveWork && !chat.interactions.length && <PartnerSide avatar={avatar}>
      <div className="pc-pending"><WorkingLamp label={t.replying} />{t.replying}</div>
    </PartnerSide>}
  </>
}
