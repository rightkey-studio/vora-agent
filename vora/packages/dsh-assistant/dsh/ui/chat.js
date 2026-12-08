import * as React from 'react'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import { PartnerAvatar } from './avatars.js'
import { Button, IconButton, PortalContainer, TooltipProvider } from './controls.js'
import {
  AlertIcon, ApprovedIcon, ChevronIcon, CloseIcon, DeleteIcon, EditIcon, ExpandIcon, FileIcon, MicIcon, QuestionIcon, QuoteIcon,
  RebuiltIcon, RejectedIcon, SendIcon, SettingsIcon, ShrinkIcon, ThinkingIcon, ToolIcon, VoiceCallIcon,
} from './icons.js'
import { AddPicker, ModelControls, SuggestingInput, commandOf, engineName } from './composer-tools.js'
import { SettingsDrawer } from './settings.js'
import { buildTimeline, plainText, toolName, toolState, workSummary } from './timeline.js'

const h = React.createElement
const { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } = React

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const IMAGE_MAX_BYTES = 10 * 1024 * 1024
// Other files go byte for byte over the chat's RPC, as the Host bounds them (attachments.js).
const FILE_MAX_BYTES = 20 * 1024 * 1024
const FILES_PER_INPUT = 10
const IMAGES_PER_INPUT = 4
const SUGGESTION_SETTLE_MS = 500
// Cindy's registered-switch notice stays this long, then fades out (D-207).
const SWITCH_NOTICE_MS = 4000
const NOTICE_FADE_MS = 200
const DETAIL_MAX_LENGTH = 4000
const REBUILD_REASONS = {
  restart: '重启伙伴', compact: '上下文压缩', 'preset-change': '更换工作方式', 'context-overflow': '上下文已满', 'compaction-failed': '压缩失败',
  migration: '迁入伙伴系统', 'native-session-recovery': '原会话已丢失',
}
const APPROVAL_OUTCOMES = { allowed: '已批准', rejected: '已拒绝', cancelled: '审批已取消' }
// MarkdownText reads these for its code blocks and footnotes; without them a code block fails to render.
export const MARKDOWN_LABELS = Object.freeze({ code: Object.freeze({ copyLabel: '复制', copiedLabel: '已复制' }), footnotes: '脚注' })

const clip = text => (text.length > DETAIL_MAX_LENGTH ? `${text.slice(0, DETAIL_MAX_LENGTH)}\n…` : text)

function prettyArguments(raw) {
  if (typeof raw !== 'string') return JSON.stringify(raw ?? {}, null, 2)
  try { return JSON.stringify(JSON.parse(raw), null, 2) } catch { return raw }
}

// The nine-pixel lamp of the Assistant shell: something is being worked on.
function WorkingLamp({ label }) {
  return h('span', { className: 'pc-lamp', role: 'img', 'aria-label': label },
    Array.from({ length: 9 }, (_, index) => h('i', { key: index, style: { animationDelay: `${((index % 3) + Math.abs(Math.floor(index / 3) - 1)) * 90}ms` } })))
}

function useChat(store, partnerId) {
  return useSyncExternalStore(store.subscribe, () => store.get(partnerId), () => store.get(partnerId))
}

function StoredImage({ store, partnerId, image }) {
  const [url, setUrl] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    store.image(partnerId, image).then(value => { if (live) setUrl(value) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [partnerId, image.id])
  const name = image.name || '图片'
  if (failed) return h('span', { className: 'pc-thumb', 'data-state': 'missing', role: 'img', 'aria-label': `${name}（已不存在）` })
  return url ? h('img', { className: 'pc-thumb', src: url, alt: name, draggable: false }) : h('span', { className: 'pc-thumb', 'data-state': 'loading', role: 'img', 'aria-label': name })
}

const sizeText = bytes => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

// Files other than images, by name and size; the partner reads them with its tools.
function Files({ files, onRemove = null, busy = false }) {
  if (!files?.length) return null
  return h('ul', { className: 'pc-files' }, files.map(file => h('li', { key: file.key ?? file.id, className: 'pc-file' },
    h(FileIcon), h('span', { className: 'pc-file-name' }, file.name || '文件'), h('span', { className: 'pc-file-size' }, sizeText(file.bytes ?? file.size ?? 0)),
    onRemove ? h(IconButton, { label: `移除${file.name || '文件'}`, className: 'pc-file-remove', 'aria-disabled': busy ? 'true' : undefined, onClick: () => { if (!busy) onRemove(file) } }, h(CloseIcon)) : null)))
}

function Images({ store, partnerId, images, produced = false }) {
  if (!images?.length) return null
  return h('div', { className: 'pc-thumbs', 'data-produced': produced ? 'true' : undefined }, images.map(image => h(StoredImage, { key: image.id, store, partnerId, image })))
}

// The quoted message in one line: its images by count, then its words.
const quoteLine = quote => [quote.images ? `${quote.images} 张图片` : '', quote.files ? `${quote.files} 个文件` : '', plainText(quote.text)].filter(Boolean).join('，')

function QuoteBlock({ quote, partnerName, onJump }) {
  const author = quote.role === 'user' ? '你' : partnerName
  const text = quoteLine(quote)
  return h('button', { type: 'button', className: 'pc-quote', onClick: onJump, 'aria-label': `引用 ${author}：${text}，跳到原消息` },
    h('span', { className: 'pc-quote-author' }, author),
    h('span', { className: 'pc-quote-text' }, text))
}

function MessageActions({ onQuote }) {
  return h('div', { className: 'pc-message-actions' },
    h(IconButton, { label: '引用回复', onClick: onQuote }, h(QuoteIcon)))
}

function UserMessage({ item, store, partnerId, partnerName, onQuote, onJump }) {
  const { content } = item.message
  return h('div', { className: 'pc-row', 'data-role': 'user', 'data-seq': item.message.seq, id: `pc-message-${item.message.id}` },
    h('div', { className: 'pc-user' },
      content.quote ? h(QuoteBlock, { quote: content.quote, partnerName, onJump: () => onJump(content.quote.messageId) }) : null,
      h(Images, { store, partnerId, images: content.images }),
      h(Files, { files: content.files }),
      content.text ? h('div', { className: 'pc-user-text' }, content.text) : null),
    h(MessageActions, { onQuote: () => onQuote(item.message) }))
}

// The partner's column of the timeline, in Cindy's shape for a partner chat:
// its face beside what it says, and its work, decisions and cards in the same
// column without the face again. `partner` is given where the partner speaks.
function PartnerSide({ partner = null, className = '', children, ...row }) {
  return h('div', { ...row, className: `pc-side ${className}`.trim() },
    partner ? h(PartnerAvatar, { partner }) : h('span', { className: 'pc-side-gap', 'aria-hidden': true }),
    h('div', { className: 'pc-side-body' }, children))
}

function AssistantMessage({ item, partner, onQuote }) {
  const { content } = item.message
  return h(PartnerSide, { partner: content.text ? partner : null, className: 'pc-row', 'data-role': 'assistant', 'data-seq': item.message.seq, id: `pc-message-${item.message.id}` },
    content.text ? h('div', { className: 'pc-assistant' }, h(MarkdownText, { text: content.text, labels: MARKDOWN_LABELS })) : null,
    content.interrupted ? h('div', { className: 'pc-meta' }, '已停止') : null,
    content.text ? h(MessageActions, { onQuote: () => onQuote(item.message) }) : null)
}

function ToolStep({ step, live }) {
  const [open, setOpen] = useState(false)
  const state = toolState(step)
  const stateText = state === 'failed' ? '失败' : state === 'done' ? '完成' : live ? '进行中' : '未完成'
  const detailId = `pc-tool-${step.key}`
  return h('li', { className: 'pc-step', 'data-kind': 'tool', 'data-state': state === 'running' && !live ? 'unfinished' : state },
    h('button', { type: 'button', className: 'pc-step-head', 'aria-expanded': open, 'aria-controls': detailId, onClick: () => setOpen(!open) },
      h(ToolIcon), h('span', { className: 'pc-step-name' }, toolName(step)), h('span', { className: 'pc-step-state' }, stateText), h(ChevronIcon, { className: 'pc-chevron' })),
    open ? h('div', { id: detailId, className: 'pc-step-detail' },
      step.use ? h('pre', { className: 'pc-code', 'aria-label': '调用参数' }, clip(prettyArguments(step.use.content.arguments))) : null,
      step.result ? h('pre', { className: 'pc-code', 'data-error': step.result.content.isError ? 'true' : undefined, 'aria-label': '返回结果' }, clip(step.result.content.text || '（无输出）')) : null) : null)
}

// What the work produced (a generated image) stays in sight while its steps are folded.
function WorkItem({ item, live, streamingReasoning, partnerName, store, partnerId }) {
  const [open, setOpen] = useState(false)
  const runningTool = live ? item.steps.findLast(step => step.kind === 'tool' && !step.result) : null
  const label = runningTool ? `正在使用 ${toolName(runningTool)}` : streamingReasoning ? '正在思考' : workSummary(item.steps)
  const bodyId = `pc-work-${item.key}`
  return h('div', { className: 'pc-work', 'data-seqs': item.seqs.join(' '), 'data-live': live ? 'true' : undefined },
    h('button', { type: 'button', className: 'pc-work-head', 'aria-expanded': open, 'aria-controls': bodyId, onClick: () => setOpen(!open) },
      live ? h(WorkingLamp, { label: '工作中' }) : item.steps.some(step => step.kind === 'tool') ? h(ToolIcon) : h(ThinkingIcon),
      h('span', { className: 'pc-work-label' }, label),
      h(ChevronIcon, { className: 'pc-chevron' })),
    open ? h('ol', { id: bodyId, className: 'pc-work-body' },
      item.steps.map(step => step.kind === 'tool'
        ? h(ToolStep, { key: step.key, step, live })
        : h('li', { key: step.key, className: 'pc-step', 'data-kind': step.kind },
          h('div', { className: 'pc-step-head', 'data-static': 'true' }, h(ThinkingIcon), h('span', { className: 'pc-step-name' }, step.kind === 'plan' ? '计划' : '思考')),
          h('p', { className: 'pc-thought' }, step.message.content.text ?? ''))),
      streamingReasoning ? h('li', { className: 'pc-step', 'data-kind': 'thinking' }, h('p', { className: 'pc-thought' }, streamingReasoning)) : null) : null,
    h(Images, { store, partnerId, images: item.steps.flatMap(step => step.result?.content.images ?? []), produced: true }),
    item.decisions.map(decision => h(DecisionLine, { key: decision.key, item: decision, partnerName, nested: true })))
}

// Inside a work item the work item lists this row's seq.
function DecisionLine({ item, partnerName, nested = false }) {
  const { content } = item.message
  const seq = nested ? undefined : item.message.seq
  if (item.kind === 'approval') {
    const outcome = APPROVAL_OUTCOMES[content.outcome] ?? content.outcome
    return h('div', { className: 'pc-decision', 'data-outcome': content.outcome, 'data-seq': seq },
      content.outcome === 'allowed' ? h(ApprovedIcon) : h(RejectedIcon),
      h('span', null, `${outcome}：${content.reason || content.toolName || '操作'}`))
  }
  const answers = content.answer?.answers ?? []
  const text = content.outcome === 'answered'
    ? content.questions.map(question => {
      const answer = answers.find(row => row.id === question.id)
      return `${question.question} ${[...(answer?.selected ?? []), ...(answer?.custom ? [answer.custom] : [])].join('、') || '（未作答）'}`
    }).join('；')
    : `${partnerName}的提问已取消`
  return h('div', { className: 'pc-decision', 'data-outcome': content.outcome, 'data-seq': seq },
    h(QuestionIcon), h('span', null, content.outcome === 'answered' ? `已回答：${text}` : text))
}

function HostNote({ item, partnerName }) {
  const { content } = item.message
  if (item.kind === 'error') {
    const text = content.kind === 'send-failed' ? `消息未能发出：${content.message}`
      : content.kind === 'switch-failed' ? `没能换到 ${engineName(content.engine)}，消息还在排队：${content.message}`
        : `这一轮出错：${content.message || content.code || '未知错误'}`
    return h('div', { className: 'pc-error', role: 'note', 'data-seq': item.message.seq }, h(AlertIcon), h('span', null, text))
  }
  if (item.kind === 'switch') return h(SwitchDivider, { item })
  if (content.kind === 'voice-call') return h(VoiceCallNote, { item, partnerName })
  // A plugin's note (a call transcript line) shows the plugin's own one-line summary when it gave one.
  const text = content.kind === 'interrupted' ? '已停止这一轮'
    : content.kind === 'compacted' ? '已压缩上下文，较早的对话由摘要代替'
    : content.kind === 'model-change' ? `之后由 ${content.modelName} 回答${content.effortName ? `（思考档位 ${content.effortName}）` : ''}`
      : content.summary || content.text || '提示'
  return h('div', { className: 'pc-divider', role: 'separator', 'data-seq': item.message.seq, 'aria-label': text },
    h('span', null, text))
}

// A stretch of a voice call: what Eva said and heard there, folded under one line.
function VoiceCallNote({ item, partnerName }) {
  const [open, setOpen] = useState(false)
  const { lines } = item.message.content
  const bodyId = `pc-voice-call-${item.message.id}`
  const label = `语音通话 · ${lines.length} 句`
  return h('div', { className: 'pc-switch', 'data-seq': item.message.seq },
    h('div', { className: 'pc-divider', role: 'separator', 'aria-label': label },
      h('span', null, label),
      h('button', { type: 'button', className: 'pc-link', 'aria-expanded': open, 'aria-controls': bodyId, onClick: () => setOpen(!open) }, open ? '收起' : '查看')),
    open ? h('pre', { id: bodyId, className: 'pc-code pc-handoff' }, lines.map(line => `${line.role === 'user' ? '我' : partnerName}：${line.text}`).join('\n')) : null)
}

// A new native session for the same conversation: a switch of engine says
// which engines and which model answers from now on (Cindy's agent switch
// row, U-035), any other rebuild says why.
function SwitchDivider({ item }) {
  const [open, setOpen] = useState(false)
  const { content } = item.message
  const bodyId = `pc-handoff-${item.message.id}`
  const label = content.reason !== 'engine-switch' ? `已重建上下文：${REBUILD_REASONS[content.reason] ?? content.reason}`
    : `已从 ${engineName(content.fromEngine)} 换到 ${engineName(content.route?.engine)}${content.modelName ? `，之后由 ${content.modelName} 回答` : ''}`
  return h('div', { className: 'pc-switch', 'data-seq': item.message.seq },
    h('div', { className: 'pc-divider', role: 'separator', 'aria-label': label },
      h('span', null, h(RebuiltIcon), label),
      content.handoff ? h('button', { type: 'button', className: 'pc-link', 'aria-expanded': open, 'aria-controls': bodyId, onClick: () => setOpen(!open) }, open ? '收起交接' : '查看交接') : null),
    open ? h('pre', { id: bodyId, className: 'pc-code pc-handoff' }, content.handoff) : null)
}

function ApprovalCard({ interaction, onAnswer }) {
  const [busy, setBusy] = useState(false)
  const answer = async decision => {
    if (busy) return
    setBusy(true)
    await onAnswer({ decision })
    setBusy(false)
  }
  return h('section', { className: 'pc-card', 'aria-label': '需要批准' },
    h('h3', { className: 'pc-card-title' }, '需要批准'),
    interaction.reason ? h('p', { className: 'pc-card-text' }, interaction.reason) : null,
    h('code', { className: 'pc-card-meta' }, interaction.toolName),
    h('div', { className: 'pc-card-actions' },
      h(Button, { variant: 'secondary', 'aria-disabled': busy ? 'true' : undefined, onClick: () => answer('reject') }, '拒绝'),
      h(Button, { variant: 'primary', 'aria-disabled': busy ? 'true' : undefined, 'aria-busy': busy ? 'true' : undefined, onClick: () => answer('allow') }, '批准')))
}

function QuestionCard({ interaction, onAnswer }) {
  const [selected, setSelected] = useState({})
  const [custom, setCustom] = useState({})
  const [busy, setBusy] = useState(false)
  const answered = question => (selected[question.id]?.length ?? 0) > 0 || Boolean(custom[question.id]?.trim())
  const ready = interaction.questions.every(answered)
  const toggle = (question, label) => {
    const current = selected[question.id] ?? []
    const next = question.multiSelect ? (current.includes(label) ? current.filter(value => value !== label) : [...current, label]) : (current.includes(label) ? [] : [label])
    setSelected({ ...selected, [question.id]: next })
  }
  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    await onAnswer({ answers: interaction.questions.map(question => ({ id: question.id, selected: selected[question.id] ?? [], ...(custom[question.id]?.trim() ? { custom: custom[question.id].trim() } : {}) })) })
    setBusy(false)
  }
  return h('section', { className: 'pc-card', 'aria-label': '需要回答' },
    interaction.questions.map(question => h('div', { key: question.id, className: 'pc-question', role: 'group', 'aria-labelledby': `pc-question-${interaction.id}-${question.id}` },
      question.header ? h('span', { className: 'pc-chip' }, question.header) : null,
      h('h3', { id: `pc-question-${interaction.id}-${question.id}`, className: 'pc-card-title' }, question.question),
      question.detail ? h('p', { className: 'pc-card-text' }, question.detail) : null,
      question.options.length ? h('div', { className: 'pc-options' }, question.options.map(option => {
        const pressed = (selected[question.id] ?? []).includes(option.label)
        return h('button', { key: option.label, type: 'button', className: 'pc-option', 'aria-pressed': pressed, onClick: () => toggle(question, option.label) },
          h('span', { className: 'pc-option-label' }, option.label),
          option.description ? h('span', { className: 'pc-option-description' }, option.description) : null)
      })) : null,
      h('textarea', {
        className: 'pc-textarea', rows: 2, value: custom[question.id] ?? '', placeholder: question.options.length ? '其他回答（可选）' : '写下你的回答',
        'aria-label': `${question.question} 的回答`, onChange: event => setCustom({ ...custom, [question.id]: event.target.value }),
      }))),
    h('div', { className: 'pc-card-actions' }, h(Button, { variant: 'primary', 'aria-disabled': !ready || busy ? 'true' : undefined, 'aria-busy': busy ? 'true' : undefined, onClick: submit }, '提交回答')))
}

// One edit at a time: while a draft edits (or is about to edit) an input,
// the other inputs cannot be edited; the edited one cannot be deleted while its edit is on its way.
function QueuePanel({ chat, store, partnerId, edit }) {
  const { inputs, paused } = chat.queue
  if (inputs.length === 0) return null
  const editingId = edit && ['holding', 'editing', 'saving'].includes(edit.phase) ? edit.inputId : null
  return h('section', { className: 'pc-queue', 'aria-label': '等待发送' },
    h('div', { className: 'pc-queue-head' },
      h('span', { className: 'pc-queue-title' }, paused ? `已暂停，${inputs.length} 条等待发送` : `${inputs.length} 条等待发送`),
      paused ? h(Button, { variant: 'quiet', onClick: () => store.resumeQueue(partnerId) }, '继续发送') : null),
    h('ol', { className: 'pc-queue-list' }, inputs.map(input => {
      const locked = edit !== null
      const fixed = input.id === editingId && edit.phase !== 'editing'
      return h('li', { key: input.id, className: 'pc-queue-item', 'data-editing': input.id === editingId ? 'true' : undefined },
        h(Images, { store, partnerId, images: input.content.images }),
        h('span', { className: 'pc-queue-text' }, input.content.text || [input.content.images?.length ? `${input.content.images.length} 张图片` : '', input.content.files?.length ? `${input.content.files.length} 个文件` : ''].filter(Boolean).join('，')),
        h(IconButton, { label: '编辑这条消息', 'aria-disabled': locked ? 'true' : undefined, onClick: () => { if (!locked) store.startEdit(partnerId, input) } }, h(EditIcon)),
        h(IconButton, { label: '删除这条消息', 'aria-disabled': fixed ? 'true' : undefined, onClick: () => { if (!fixed) store.removeQueued(partnerId, input.id) } }, h(DeleteIcon)))
    })))
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

const DETACHED_NOTE = { 'input-sent': '原消息已发出，修改可作为新消息发送', 'not-found': '原消息已删除，修改可作为新消息发送' }

// The composer writes the partner's draft in the store. Editing a queued input
// saves into that input; once the input has left the queue the draft can go
// as a new message instead (see chat-store.js).
//
// The text sits over a toolbar, always: the toolbar's menus take focus, so a
// box that folded away with focus would close under them. The main button
// follows the draft: a voice call while it is empty, send once there is
// something to send, stop while a turn runs.
//
// After a turn that ended normally, an empty composer shows the thinking
// suggestion where the placeholder is, in its colour, beside a Tab key: Tab
// (or the key) puts it into the draft, Enter sends it as it is. It is drawn
// over the field and never part of the draft, so typing hides it and an
// emptied draft shows it again; the main button stays the voice call.
function Composer({ chat, store, call, partnerId, draft, name, paused, engineOff, onResume, onNotice, onSend, onOpenEngines }) {
  const input = useRef(null)
  const picker = useRef(null)
  const focusRequest = useRef(draft.focus)
  const [large, setLarge] = useState(false)
  const [switchNotice, setSwitchNotice] = useState(null)
  const phase = draft.edit?.phase ?? null
  const editing = phase === 'editing' || phase === 'saving'
  const detached = phase === 'detached' || phase === 'sending'
  const busy = phase === 'saving' || phase === 'sending'
  const setDraft = update => store.updateDraft(partnerId, update)
  const empty = !draft.text.trim() && draft.images.length === 0 && draft.files.length === 0

  // A registered switch is said for a moment; a later one starts the moment again.
  useEffect(() => {
    if (!switchNotice || switchNotice.leaving) return
    const leave = setTimeout(() => setSwitchNotice(current => (current === switchNotice ? { ...current, leaving: true } : current)), SWITCH_NOTICE_MS)
    return () => clearTimeout(leave)
  }, [switchNotice])
  useEffect(() => {
    if (!switchNotice?.leaving) return
    const gone = setTimeout(() => setSwitchNotice(current => (current === switchNotice ? null : current)), NOTICE_FADE_MS)
    return () => clearTimeout(gone)
  }, [switchNotice])
  useEffect(() => setSwitchNotice(null), [partnerId])

  // A large field takes its height from the stylesheet; otherwise it follows its text.
  useLayoutEffect(() => {
    const element = input.current
    if (!element) return
    if (large) { element.style.height = ''; return }
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 200)}px`
  }, [draft.text, large])

  // Focus follows the draft's own requests, not the composer appearing.
  useEffect(() => {
    if (draft.focus === focusRequest.current) return
    focusRequest.current = draft.focus
    input.current?.focus()
  }, [draft.focus])

  // Files from this computer, as Cindy's 「添加文件、图片或视频」: an image the
  // model can see goes as an image; anything else as a file it reads with its tools.
  async function attach(files) {
    if (busy) return
    const images = []
    const others = []
    for (const file of files) {
      if (file.size === 0) { onNotice(`${file.name} 是空文件`); continue }
      if (IMAGE_TYPES.includes(file.type) && file.size <= IMAGE_MAX_BYTES) images.push(file)
      else if (file.size > FILE_MAX_BYTES) onNotice(`${file.name} 超过 ${FILE_MAX_BYTES / 1024 / 1024} MB`)
      else others.push(file)
    }
    const imageRoom = IMAGES_PER_INPUT - draft.images.length
    const fileRoom = FILES_PER_INPUT - draft.files.length
    if (images.length > imageRoom) onNotice(`一条消息最多带 ${IMAGES_PER_INPUT} 张图片`)
    if (others.length > fileRoom) onNotice(`一条消息最多带 ${FILES_PER_INPUT} 个文件`)
    const addedImages = []
    for (const file of images.slice(0, Math.max(0, imageRoom))) {
      const url = await readImage(file)
      addedImages.push({ key: crypto.randomUUID(), kind: 'new', mediaType: file.type, name: file.name, data: url.slice(url.indexOf(',') + 1), url })
    }
    const addedFiles = []
    for (const file of others.slice(0, Math.max(0, fileRoom))) {
      const url = await readImage(file)
      addedFiles.push({ key: crypto.randomUUID(), kind: 'new', name: file.name, size: file.size, data: url.slice(url.indexOf(',') + 1) })
    }
    if (addedImages.length || addedFiles.length) setDraft(current => ({ ...current, images: [...current.images, ...addedImages], files: [...current.files, ...addedFiles] }))
  }

  // The reference panel, opened by the + or by an `@` typed as a word (`target` is where that `@` stands).
  const [mentionRequest, setMentionRequest] = useState(null)
  const caretAfter = useRef(null)
  useLayoutEffect(() => {
    if (caretAfter.current === null || !input.current) return
    input.current.focus()
    input.current.setSelectionRange(caretAfter.current, caretAfter.current)
    caretAfter.current = null
  })

  // A chosen reference takes the `@`'s place, or goes at the end as a word of its own.
  function insertReference(reference, target) {
    setDraft(current => {
      if (!target) {
        const text = `${current.text}${current.text && !/\s$/.test(current.text) ? ' ' : ''}${reference} `
        caretAfter.current = text.length
        return { ...current, text }
      }
      const after = current.text.slice(target.end)
      const inserted = `${reference}${after.startsWith(' ') ? '' : ' '}`
      caretAfter.current = target.start + inserted.length + (after.startsWith(' ') ? 1 : 0)
      return { ...current, text: `${current.text.slice(0, target.start)}${inserted}${after}` }
    })
  }

  function removeMention(target) {
    caretAfter.current = target.start
    setDraft(current => ({ ...current, text: `${current.text.slice(0, target.start)}${current.text.slice(target.end)}` }))
  }

  // Closed without a choice: the `@` stays as written and writing goes on after it.
  function closeMention(target) {
    if (!target) return
    caretAfter.current = target.end
    setDraft(current => ({ ...current }))
  }

  const blocked = empty || busy || phase === 'holding' || ((paused || engineOff) && !editing)
  const awaitsSuggestion = draft.text === '' && draft.images.length === 0 && draft.files.length === 0 && !draft.quote && !phase && !paused && !engineOff && !chat.running
  const suggested = awaitsSuggestion ? store.suggestion(partnerId) : null
  const newestSeq = chat.messages.at(-1)?.seq ?? null

  // A short settle after the turn: the engine reports the end before it is idle again.
  useEffect(() => {
    if (!awaitsSuggestion || chat.phase !== 'ready') return
    const timer = setTimeout(() => store.requestSuggestion(partnerId), SUGGESTION_SETTLE_MS)
    return () => clearTimeout(timer)
  }, [awaitsSuggestion, chat.phase, newestSeq, partnerId])

  function takeSuggestion() {
    store.takeSuggestion(partnerId)
    input.current?.focus()
  }

  // A draft that is only a command runs it; images or a quote make it an ordinary message.
  const command = !phase && draft.images.length === 0 && draft.files.length === 0 && !draft.quote ? commandOf(draft.text) : null

  function submit() {
    if (command) {
      store.runCommand(partnerId, command.name)
      return
    }
    if (suggested !== null) store.takeSuggestion(partnerId)
    else if (blocked) return
    if (!editing) onSend()
    setLarge(false)
    store.submit(partnerId)
  }

  // Esc cancels an edit, which leaves the queued input as it was. A detached
  // draft is the only copy of its changes, so only its explicit button drops it.
  function onKeyDown(event) {
    if (event.key === 'Tab' && suggested !== null && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey && !event.repeat && !event.nativeEvent.isComposing) {
      event.preventDefault()
      takeSuggestion()
    } else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    } else if (event.key === 'Escape' && phase === 'editing') {
      event.preventDefault()
      store.cancelEdit(partnerId)
    } else if (event.key === 'Escape' && draft.quote && !busy) {
      event.preventDefault()
      setDraft(current => ({ ...current, quote: null }))
    } else if (event.key === 'Escape' && large) {
      event.preventDefault()
      setLarge(false)
    }
  }

  // Pressing on the box outside its controls writes in it, the way a field does.
  function onMouseDown(event) {
    if (event.target.closest('button, input, textarea, [role="combobox"], [role="listbox"], .pc-thumbs, .pc-files, .pc-composer-chip')) return
    event.preventDefault()
    input.current?.focus()
  }

  const main = editing || !empty ? 'send' : chat.running ? 'stop' : 'call'
  const mainButton = {
    send: { label: editing ? '保存修改' : chat.running ? '排队发送' : '发送', 'aria-disabled': blocked ? 'true' : undefined, 'aria-busy': busy ? 'true' : undefined, onClick: submit },
    stop: { label: '停止这一轮', onClick: () => store.interrupt(partnerId) },
    call: { label: '语音通话', onClick: () => onNotice('语音通话还在接入中') },
  }[main]

  return h('div', {
    className: 'pc-composer', 'data-large': large ? 'true' : undefined, 'data-editing': editing || detached ? 'true' : undefined, onMouseDown,
  },
    paused ? h('div', { className: 'pc-composer-chip', 'data-kind': 'paused' },
      h('span', null, `${name}已暂停，恢复后才能发送`),
      h(Button, { variant: 'quiet', onClick: onResume }, '恢复')) : null,
    // Cindy's registered switch, said with who answers then (U-035) for a moment after it is registered.
    switchNotice ? h('div', { className: 'pc-composer-chip', 'data-kind': 'switch', 'data-leaving': switchNotice.leaving ? 'true' : undefined, role: 'status' },
      h(RebuiltIcon),
      h('span', null, `已登记切换：发出下一条消息时换到 ${engineName(switchNotice.engine)}，由 ${switchNotice.model} 回答`)) : null,
    editing || detached ? h('div', { className: 'pc-composer-chip', 'data-kind': detached ? 'detached' : 'editing' },
      h('span', null, detached ? DETACHED_NOTE[draft.edit.gone] : '编辑等待发送的消息'),
      h(IconButton, { label: detached ? '放弃修改' : '取消编辑', 'aria-disabled': busy ? 'true' : undefined, onClick: () => store.cancelEdit(partnerId) }, h(CloseIcon))) : null,
    draft.quote ? h('div', { className: 'pc-composer-chip', 'data-kind': 'quote' },
      h(QuoteIcon),
      h('span', { className: 'pc-composer-quote' }, `${draft.quote.role === 'user' ? '你' : name}：${quoteLine(draft.quote)}`),
      h(IconButton, { label: '取消引用', 'aria-disabled': busy ? 'true' : undefined, onClick: () => { if (!busy) setDraft(current => ({ ...current, quote: null })) } }, h(CloseIcon))) : null,
    draft.images.length ? h('div', { className: 'pc-thumbs', 'data-editable': 'true' }, draft.images.map(image => h('span', { key: image.key, className: 'pc-thumb-slot' },
      image.url ? h('img', { className: 'pc-thumb', src: image.url, alt: image.name || '图片' }) : h(StoredImage, { store, partnerId, image }),
      h(IconButton, { label: `移除${image.name || '图片'}`, className: 'pc-thumb-remove', 'aria-disabled': busy ? 'true' : undefined, onClick: () => { if (!busy) setDraft(current => ({ ...current, images: current.images.filter(item => item.key !== image.key) })) } }, h(CloseIcon))))) : null,
    h(Files, { files: draft.files, busy, onRemove: file => setDraft(current => ({ ...current, files: current.files.filter(item => item.key !== file.key) })) }),
    h('input', { ref: picker, type: 'file', multiple: true, hidden: true, tabIndex: -1, onChange: event => { attach([...event.target.files]); event.target.value = '' } }),
    h(AddPicker, { call, partnerId, busy, request: mentionRequest, onInsert: insertReference, onRemoveMention: removeMention, onClose: closeMention, onAttach: () => picker.current.click(), onNotice }),
    h('div', { className: 'pc-composer-field' },
      h(SuggestingInput, {
        call, partnerId, inputRef: input, onMention: target => setMentionRequest({ id: Date.now(), target }), className: 'pc-input', rows: 1, value: draft.text, placeholder: suggested === null ? `给 ${name} 发消息` : '', 'aria-label': `给 ${name} 发消息`, readOnly: busy,
        onText: text => setDraft(current => ({ ...current, text })),
        onKeyDown,
        onPaste: event => {
          const files = [...(event.clipboardData?.files ?? [])].filter(file => file.type.startsWith('image/'))
          if (files.length) { event.preventDefault(); attach(files) }
        },
      }),
      suggested === null ? null : h('div', { className: 'pc-suggestion' },
        h('span', { className: 'pc-suggestion-text', 'aria-hidden': 'true' }, suggested),
        h('button', { type: 'button', className: 'pc-suggestion-key', 'aria-label': `Tab 填入建议：${suggested}`, onMouseDown: event => event.preventDefault(), onClick: takeSuggestion }, 'Tab')),
      h(IconButton, { label: large ? '缩小输入框' : '放大输入框', className: 'pc-composer-size', onClick: () => { setLarge(!large); input.current?.focus() } }, h(large ? ShrinkIcon : ExpandIcon))),
    h('div', { className: 'pc-composer-tools' }, h(ModelControls, { call, partnerId, onNotice, onOpenEngines, conversed: chat.messages.some(message => message.role === 'user'), modelChange: chat.messages.findLast(message => message.role === 'notice' && message.content?.kind === 'model-change')?.id ?? null, onSwitchRegistered: registered => setSwitchNotice({ ...registered, leaving: false }), engineSwitch: chat.messages.findLast(message => message.role === 'agent_switch')?.id ?? null })),
    h('div', { className: 'pc-composer-actions' },
      h(IconButton, { label: '语音输入', variant: 'soft', onClick: () => onNotice('语音输入还在接入中') }, h(MicIcon)),
      h(IconButton, { ...mainButton, variant: 'primary', className: 'pc-composer-main', 'data-mode': main },
        h('span', { className: 'pc-main-glyph', 'data-glyph': 'call' }, h(VoiceCallIcon)),
        h('span', { className: 'pc-main-glyph', 'data-glyph': 'send' }, h(SendIcon)),
        h('span', { className: 'pc-main-glyph', 'data-glyph': 'stop' }, h('span', { className: 'pc-stop-square' })))))
}

function useDraft(store, partnerId) {
  return useSyncExternalStore(store.subscribe, () => store.draft(partnerId), () => store.draft(partnerId))
}

// One partner's chat: the stored timeline with what is streaming now, the
// decisions waiting for the user, the queue and the composer. `partner` is
// the roster's entry, shown until the chat's own snapshot arrives. `settings`
// reaches the Host for the settings drawer and tells the roster what changed.
export function PartnerChat({ store, partnerId, partner: listed = null, settings }) {
  const chat = useChat(store, partnerId)
  const draft = useDraft(store, partnerId)
  const root = useRef(null)
  const scroller = useRef(null)
  const pinned = useRef(true)
  const older = useRef(null)
  const [container, setContainer] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsPage, setSettingsPage] = useState('home')
  const openSettings = page => { setSettingsPage(page); setSettingsOpen(true) }
  const partner = chat.partner ?? listed
  const paused = partner?.status === 'paused'
  // Why the partner's engine cannot take input now (the Host lacks an interface it needs), or null.
  const engineOff = partner?.engine?.available === false ? partner.engine.message : null

  useEffect(() => store.watch(partnerId), [partnerId])
  useEffect(() => { pinned.current = true }, [partnerId])

  // A control that disappears while focused (an answered card, a removed queue
  // row) would leave focus on the page,
  // where the next Esc closes the app (KB-168); the composer takes it instead.
  useEffect(() => {
    const node = root.current
    const onFocusOut = event => {
      if (event.relatedTarget) return
      const left = event.target
      requestAnimationFrame(() => {
        const active = node.ownerDocument.activeElement
        if (!left.isConnected && node.isConnected && (active === null || active === node.ownerDocument.body)) node.querySelector('.pc-input')?.focus()
      })
    }
    node.addEventListener('focusout', onFocusOut)
    return () => node.removeEventListener('focusout', onFocusOut)
  }, [])

  // A resized window, a growing dock or an image that loads keeps the bottom in view while the user is there.
  useEffect(() => {
    const element = scroller.current
    if (!element || typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(() => { if (pinned.current && older.current === null) element.scrollTop = element.scrollHeight })
    observer.observe(element)
    observer.observe(element.firstElementChild)
    return () => observer.disconnect()
  }, [])

  // Stay at the bottom while the user is there; keep the view still once older rows have been prepended.
  useLayoutEffect(() => {
    const element = scroller.current
    if (!element) return
    if (older.current !== null) {
      if (chat.messages[0]?.seq === older.current.firstSeq) return
      element.scrollTop = element.scrollHeight - older.current.distance
      older.current = null
    } else if (pinned.current) element.scrollTop = element.scrollHeight
  })

  const name = partner?.name ?? ''
  const items = buildTimeline(chat.messages)
  const lastUser = items.findLastIndex(item => item.kind === 'user')
  const live = chat.running
  const liveWork = live ? items.findLast((item, index) => index > lastUser && item.kind === 'work') : null
  const liveText = live ? chat.streaming.text : ''
  const liveReasoning = live ? chat.streaming.reasoning : ''

  function quote(message) {
    const text = message.content.text ?? ''
    const images = message.content.images?.length ?? 0
    store.updateDraft(partnerId, current => ({ ...current, quote: { messageId: message.id, role: message.role, text: text.length > 120 ? `${text.slice(0, 120)}…` : text, ...(images ? { images } : {}) }, focus: Date.now() }))
  }

  // A quoted message older than the rows shown is brought in page by page first.
  async function jump(messageId) {
    const find = () => root.current?.querySelector(`#pc-message-${CSS.escape(messageId)}`)
    while (root.current && !find() && store.get(partnerId).hasMore) {
      const shown = store.get(partnerId).messages.length
      await store.loadOlder(partnerId)
      // A page that failed to load leaves its error as the notice.
      if (store.get(partnerId).messages.length === shown) return
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
    const target = find()
    if (!target) {
      if (root.current) store.notify(partnerId, '原消息已不在这段对话里')
      return
    }
    target.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    target.dataset.flash = 'true'
    setTimeout(() => { delete target.dataset.flash }, 1200)
  }

  const respond = (interaction, answer) => store.respond(partnerId, interaction.id, answer)
  const showReasoningAlone = liveReasoning && !liveWork

  return h(PortalContainer.Provider, { value: container },
    h(TooltipProvider, null,
      h('section', { ref: node => { root.current = node; setContainer(current => current ?? node) }, className: 'dshp-partner-chat', 'aria-label': name ? `与 ${name} 的对话` : '伙伴对话', 'data-partner': partnerId },
        h('header', { className: 'pc-bar', 'data-window-drag': true },
          h(PartnerAvatar, { partner }),
          h('h2', { className: 'pc-title' }, name),
          live ? h(WorkingLamp, { label: `${name}正在回复` }) : null,
          paused ? h('span', { className: 'pc-status' }, '已暂停') : null,
          h('span', { className: 'pc-bar-spacer' }),
          h(IconButton, { label: '伙伴设置', className: 'pc-bar-action', 'aria-haspopup': 'dialog', 'aria-expanded': settingsOpen, onClick: () => openSettings('home') }, h(SettingsIcon))),
        h('div', {
          // Busy while loading or streaming, so assistive technology reads the reply once it settles, not every delta.
          ref: scroller, className: 'pc-scroll', role: 'log', 'aria-live': 'polite', 'aria-busy': chat.phase === 'loading' || live ? 'true' : undefined,
          onScroll: event => { const element = event.currentTarget; pinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48 },
        },
          h('div', { className: 'pc-column' },
            chat.phase === 'error' ? h('div', { className: 'pc-error', role: 'alert' }, h(AlertIcon), h('span', null, `读取对话失败：${chat.error}`)) : null,
            chat.phase === 'loading' ? h('div', { className: 'pc-pending', 'data-loading': 'true' }, h(WorkingLamp, { label: '正在读取对话' }), h('span', null, '正在读取对话')) : null,
            chat.hasMore ? h(Button, {
              variant: 'quiet', className: 'pc-older', 'aria-busy': chat.loadingOlder ? 'true' : undefined,
              onClick: () => {
                older.current = { distance: scroller.current.scrollHeight - scroller.current.scrollTop, firstSeq: chat.messages[0]?.seq }
                store.loadOlder(partnerId).finally(() => { if (older.current?.firstSeq === store.get(partnerId).messages[0]?.seq) older.current = null })
              },
            }, chat.loadingOlder ? '正在读取…' : '更早的消息') : null,
            chat.phase === 'ready' && items.length === 0 && !live ? h('p', { className: 'pc-empty' }, `和 ${name} 说点什么吧`) : null,
            items.map(item => {
              switch (item.kind) {
                case 'user': return h(UserMessage, { key: item.key, item, store, partnerId, partnerName: name, onQuote: quote, onJump: jump })
                case 'assistant': return h(AssistantMessage, { key: item.key, item, partner, onQuote: quote })
                case 'work': return h(PartnerSide, { key: item.key }, h(WorkItem, { item, live: item === liveWork, streamingReasoning: item === liveWork ? liveReasoning : '', partnerName: name, store, partnerId }))
                case 'approval':
                case 'question': return h(PartnerSide, { key: item.key }, h(DecisionLine, { item, partnerName: name }))
                default: return h(HostNote, { key: item.key, item, partnerName: name })
              }
            }),
            showReasoningAlone ? h(PartnerSide, null, h(WorkItem, { item: { key: 'live', seqs: [], steps: [], decisions: [] }, live: true, streamingReasoning: liveReasoning, partnerName: name })) : null,
            liveText ? h(PartnerSide, { partner, className: 'pc-row', 'data-role': 'assistant', 'data-live': 'true' }, h('div', { className: 'pc-assistant' }, h(MarkdownText, { text: liveText, labels: MARKDOWN_LABELS, streaming: true }))) : null,
            live && !liveText && !liveWork && !showReasoningAlone && chat.interactions.length === 0 ? h(PartnerSide, { partner }, h('div', { className: 'pc-pending' }, h(WorkingLamp, { label: '正在回复' }), h('span', null, '正在回复'))) : null,
            chat.interactions.map(interaction => h(PartnerSide, { key: interaction.id },
              h(interaction.kind === 'approval' ? ApprovalCard : QuestionCard, { interaction, onAnswer: answer => respond(interaction, answer) }))))),
        h('div', { className: 'pc-dock' },
          h('div', { className: 'pc-column' },
            chat.notice ? h('div', { className: 'pc-error', role: 'alert' }, h(AlertIcon), h('span', null, chat.notice), h(IconButton, { label: '关闭提示', onClick: () => store.dismissNotice(partnerId) }, h(CloseIcon))) : null,
            engineOff ? h('div', { className: 'pc-error', role: 'status', 'data-kind': 'engine' }, h(AlertIcon), h('span', null, engineOff)) : null,
            h(QueuePanel, { chat, store, partnerId, edit: draft.edit }),
            h(Composer, {
              chat, store, call: settings.call, partnerId, draft, name: name || '伙伴', paused, engineOff: Boolean(engineOff), onNotice: text => store.notify(partnerId, text), onSend: () => { pinned.current = true },
              onResume: () => store.act(partnerId, 'partners/pause', { paused: false }),
              onOpenEngines: () => openSettings('engines'),
            }))),
        h(SettingsDrawer, {
          open: settingsOpen, onOpenChange: setSettingsOpen, initialPage: settingsPage, partnerId, call: settings.call, onProfile: settings.onProfile, onDeleted: settings.onDeleted,
          activity: { running: chat.running, queued: chat.queue.inputs.length },
        }))))
}
