/** Vora conversation cards extracted from chat.js without its upstream Markdown and navigation imports. */
import * as React from 'react'
import { changedText } from '../general/preferences.mjs'
import { Button, IconButton } from '../../../packages/partners/ui/controls.js'
import { engineName } from '../../../packages/partners/ui/composer-tools.js'
import { turnFailure } from './turn-failure.mjs'
import { AlertIcon, ApprovedIcon, ChevronIcon, CloseIcon, CopyIcon, DeleteIcon, EditIcon, FileIcon, QuestionIcon, QuoteIcon,
  RebuiltIcon, RejectedIcon, ThinkingIcon, ToolIcon, VoiceCallIcon } from '../../../packages/partners/ui/icons.js'
import { plainText, toolName, toolState, workSummary } from '../../../packages/partners/ui/timeline.js'

const h = React.createElement
const { useEffect, useRef, useState } = React

const DETAIL_MAX_LENGTH = 4000
const REBUILD_REASONS = {
  restart: '重启伙伴', compact: '上下文压缩', 'preset-change': '更换工作方式', 'project-folders': '项目文件夹已更改', 'context-overflow': '上下文已满', 'compaction-failed': '压缩失败',
  migration: '迁入伙伴系统', 'native-session-recovery': '原会话已丢失',
}
const APPROVAL_OUTCOMES = { allowed: '已批准', rejected: '已拒绝', cancelled: '审批已取消' }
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

function StoredImage({ store, chatId, image }) {
  const [url, setUrl] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    store.image(chatId, image).then(value => { if (live) setUrl(value) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [chatId, image.id])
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

function MessageActions({ onQuote, onCopy }) {
  return h('div', { className: 'pc-message-actions' },
    onCopy ? h(IconButton, { label: '复制', onClick: onCopy }, h(CopyIcon)) : null,
    h(IconButton, { label: '引用回复', onClick: onQuote }, h(QuoteIcon)))
}

// The replying side of the timeline, in Cindy's shape for a partner chat:
// its face beside what it says, and its work, decisions and cards in the same
// column without the face again. `avatar` is given where it speaks.
function PartnerSide({ avatar = null, className = '', children, ...row }) {
  return h('div', { ...row, className: `pc-side ${className}`.trim() },
    avatar ?? h('span', { className: 'pc-side-gap', 'aria-hidden': true }),
    h('div', { className: 'pc-side-body' }, children))
}

function ToolStep({ step, live, transcript, codeView }) {
  const [open, setOpen] = useState(transcript === 'verbose')
  const change = codeView && changedText(step)
  const state = toolState(step)
  const stateText = state === 'failed' ? '失败' : state === 'done' ? '完成' : live ? '进行中' : '未完成'
  const records = [step.use, step.result].filter(Boolean)
  const first = records[0]
  const detailId = `pc-tool-${step.key}`
  return h('li', { className: 'pc-step', 'data-kind': 'tool', 'data-state': state === 'running' && !live ? 'unfinished' : state },
    h('button', { type: 'button', className: 'pc-step-head', 'aria-expanded': open, 'aria-controls': detailId, onClick: () => setOpen(!open) },
      h(ToolIcon), h('span', { className: 'pc-step-name' }, toolName(step)), h('span', { className: 'pc-step-state' }, stateText), h(ChevronIcon, { className: 'pc-chevron' })),
    open ? h('div', { id: detailId, className: 'pc-step-detail' },
      codeView && h('div', { className: 'pc-meta' }, [first.engine, records.map(row => '#' + row.seq).join(' → '),
        first.createdAt && new Date(first.createdAt).toLocaleString()].filter(Boolean).join(' · ')),
      change && h('details', { className: 'general-edit' }, h('summary', null, change.path),
        h('pre', { className: 'pc-code general-before' }, clip(change.old)),
        h('pre', { className: 'pc-code general-after' }, clip(change.next))),
      step.use ? h('pre', { className: 'pc-code', 'aria-label': '调用参数' }, clip(prettyArguments(step.use.content.arguments))) : null,
      step.result ? h('pre', { className: 'pc-code', 'data-error': step.result.content.isError ? 'true' : undefined, 'aria-label': '返回结果' }, clip(step.result.content.text || '（无输出）')) : null) : null)
}

// What the work produced (a generated image) stays in sight while its steps are folded.
function WorkItem({ item, live, streamingReasoning, partnerName, store, chatId,
  expanded, onExpanded, transcript = 'detailed', codeView = true }) {
  const [local, setLocal] = useState(false)
  const open = expanded ?? local
  const setOpen = onExpanded ?? setLocal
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
        ? h(ToolStep, { key: step.key + ':' + transcript, step, live, transcript, codeView: codeView && !['standard', 'compact'].includes(transcript) })
        : h('li', { key: step.key, className: 'pc-step', 'data-kind': step.kind },
          h('div', { className: 'pc-step-head', 'data-static': 'true' }, h(ThinkingIcon), h('span', { className: 'pc-step-name' }, step.kind === 'plan' ? '计划' : '思考')),
          step.kind === 'plan' ? h('p', { className: 'pc-thought' }, step.message.content.text ?? '') : null)),
      streamingReasoning ? h('li', { className: 'pc-step', 'data-kind': 'thinking' }, '正在思考') : null) : null,
    h(Images, { store, chatId, images: item.steps.flatMap(step => step.result?.content.images ?? []), produced: true }),
    item.decisions.map(decision => h(DecisionLine, { key: decision.key, item: decision, partnerName, nested: true })))
}

// Inside a work item the work item lists this row's seq.
function DecisionLine({ item, partnerName, nested = false }) {
  const { content } = item.message
  const seq = nested ? undefined : item.message.seq
  if (item.kind === 'approval') {
    const outcome = APPROVAL_OUTCOMES[content.outcome] ?? content.outcome
    return h('div', { className: 'pc-decision', 'data-kind': 'approval', 'data-outcome': content.outcome, 'data-seq': seq },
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

// A failed turn shows what happened and what to do; the provider's raw text is only copied on request.
function HostNote({ item, partnerName, onFailureAction, onRetry, onCopy }) {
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
  if (item.kind === 'switch') return h(SwitchDivider, { item })
  if (content.kind === 'voice-call') return h(VoiceCallNote, { item, partnerName })
  // A plugin's note (a call transcript line) shows the plugin's own one-line summary when it gave one.
  const text = content.kind === 'interrupted' ? '已停止这一轮'
    : content.kind === 'compacted' ? '已压缩上下文，较早的对话由摘要代替'
    : content.kind === 'model-change' ? `之后由 ${content.modelName} 回答${content.effortName ? `（思考档位 ${content.effortName}）` : ''}`
    : content.kind === 'permission-change' ? `审批方式改为「${content.permissionName}」`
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
function QueuePanel({ chat, store, chatId, edit }) {
  const { inputs, paused } = chat.queue
  if (inputs.length === 0) return null
  const editingId = edit && ['holding', 'editing', 'saving'].includes(edit.phase) ? edit.inputId : null
  return h('section', { className: 'pc-queue', 'aria-label': '等待发送' },
    h('div', { className: 'pc-queue-head' },
      h('span', { className: 'pc-queue-title' }, paused ? `已暂停，${inputs.length} 条等待发送` : `${inputs.length} 条等待发送`),
      paused ? h(Button, { variant: 'quiet', onClick: () => store.resumeQueue(chatId) }, '继续发送') : null),
    h('ol', { className: 'pc-queue-list' }, inputs.map(input => {
      const locked = edit !== null
      const fixed = input.id === editingId && edit.phase !== 'editing'
      return h('li', { key: input.id, className: 'pc-queue-item', 'data-editing': input.id === editingId ? 'true' : undefined },
        h(Images, { store, chatId, images: input.content.images }),
        h('span', { className: 'pc-queue-text' }, input.content.text || [input.content.images?.length ? `${input.content.images.length} 张图片` : '', input.content.files?.length ? `${input.content.files.length} 个文件` : ''].filter(Boolean).join('，')),
        h(IconButton, { label: '编辑这条消息', 'aria-disabled': locked ? 'true' : undefined, onClick: () => { if (!locked) store.startEdit(chatId, input) } }, h(EditIcon)),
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
    h('button', { type: 'button', className: 'pc-step-head', 'aria-expanded': open, 'aria-controls': detailId, onClick: toggle },
      h(FileIcon),
      h('span', { className: 'pc-step-name', title: file.path }, file.display),
      h('span', { className: 'pc-step-state' }, badge),
      h(ChevronIcon, { className: 'pc-chevron' })),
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
    h('button', { type: 'button', className: 'pc-work-head', 'aria-expanded': open, 'aria-controls': bodyId, onClick: () => setOpen(!open) },
      h(FileIcon),
      h('span', { className: 'pc-work-label' }, label),
      h(ChevronIcon, { className: 'pc-chevron' })),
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

export { DecisionLine, Files, HostNote, Images, MessageActions, PartnerSide, QuestionCard, QueuePanel, QuoteBlock, StoredImage, WorkingLamp, WorkItem, WorkspaceChangesCard }
