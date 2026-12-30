/** Vora conversation cards extracted from chat.js without its upstream Markdown and navigation imports. */
import * as React from 'react'
import { changedText } from '../general/preferences.mjs'
import { Button, ClippedText, Hint, IconButton } from '../../../packages/partners/ui/controls.js'
import { engineName } from '../../../packages/partners/ui/composer-tools.js'
import { GalleryContext, producedImages } from './files.mjs'
import { turnFailure } from './turn-failure.mjs'
import { AlertIcon, ApprovedIcon, CloseIcon, ConversationIcon, CopyIcon, DeleteIcon, EditIcon, FileIcon, ForwardIcon, QuestionIcon, QuoteIcon,
  RebuiltIcon, RejectedIcon, SteerIcon } from '../../../packages/partners/ui/icons.js'
import { delegating, everyStep, plainText, toolState } from '../../../packages/partners/ui/timeline.js'
import { activity, ageText, describeTool, durationText, exploreText, fileName, groupSteps, toolArguments, toolKind, workCopy, workLabel } from './work-text.mjs'

const h = React.createElement
const InstallReceipt = React.lazy(() => import('../win-aigc/InstallCard.jsx').then(({ InstallReceipt }) => ({ default: InstallReceipt })))
const { useEffect, useRef, useState } = React

const DETAIL_MAX_LENGTH = 4000
const REBUILD_REASONS = {
  restart: '重启伙伴', compact: '上下文压缩', 'preset-change': '更换工作方式', 'project-folders': '项目文件夹已更改', 'context-overflow': '上下文已满', 'compaction-failed': '压缩失败',
  migration: '迁入伙伴系统', 'native-session-recovery': '原会话已丢失',
}
const APPROVAL_OUTCOMES = { allowed: '已批准', rejected: '已拒绝', cancelled: '审批已取消' }
// `by` is the phone it was answered on; what was answered here says nothing of it.
const answeredFrom = ({ by }, outcome) => by ? `${outcome}（${by}）` : outcome
const clip = text => (text.length > DETAIL_MAX_LENGTH ? `${text.slice(0, DETAIL_MAX_LENGTH)}\n…` : text)

function prettyArguments(raw) {
  if (typeof raw !== 'string') return JSON.stringify(raw ?? {}, null, 2)
  try { return JSON.stringify(JSON.parse(raw), null, 2) } catch { return raw }
}

function StoredImage({ store, chatId, image }) {
  const [url, setUrl] = useState(null)
  const [failed, setFailed] = useState(false)
  const gallery = React.useContext(GalleryContext)
  useEffect(() => {
    let live = true
    store.image(chatId, image).then(value => { if (live) setUrl(value) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [chatId, image.id])
  const name = image.name || '图片'
  if (failed) return h('span', { className: 'pc-thumb', 'data-state': 'missing', role: 'img', 'aria-label': `${name}（已不存在）` })
  if (url && gallery) return h(gallery.Stored, { image, src: url, name })
  return url ? h('img', { className: 'pc-thumb', src: url, alt: name, draggable: false }) : h('span', { className: 'pc-thumb', 'data-state': 'loading', role: 'img', 'aria-label': name })
}

const sizeText = bytes => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

// Files other than images, by name and size, and conversations by their title; the partner reads them with its tools.
function Files({ files, onRemove = null, busy = false }) {
  if (!files?.length) return null
  return h('ul', { className: 'pc-files' }, files.map(file => h('li', { key: file.key ?? file.id, className: 'pc-file' },
    h(file.conversation ? ConversationIcon : FileIcon), h('span', { className: 'pc-file-name' }, file.conversation?.title ?? (file.name || '文件')), file.conversation ? null : h('span', { className: 'pc-file-size' }, sizeText(file.bytes ?? file.size ?? 0)),
    onRemove ? h(IconButton, { label: `移除${file.conversation?.title ?? (file.name || '文件')}`, className: 'pc-file-remove', 'aria-disabled': busy ? 'true' : undefined, onClick: () => { if (!busy) onRemove(file) } }, h(CloseIcon)) : null)))
}

function Images({ store, chatId, images, produced = false }) {
  if (!images?.length) return null
  return h('div', { className: 'pc-thumbs', 'data-produced': produced ? 'true' : undefined }, images.map(image => h(StoredImage, { key: image.id, store, chatId, image })))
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

// The row under a message. A reply shows it at the end of its turn; a sent message shows it on hover (DESIGN.md §7.7).
// `by` is the model that wrote it.
function MessageActions({ onQuote, onCopy, at, by, lang = 'zh', children }) {
  return h('div', { className: 'pc-message-actions' },
    h(IconButton, { label: workCopy[lang].copy, onClick: onCopy }, h(CopyIcon)),
    h(IconButton, { label: workCopy[lang].quote, onClick: onQuote }, h(QuoteIcon)),
    children,
    at ? h(Hint, { label: [new Date(at).toLocaleString(lang === 'en' ? 'en' : 'zh-CN'), by].filter(Boolean).join(lang === 'en' ? ', ' : '，') },
      h('time', { className: 'pc-message-time', dateTime: new Date(at).toISOString() }, ageText(at, lang))) : null)
}

// The replying side of the timeline, in Cindy's shape for a partner chat:
// its face beside the first thing in a turn, and everything after it in the
// same column without the face again. `avatar` is given only for that first row.
function PartnerSide({ avatar = null, className = '', children, ...row }) {
  return h('div', { ...row, className: `pc-side ${className}`.trim() },
    avatar ?? h('span', { className: 'pc-side-gap', 'aria-hidden': true }),
    h('div', { className: 'pc-side-body' }, children))
}

// A line that opens what is under it: text first, then an arrow that turns down.
function DisclosureHead({ open, controls, onToggle, className, children }) {
  return h('button', { type: 'button', className, 'aria-expanded': open, 'aria-controls': controls, onClick: onToggle },
    children, h(ForwardIcon, { className: 'pc-disclose' }))
}

// `busy` sweeps light across the words while the thing they name is going on.
function Doing({ verb, target, busy = false }) {
  return h('span', { className: 'pc-doing', 'data-busy': busy ? 'true' : undefined },
    h('span', { className: 'pc-doing-verb' }, verb), target ? ` ${target}` : null)
}

function ToolStep({ step, live, transcript, codeView, lang }) {
  const t = workCopy[lang]
  const [open, setOpen] = useState(transcript === 'verbose')
  const change = codeView && changedText(step)
  const state = toolState(step) === 'running' && !live ? 'unfinished' : toolState(step)
  const records = [step.use, step.result].filter(Boolean)
  const first = records[0]
  const detailId = `pc-tool-${step.key}`
  const args = toolArguments(step)
  const command = toolKind(step) === 'run' && typeof args.command === 'string' ? args.command : null
  const folder = fileName(args.workdir ?? args.cwd)
  const output = step.result && !step.result.content.stopped ? h('pre', { className: 'pc-code', 'data-error': step.result.content.isError ? 'true' : undefined, 'aria-label': t.output },
    clip(step.result.content.text || t.none)) : null
  // A sub-agent: what it was asked, what it did, what it came back with.
  const errand = step.children?.length > 0
  return h('li', { className: 'pc-step', 'data-kind': 'tool', 'data-state': state },
    h(DisclosureHead, { className: 'pc-step-head', open, controls: detailId, onToggle: () => setOpen(!open) },
      h(Doing, { ...describeTool(step, state === 'running', lang), busy: state === 'running' }),
      state === 'failed' || state === 'unfinished' ? h('span', { className: 'pc-step-state' }, t[state]) : null),
    open ? h('div', { id: detailId, className: 'pc-step-detail' },
      errand ? h(React.Fragment, null,
        args.prompt ? h('div', { className: 'pc-call' }, h('pre', { className: 'pc-code', 'aria-label': t.args }, clip(args.prompt))) : null,
        h('ol', { className: 'pc-work-body' }, stepRows(step.children, { live: live && (!step.result || delegating(step.children)), transcript, codeView, lang })),
        output && h('div', { className: 'pc-call' }, output)) : h('div', { className: 'pc-call' },
        change ? h(React.Fragment, null,
          h('div', { className: 'pc-call-path' }, change.path),
          h('pre', { className: 'pc-code general-before' }, clip(change.old)),
          h('pre', { className: 'pc-code general-after' }, clip(change.next)))
          : command !== null ? h('pre', { className: 'pc-code', 'aria-label': t.command },
            h('span', { className: 'pc-call-prompt' }, `${folder && folder + ' '}$ `), clip(command))
            : step.use ? h('pre', { className: 'pc-code', 'aria-label': t.args }, clip(prettyArguments(step.use.content.arguments))) : null,
        output),
      codeView && h('div', { className: 'pc-meta' }, [first.engine, records.map(row => '#' + row.seq).join(' → '),
        first.createdAt && new Date(first.createdAt).toLocaleString()].filter(Boolean).join(' · '))) : null)
}

// Rows for a run of steps; `startOf` gives when a thought began.
function stepRows(steps, trace, startOf = () => NaN) {
  return groupSteps(steps).map(step => {
    const key = step.key + ':' + trace.transcript
    if (step.kind === 'explore') return h(ExploreStep, { key, steps: step.steps, ...trace })
    if (step.kind === 'tool') return h(ToolStep, { key, step, ...trace })
    return h(ThoughtStep, { key, step, startedAt: startOf(step.message), transcript: trace.transcript, lang: trace.lang })
  })
}

function ExploreStep({ steps, ...props }) {
  const [open, setOpen] = useState(props.transcript === 'verbose')
  const busy = props.live && steps.some(step => toolState(step) === 'running')
  const bodyId = `pc-explore-${steps[0].key}`
  return h('li', { className: 'pc-step', 'data-kind': 'explore' },
    h(DisclosureHead, { className: 'pc-step-head', open, controls: bodyId, onToggle: () => setOpen(!open) },
      h(Doing, { verb: exploreText(steps, busy, props.lang), busy })),
    open ? h('ol', { id: bodyId, className: 'pc-work-body' }, steps.map(step => h(ToolStep, { key: step.key, step, ...props }))) : null)
}

function ThoughtStep({ step, startedAt, transcript, lang }) {
  const [open, setOpen] = useState(transcript === 'verbose')
  const words = step.message.content.text ?? ''
  const label = workLabel([step], startedAt, lang)
  const bodyId = `pc-thought-${step.key}`
  return h('li', { className: 'pc-step', 'data-kind': step.kind },
    words ? h(DisclosureHead, { className: 'pc-step-head', open, controls: bodyId, onToggle: () => setOpen(!open) }, h(Doing, { verb: label }))
      : h('div', { className: 'pc-step-head', 'data-static': 'true' }, h(Doing, { verb: label })),
    words && open ? h('p', { id: bodyId, className: 'pc-thought' }, words) : null)
}

// Seconds since `startedAt`, counted while the work is live.
function Elapsed({ startedAt, lang }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return Number.isFinite(startedAt) ? h('span', { className: 'pc-elapsed' }, durationText(now - startedAt, lang)) : null
}

// The work between two messages: one line saying how long it took, the steps indented under it.
// While it runs, the closed line says what is happening now and the open list ends with it.
// What the work produced (a generated image) stays in sight while its steps are folded.
// `shown` are the addresses of the pictures the answer itself shows.
// `startOf` gives the time of the row stored before a message, when its step began.
function WorkItem({ item, live, streamingReasoning, partnerName, store, chatId, shown,
  expanded, onExpanded, transcript = 'detailed', codeView = true, lang = 'zh', startOf = () => NaN }) {
  const [local, setLocal] = useState(false)
  const open = expanded ?? local
  const setOpen = onExpanded ?? setLocal
  const { steps } = item
  const opening = steps[0]
  const startedAt = startOf(opening.message ?? opening.use ?? opening.result)
  const now = live ? activity(steps, streamingReasoning, lang) : null
  const running = steps.some(step => step.kind === 'tool' && !step.result)
  const bodyId = `pc-work-${item.key}`
  const trace = { live, transcript, lang, codeView: codeView && transcript !== 'compact' }
  // A single thought opens straight to its words instead of to another line that opens.
  const thought = !live && steps.length === 1 && opening.kind === 'thinking' ? opening.message.content.text : null
  return h('div', { className: 'pc-work', 'data-seqs': item.seqs.join(' '), 'data-live': live ? 'true' : undefined },
    h(DisclosureHead, { className: 'pc-work-head', open, controls: bodyId, onToggle: () => setOpen(!open) },
      !live ? h(Doing, { verb: workLabel(steps, startedAt, lang) })
        : open ? h(Doing, { verb: workCopy[lang].working }) : h(Doing, { ...now, busy: true }),
      live ? h(Elapsed, { startedAt, lang }) : null),
    !open ? null : thought ? h('p', { id: bodyId, className: 'pc-thought' }, thought) : h('ol', { id: bodyId, className: 'pc-work-body' },
      stepRows(steps, trace, startOf),
      live && !running ? h('li', { className: 'pc-step', 'data-kind': 'now' },
        h('div', { className: 'pc-step-head', 'data-static': 'true' }, h(Doing, { ...now, busy: true }))) : null),
    h(Images, { store, chatId, images: producedImages(everyStep(steps), shown), produced: true }),
    item.decisions.map(decision => h(DecisionLine, { key: decision.key, item: decision, partnerName, nested: true })))
}

// Inside a work item the work item lists this row's seq.
function DecisionLine({ item, partnerName, nested = false }) {
  const { content } = item.message
  const seq = nested ? undefined : item.message.seq
  if (item.kind === 'approval') {
    if (content.outcome === 'allowed' && content.receipt?.app === 'win-aigc' && content.receipt.batch) {
      return h(React.Suspense, { fallback: null }, h(InstallReceipt, { batch: content.receipt.batch, seq }))
    }
    const outcome = APPROVAL_OUTCOMES[content.outcome] ?? content.outcome
    // A chat that was cleared shows nothing of it, so this one was turned down.
    if (content.toolName === 'chat_clear') {
      return h('div', { className: 'pc-decision', 'data-kind': 'approval', 'data-outcome': content.outcome, 'data-seq': seq }, h(RejectedIcon), h('span', null, '没有清空聊天记录'))
    }
    return h('div', { className: 'pc-decision', 'data-kind': 'approval', 'data-outcome': content.outcome, 'data-seq': seq },
      content.outcome === 'allowed' ? h(ApprovedIcon) : h(RejectedIcon),
      h('span', null, `${answeredFrom(content, outcome)}：${content.reason || content.toolName || '操作'}`))
  }
  const answers = content.answer?.answers ?? []
  const text = content.outcome === 'answered'
    ? content.questions.map(question => {
      const answer = answers.find(row => row.id === question.id)
      return `${question.question} ${[...(answer?.selected ?? []), ...(answer?.custom ? [answer.custom] : [])].join('、') || '（未作答）'}`
    }).join('；')
    : `${partnerName}的提问已取消`
  return h('div', { className: 'pc-decision', 'data-outcome': content.outcome, 'data-seq': seq },
    h(QuestionIcon), h('span', null, content.outcome === 'answered' ? `${answeredFrom(content, '已回答')}：${text}` : text))
}

// A failed turn shows what happened and what to do; the provider's raw text is only copied on request.
// `face` is who a project task was handed to.
function HostNote({ item, partnerName, face, onFailureAction, onRetry, onCopy, onOpenChat }) {
  const { content } = item.message
  if (item.kind === 'error') {
    const classified = content.kind === 'turn-failed' ? turnFailure(content, item.message.engine) : null
    if (classified) {
      return h('div', { className: 'pc-error pc-error-guided', role: 'note', 'data-seq': item.message.seq, 'data-kind': classified.kind },
        h(AlertIcon),
        h('div', { className: 'pc-error-body' },
          h('div', { className: 'pc-error-title' }, classified.title),
          classified.hint ? h('div', { className: 'pc-error-hint' }, classified.hint) : null),
        content.message && onCopy ? h(IconButton, { label: '复制错误信息', onClick: () => onCopy(content.message) }, h(CopyIcon)) : null,
        onRetry ? h(Button, { className: 'pc-error-action', onClick: onRetry }, '重试') : null,
        onFailureAction ? h(Button, { className: 'pc-error-action', onClick: () => onFailureAction(classified.action.id) }, classified.action.label) : null)
    }
    if (content.kind === 'turn-failed') {
      return h('div', { className: 'pc-error', role: 'note', 'data-seq': item.message.seq }, h(AlertIcon), h('span', null, '这一轮没有完成'),
        content.message && onCopy ? h(IconButton, { label: '复制错误信息', onClick: () => onCopy(content.message) }, h(CopyIcon)) : null,
        onRetry ? h(Button, { className: 'pc-error-action', onClick: onRetry }, '重试') : null)
    }
    const text = content.kind === 'send-failed' ? `消息未能发出：${content.message}`
      : content.kind === 'switch-failed' ? `没能换到 ${engineName(content.engine)}，消息还在排队：${content.message}`
        : `出错了：${content.message || content.code || '未知错误'}`
    return h('div', { className: 'pc-error', role: 'note', 'data-seq': item.message.seq }, h(AlertIcon), h('span', null, text))
  }
  if (item.kind === 'switch') return h(SwitchDivider, { item, face, onOpenChat })
  if (content.kind === 'continued-in') {
    return h('div', { className: 'pc-divider', role: 'separator', 'data-seq': item.message.seq, 'aria-label': `已在新对话中继续：${content.title}` },
      h('span', null, '已在新对话中继续：', h(ChatLink, { ...content, onOpenChat })))
  }
  if (content.kind === 'voice-call') return h(VoiceCallNote, { item, partnerName })
  // A plugin's note (a call transcript line) shows the plugin's own one-line summary when it gave one.
  const text = content.kind === 'interrupted' ? '已停止这一轮'
    : content.kind === 'quick-unavailable' ? '快速模型暂不可用，之后由工作模型回答'
    : content.kind === 'compacted' ? '已压缩上下文，较早的对话由摘要代替'
    : content.kind === 'model-change' ? `之后由 ${content.modelName} 回答${content.effortName ? `（思考强度 ${content.effortName}）` : ''}`
    : content.kind === 'permission-change' ? `审批方式改为「${content.permissionName}」${content.nextTurn ? '，下一轮生效' : ''}`
      : content.summary || content.text || '提示'
  return h('div', { className: 'pc-divider', role: 'separator', 'data-seq': item.message.seq, 'aria-label': text },
    h('span', null, text))
}

// A stretch of a voice call: what Vora said and heard there, folded under one line.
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
// row, U-035), any other rebuild says why. A project task that changed hands
// names who does it now, and why when the user did not choose.
const CREW_CHANGES = {
  chosen: ({ to }) => to ? `已关联 ${to.name}` : '已取消关联伙伴',
  unlinked: ({ from }) => `${from.name} 已离开项目，对话不再关联伙伴`,
  deleted: ({ from }) => `${from.name} 已删除，对话不再关联伙伴`,
}
// A line that names another conversation, which opens from there.
function ChatLink({ chatId, title, onOpenChat }) {
  return h('button', { type: 'button', className: 'pc-link pc-chat-link', onClick: () => onOpenChat?.(chatId) }, title || '未命名对话')
}

function SwitchDivider({ item, face, onOpenChat }) {
  const [open, setOpen] = useState(false)
  const { content } = item.message
  const bodyId = `pc-handoff-${item.message.id}`
  const from = content.reason === 'continued' ? content.from : null
  const label = from ? `接续自：${from.title || '未命名对话'}` : content.reason === 'partner-change' ? CREW_CHANGES[content.cause](content) : content.reason !== 'engine-switch' ? `已重建上下文：${REBUILD_REASONS[content.reason] ?? content.reason}`
    : `已从 ${engineName(content.fromEngine)} 换到 ${engineName(content.route?.engine)}${content.modelName ? `，之后由 ${content.modelName} 回答` : ''}`
  return h('div', { className: 'pc-switch', 'data-seq': item.message.seq },
    h('div', { className: 'pc-divider', role: 'separator', 'aria-label': label },
      from ? h('span', null, '接续自：', h(ChatLink, { ...from, onOpenChat })) : h('span', null, face ?? h(RebuiltIcon), label),
      content.handoff ? h('button', { type: 'button', className: 'pc-link', 'aria-expanded': open, 'aria-controls': bodyId, onClick: () => setOpen(!open) }, open ? '收起交接' : '查看交接') : null),
    open ? h('pre', { id: bodyId, className: 'pc-code pc-handoff' }, content.handoff) : null)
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
// While the agent works, the user may send an input to it at once, ahead of the others; from then on it shows in the timeline. In a
// partner's own chat every message waits its turn (2026-12-29).
// `onContinue` goes on in a new conversation while another program holds this one's engine session; absent where there is
// no other conversation to go on in (a partner's own chat).
// `wordsOf` takes off a message what was added to it on the way out.
function QueuePanel({ chat, store, chatId, edit, live, onContinue, wordsOf = text => text }) {
  const [moving, setMoving] = useState(false)
  const { paused, steerable } = chat.queue
  // Those on their way show in the timeline.
  const inputs = chat.queue.inputs.filter(input => !input.steering && !input.departing)
  if (inputs.length === 0) return null
  const held = paused && chat.queue.reason === 'thread-in-use'
  const move = async () => {
    setMoving(true)
    try { await onContinue() } finally { setMoving(false) }
  }
  const editingId = edit && ['holding', 'editing', 'saving'].includes(edit.phase) ? edit.inputId : null
  return h('section', { className: 'pc-queue', 'aria-label': '等待发送' },
    h('div', { className: 'pc-queue-head', 'data-held': held ? 'true' : undefined },
      h('span', { className: 'pc-queue-title' }, held ? `正在 ChatGPT 或 Codex 中使用，${inputs.length} 条等待发送` : paused ? `已暂停，${inputs.length} 条等待发送` : `${inputs.length} 条等待发送`),
      paused ? h(Button, { variant: 'quiet', 'aria-disabled': moving ? 'true' : undefined, onClick: () => store.resumeQueue(chatId) }, held ? '重试' : '继续发送') : null,
      held && onContinue ? h(Button, { variant: 'primary', busy: moving, 'aria-disabled': edit ? 'true' : undefined, onClick: move }, '新开对话继续') : null),
    held ? h('p', { className: 'pc-queue-hint' }, onContinue ? '完全退出 ChatGPT 后可重试；新对话会带上摘要和原记录，原对话保留' : '完全退出 ChatGPT 后可重试') : null,
    h('ol', { className: 'pc-queue-list' }, inputs.map(input => {
      const locked = edit !== null
      const fixed = input.id === editingId && edit.phase !== 'editing'
      return h('li', { key: input.id, className: 'pc-queue-item', 'data-editing': input.id === editingId ? 'true' : undefined },
        h(Images, { store, chatId, images: input.content.images }),
        h('span', { className: 'pc-queue-text' }, wordsOf(input.content.text) || [input.content.images?.length ? `${input.content.images.length} 张图片` : '', input.content.files?.length ? `${input.content.files.length} 个文件` : ''].filter(Boolean).join('，')),
        !chat.partner && live && steerable && !paused && !input.content.voice && input.id !== editingId
          ? h(IconButton, { label: '立即发送', onClick: () => store.steerQueued(chatId, input.id) }, h(SteerIcon)) : null,
        input.content.approved ? null : h(IconButton, { label: '编辑这条消息', 'aria-disabled': locked ? 'true' : undefined, onClick: () => { if (!locked) store.startEdit(chatId, input) } }, h(EditIcon)),
        h(IconButton, { label: '删除这条消息', 'aria-disabled': fixed ? 'true' : undefined, onClick: () => { if (!fixed) store.removeQueued(chatId, input.id) } }, h(DeleteIcon)))
    })))
}
function DiffHunks({ diff, label }) {
  const nodes = []
  for (let i = 0; i < diff.hunks.length; i++) {
    const hunk = diff.hunks[i]
    nodes.push(h('span', { key: `h-${i}`, className: 'pc-meta' }, `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@\n`))
    for (let j = 0; j < hunk.lines.length; j++) {
      const line = hunk.lines[j]
      const className = line.startsWith('+') ? 'general-after' : line.startsWith('-') ? 'general-before' : undefined
      nodes.push(h('span', { key: `l-${i}-${j}`, className }, `${line}\n`))
    }
  }
  return h('pre', { className: 'pc-code', 'aria-label': label }, nodes)
}

function WorkspaceChangedFileRow({ file, index, seq, chatId, lang, loadDiff }) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState({ status: 'idle', diff: null })
  const requestId = useRef(0)
  const en = lang === 'en'
  const detailId = `pc-change-${seq}-${index}`
  const badge = file.binary ? (en ? 'binary' : '二进制')
    : file.oversized ? (en ? 'too large' : '文件过大')
      : `+${file.added} -${file.deleted}`

  useEffect(() => () => { requestId.current++ }, [])

  function toggle() {
    const next = !open
    setOpen(next)
    if (!next || state.status === 'loading' || state.status === 'loaded') return
    const current = ++requestId.current
    setState({ status: 'loading', diff: null })
    const loader = loadDiff ?? ((s, i) => window.vora.request('workspace/changes/diff', { chatId, seq: s, index: i }))
    Promise.resolve(loader(seq, index)).then(
      diff => { if (requestId.current === current) setState({ status: 'loaded', diff }) },
      () => { if (requestId.current === current) setState({ status: 'error', diff: null }) },
    )
  }

  let detail = null
  if (open) {
    if (state.status === 'loading') {
      detail = h('div', { className: 'pc-meta' }, en ? 'Loading diff…' : '正在加载差异…')
    } else if (state.status === 'error' || !state.diff) {
      detail = h('div', { className: 'pc-code', 'data-error': 'true' }, en ? 'Diff unavailable' : '差异暂不可用')
    } else if (state.diff.kind === 'binary') {
      detail = h('div', { className: 'pc-meta' }, en ? 'Binary file; text diff unavailable' : '二进制文件，无法显示文本差异')
    } else if (state.diff.kind === 'oversized') {
      detail = h('div', { className: 'pc-meta' }, en ? 'File exceeds size limit; diff unavailable' : '文件超过大小限制，无法显示差异')
    } else {
      const notes = [
        !state.diff.before && state.diff.after ? (en ? 'Added' : '新增文件') : null,
        state.diff.before && !state.diff.after ? (en ? 'Deleted' : '已删除') : null,
        state.diff.coarse ? (en ? 'Coarse diff' : '粗略对比') : null,
        state.diff.truncated ? (en ? 'Truncated' : '内容已截断') : null,
      ].filter(Boolean)
      detail = h(React.Fragment, null,
        notes.length ? h('div', { className: 'pc-meta' }, notes.join(' · ')) : null,
        state.diff.hunks?.length
          ? h(DiffHunks, { diff: state.diff, label: file.display })
          : h('div', { className: 'pc-meta' }, en ? 'No text changes' : '无文本变化'))
    }
  }

  return h('li', { className: 'pc-step', 'data-kind': 'workspace-file', 'data-file-index': index },
    h(DisclosureHead, { className: 'pc-step-head', open, controls: detailId, onToggle: toggle },
      h(ClippedText, { className: 'pc-doing', text: file.display }),
      h('span', { className: 'pc-step-state' }, badge)),
    open ? h('div', { id: detailId, className: 'pc-step-detail' }, detail) : null)
}

function WorkspaceChangesCard({ summary, chatId, lang = 'zh', defaultOpen = false, loadDiff = null }) {
  const [open, setOpen] = useState(defaultOpen)
  if (!summary?.files?.length) return null
  const en = lang === 'en'
  const bodyId = `pc-changes-${summary.seq}`
  const label = en
    ? `Workspace changes · ${summary.total} ${summary.total === 1 ? 'file' : 'files'} (+${summary.added} / -${summary.deleted})`
    : `工作区变更 · ${summary.total} 个文件 (+${summary.added} / -${summary.deleted})`
  return h('div', { className: 'pc-work', 'data-kind': 'workspace-changes', 'data-turn': summary.turn, 'data-seq': summary.seq },
    h(DisclosureHead, { className: 'pc-work-head', open, controls: bodyId, onToggle: () => setOpen(!open) },
      h(Doing, { verb: label })),
    open ? h('ol', { id: bodyId, className: 'pc-work-body' },
      summary.total > summary.files.length
        ? h('li', { className: 'pc-meta' }, en
          ? `Showing ${summary.files.length} of ${summary.total} changed files`
          : `仅显示前 ${summary.files.length} / ${summary.total} 个变更文件`)
        : null,
      summary.files.map((file, index) => h(WorkspaceChangedFileRow, {
        key: `${summary.seq}:${index}:${file.path}`,
        file, index, seq: summary.seq, chatId, lang, loadDiff,
      }))) : null)
}

export { DecisionLine, DisclosureHead, Elapsed, ExploreStep, ThoughtStep, ToolStep, Doing, Files, HostNote, Images, MessageActions, PartnerSide, QuestionCard, QueuePanel, QuoteBlock, StoredImage, WorkItem, WorkspaceChangesCard }
