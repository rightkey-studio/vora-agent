import { useGeneral } from './general/index.jsx'
import { ContextRing } from './context/Ring.jsx'
import { useGateClear } from './gate.mjs'
import { nativeMenuShortcut, shortcutLabel } from './general/preferences.mjs'
import { Examples, modelSession } from './account/index.jsx'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Button, ClippedText, Composer, Menu, ScrollArea, Tooltip, WorkingLamp } from '../../packages/ui/index.jsx'
import { Icon } from '../../packages/icons/index.jsx'
import { AddPicker, ModelControls, SuggestingInput, TALK_COMMANDS, commandOf, engineName, planRequest } from '../../packages/partners/ui/composer-tools.js'
import { AvatarCache, PartnerAvatar, createAvatarCache } from '../../packages/partners/ui/avatars.js'
import { PortalContainer, TooltipProvider } from '../../packages/partners/ui/controls.js'
import { strings } from './locale.mjs'
import { CrewProvider } from './groups/parts.jsx'
import { ErrandsButton, Whose } from './groups/Errands.jsx'
import { requestsOf } from './groups/state.mjs'
import { Waiting } from './groups/Waiting.jsx'
import { taskSession, initial } from './conversation/session.mjs'
import { useAbout } from './canvas/about.mjs'
import { readCanvas, withCanvas } from './canvas/handover.mjs'
import { Attachments } from './conversation/Attachments.jsx'
import { Approval } from './conversation/Approval.jsx'
import { PartnerSide, QueuePanel, StoredImage } from './conversation/Cards.mjs'
import { AskQuestion, Asks } from './conversation/Ask.jsx'
import { useAsks } from './conversation/asks.mjs'
import { Branch } from './conversation/Branch.jsx'
import { Actions } from './conversation/Actions.jsx'
import { CallButton } from './call/CallButton.jsx'
import { VoiceButton } from './conversation/VoiceButton.jsx'
import { copyMenu, pasteReference } from './conversation/references.jsx'
import { Timeline } from './conversation/Timeline.jsx'
import { PlanToken } from './conversation/Plan.jsx'
import { openPlan, planPage } from './conversation/plan-state.mjs'
import { reveal } from './workspace/labels.mjs'
import './conversation/conversation.css'
import avatar from '../../packages/theme/assets/brand/vora-agent-avatar.webp'
import desk from '../../packages/theme/live2d/desk.webp'
import deskChristmas from '../../packages/theme/live2d/desk-christmas.webp'
import deskChristmasDay from '../../packages/theme/live2d/desk-christmas-day.webp'
import portrait from '../../packages/theme/assets/brand/vora-agent-portrait.webp'
import { mountDesk } from '../../packages/theme/live2d/figure.js'
import { mountSeason } from '../../packages/theme/season/scene.js'
import { WORDMARK } from '../../packages/theme/wordmark.js'
import { CrewBadge, CrewHero, CrewPicker, crewMenu } from './partners/crew.jsx'
import { EngineMark } from './partners/ModelLine.jsx'
import { WORDS as partnerWords } from './partners/words.mjs'
import { useOutfit } from './appearance/index.jsx'
import { useSight } from './companion/sight.mjs'
import { Greeting } from './greeting.mjs'
import { TasksButton } from './schedules/Told.jsx'
import { Quoted } from './talk/Quoted.jsx'
import { Talk } from './talk/Talk.jsx'
import { SetupNotice } from './setup/Notice.jsx'
import { waitingLine } from './setup/engines.mjs'
import { engineSetup } from './setup/session.mjs'
import { useFirstTalk } from './talk/first.jsx'
import { useGreeting } from './talk/greet.mjs'
import { onScreen, useScreenStart } from './talk/screen.mjs'
import { tour } from './tour/state.mjs'
import './task.css'
import './talk/talk.css'

const NOTHING = []

const labels = {
  zh: {
    workspace: '打开工作区', finishDraft: '请先处理当前草稿', manage: '伙伴设置',
    renameUnavailable: '请先打开已有的对话。', rename: '重命名', archive: '归档', delete: '删除对话', deleteWarning: '这项操作将永久删除对话记录。', more: '更多操作',
    configure: '设置模型', reload: '重新读取模型', noModel: { error: '没有读到模型', choose: '这位伙伴还没有选模型' },
    copied: '已复制', preview: '预览', close: '关闭', previous: '上一个', next: '下一个', play: '播放', pause: '暂停', seek: '播放进度', turnFailed: '这一轮没有完成', missing: '找不到文件或消息，请检查项目和访问权限', unavailable: '暂时无法连接',
    clearChat: '清空聊天记录', clear: '清空', clearWarning: name => `聊天记录和上下文会删除，${name} 记住的事会保留。`,
    compacting: '正在压缩上下文', unchanged: '当前上下文无需压缩', paused: '伙伴已暂停', resume: '恢复',
    older: '更早的消息', unread: '等待读取', opening: '正在打开会话', sending: '正在发送', queue: '排队发送', edit: '正在编辑队列中的消息', detached: '原消息已离开队列，可作为新消息发送',
    save: '保存更改', retry: '重新发送', replying: '正在回复', reveal: reveal.zh, download: '另存为…', openWith: '用默认应用打开',
    openOutside: '在默认浏览器打开', copyLink: '复制链接', fileGone: '文件已不存在', fileBlocked: '此文件受保护，不能在这里打开', fileFailed: '文件没有打开，请重试',
    image: '图片', binary: '此文件不支持文字预览。', registered: '下一条消息将使用',
    confirmChange: '确认更改', cancel: '取消', expand: '放大输入框', shrink: '缩小输入框',
    fullWarning: '完全访问可修改任意文件并联网执行命令，后续操作将无需审批。', switchEngine: '切换引擎会新开一段底层会话，仅带入最近的对话及摘要。',
    connecting: '正在连接', ready: '已连接', offline: '连接中断，正在恢复', untitled: '新对话', create: '新建对话',
    placeholder: name => !name ? '发消息' : /^[\x21-\x7e]/u.test(name) ? '给 ' + name + ' 发消息' : '给' + name + '发消息', toPlan: '说说要做什么，先出计划', toRevise: '说说计划哪里要改', noPlan: name => name + ' 没有计划模式', planGone: name => name + ' 没有计划模式，已关闭', empty: name => '和 ' + name + ' 说点什么吧',
    send: '发送', stop: '停止',
    messages: '对话消息',
    unknown: '正在确认消息是否送达', undelivered: '消息未送达，请重新发送', queued: '消息已排队',
    failed: '操作未完成，请检查连接后重试', conflict: '草稿已更改，请核对后重试',
    noProject: '不在项目中', newProject: '新建项目…', attach: '添加附件', remove: '移除', model: '选择模型', effort: '思考档位',
    ask: '请求批准', auto: '帮我批准', full: '完全访问', work: '工作过程', interrupted: '已停止',
    tool: '工具', notice: '任务状态已更新', tooLarge: '附件过大，请选择较小的文件',
  },
  en: {
    workspace: 'Open workspace', finishDraft: 'Finish your current draft first', manage: 'Partner settings',
    renameUnavailable: 'Open an existing chat first.', rename: 'Rename', archive: 'Archive', delete: 'Delete chat', deleteWarning: 'This permanently deletes chat history.', more: 'More actions',
    copied: 'Copied', preview: 'Preview', close: 'Close', previous: 'Previous', next: 'Next', play: 'Play', pause: 'Pause', seek: 'Playback position', turnFailed: 'This turn did not finish', missing: 'File or message unavailable. Check project access.', unavailable: 'Unavailable',
    clearChat: 'Clear chat history', clear: 'Clear', clearWarning: name => `This deletes the chat history and its context. ${name} keeps what is in memory.`,
    compacting: 'Compacting context', unchanged: 'No compaction needed', paused: 'Partner paused', resume: 'Resume',
    older: 'Earlier messages', unread: 'Waiting to be read', opening: 'Opening the session', sending: 'Sending', queue: 'Queue message', edit: 'Editing a queued message', detached: 'No longer queued. Send as a new message.',
    configure: 'Set up model', reload: 'Retry models', noModel: { error: 'Could not read the models', choose: 'This partner has no model yet' }, save: 'Save changes', retry: 'Retry', replying: 'Replying', reveal: reveal.en, download: 'Save as…', openWith: 'Open in default app',
    openOutside: 'Open in default browser', copyLink: 'Copy link', fileGone: 'File no longer exists', fileBlocked: 'This file is protected and cannot be opened here', fileFailed: 'Could not open the file. Try again.',
    image: 'Image', binary: 'Text preview unavailable.', registered: 'The next message will use',
    confirmChange: 'Confirm change', cancel: 'Cancel', expand: 'Expand input', shrink: 'Collapse input',
    fullWarning: 'Full access allows file changes and network commands without approval.', switchEngine: 'Switching engines creates a new session with recent messages and a summary.',
    connecting: 'Connecting', ready: 'Connected', offline: 'Reconnecting', untitled: 'New chat', create: 'New chat',
    placeholder: name => name ? 'Message ' + name : 'Message', toPlan: 'Describe the task to plan it first', toRevise: 'Say what to change in the plan', noPlan: name => name + ' has no plan mode', planGone: name => name + ' has no plan mode, so it is off', empty: name => 'Say something to ' + name,
    send: 'Send', stop: 'Stop',
    messages: 'Task messages',
    unknown: 'Checking whether the message arrived', undelivered: 'Message not delivered. Send it again.', queued: 'Message queued',
    failed: 'Check the connection and try again.', conflict: 'Draft changed. Review and try again.',
    noProject: 'No project', newProject: 'New project…', attach: 'Add attachment', remove: 'Remove', model: 'Select model', effort: 'Reasoning effort',
    ask: 'Ask first', auto: 'Auto review', full: 'Full access', work: 'Work details', interrupted: 'Stopped',
    tool: 'Tool', notice: 'Task updated', tooLarge: 'Choose a smaller file.',
  },
}

/** Vora at her desk over the wordmark; a low window shows the small portrait instead (task.css). `typed` changing wakes her. */
// The first frame of each outfit, with the room run out to both sides.
const OUTFITS = { christmas: deskChristmas, 'christmas-day': deskChristmasDay }

function Brand({ live, typed, outfit }) {
  const box = useRef(null), figure = useRef(null)
  useEffect(() => {
    if (!live) return
    figure.current = mountDesk(box.current, outfit)
    return () => { figure.current.stop(); figure.current = null }
  }, [live, outfit])
  useEffect(() => { figure.current?.wake() }, [typed])
  return <div className="task-brand" role="img" aria-label="Vora Agent">
    <div ref={box} className="task-desk" data-outfit={outfit} aria-hidden="true"><img src={OUTFITS[outfit] ?? desk} alt="" draggable={false} /></div>
    <div className="task-lockup"><img className="task-portrait" src={portrait} alt="" draggable={false} />
      <span className="task-wordmark" dangerouslySetInnerHTML={{ __html: WORDMARK }} /></div>
  </div>
}

function TaskMenu({ label, items, icon, disabled }) {
  return <Menu items={items} side="top" trigger={
    <Button size="sm" className="task-choice" variant="ghost" disabled={disabled || !items.length}>
      {icon && <Icon name={icon} size={16} absoluteStrokeWidth={false} />}<span>{label}</span><Icon name="chevronDown" size={12} absoluteStrokeWidth={false} />
    </Button>
  } />
}

/** A message without what names the canvas it is about. */
const wordsOf = text => readCanvas(text ?? '')?.text ?? text

/** Whose conversation it is and how it stands, then what can be done with the view. */
function PreviewHeading({ preview, partner, title, name, errand, waits, live, lang, children }) {
  const t = strings[lang]
  const state = [name, waits ? t.wantsYou : live ? t.group.work.running : ''].filter(Boolean).join(lang === 'en' ? ', ' : '，')
  const act = (icon, label, onClick) => <Tooltip label={label} side="bottom"><Button size="icon" variant="ghost" aria-label={label} onClick={onClick}><Icon name={icon} size={14} absoluteStrokeWidth={false} /></Button></Tooltip>
  return <header className="task-heading preview-heading" data-errand={errand || undefined}>
    {/* A tab already wears the face and the title. What is done for a group says whose it is wherever it stands. */}
    {(errand || preview.place === 'window') && partner && <PartnerAvatar partner={partner} />}
    {errand ? <span className="preview-title"><b><Whose name={name} t={t.group} /></b><ClippedText text={title} as="small" /></span>
      : <><span className="preview-title">{preview.place === 'window' && <ClippedText text={title} as="b" />}{state && <small>{state}</small>}</span>{live && !waits && <WorkingLamp label={t.working} />}</>}
    <span className="preview-acts">
      {children}
      {preview.place === 'window' && preview.dock && act('panelRight', t.group.openBeside, () => preview.dock({ name: title, partner }))}
      {act('expand', t.group.enterChat, () => preview.enter(preview.chatId))}
      {preview.place === 'tab' && act('pip', t.group.openWindow, preview.float)}
      {preview.place === 'window' && act('close', t.group.closeWindow, preview.close)}
    </span>
  </header>
}

/**
 * Keep one editor and one Host subscription while the shell changes its placement.
 * @param {object} props `preview` shows one conversation beside or over the page, with that place's own heading:
 *   `{ chatId, place, enter, dock, float, close }`, where `dock` is missing without room for it. The page itself has none.
 *   `onWatch` shows what a partner does for a group, beside or over the page.
 *   `onCanvas` is the canvas it stands beside, `lead` what its heading starts with there, and `calm` leaves the focus where it is.
 */
export function Task({ preview, canvas, onCanvas = null, calm = false, lead, onContext, edits, lang, openProviders, settingsOpen, visible, compact, workspaceOpen, onOpen, onOpenGroup, group, target, notify, onVisit, onWatch, roomy }) {
  const t = labels[lang]
  const { preferences, openPage } = useGeneral()
  const [view, render] = useState(initial)
  const [modelsVersion, reloadModels] = React.useReducer(value => value + 1, 0)
  // The model of the partner as its settings may have changed it, and what it is called.
  const [partnerVersion, partnerChanged] = React.useReducer(value => value + 1, 0)
  const [modelName, setModelName] = useState(null)
  // null until the models were read.
  const [modelReady, setModelReady] = useState(null), modelMissing = modelReady === false
  const [pickRequest, requestModelPick] = React.useReducer(value => value + 1, 0)
  const refreshModels = useRef(() => {
    const session = commands.current
    void Promise.resolve(session?.followDefault()).catch(error => session.report(error)).then(reloadModels)
  }).current
  useEffect(() => modelSession.onAvailability(refreshModels), [])
  const wasOpen = useRef(false)
  useEffect(() => {
    if (wasOpen.current && !settingsOpen) refreshModels()
    wasOpen.current = settingsOpen
  }, [settingsOpen])
  const [container, setContainer] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [roster, setRoster] = useState({ partners: [], projects: [] })
  useEffect(() => {
    const refresh = () => Promise.all([window.vora.request('partners/list', {}), window.vora.request('projects/list', {})])
      .then(([{ partners }, { projects }]) => setRoster({ partners, projects }), () => { /* The sidebar reads the same lists and says so. */ })
    void refresh()
    window.addEventListener('vora:roster-change', refresh)
    // A partner may bring in another, whose face the request to open a group shows next.
    const unsubscribe = window.vora.subscribe(event => { if (event.type === 'partners.changed') void refresh() })
    return () => { window.removeEventListener('vora:roster-change', refresh); unsubscribe() }
  }, [])
  const [mention, setMention] = useState(null)
  const [avatars] = useState(() => createAvatarCache(partnerId => window.vora.request('partners/avatar', { partnerId })))
  const input = useRef(null)
  const wrote = useRef(false)
  const fileInput = useRef(null)
  const scroll = useRef(null)
  const pinned = useRef(true)
  const before = useRef(null)
  const commands = useRef(null)
  const open = useRef(onOpen)
  const active = useRef(visible)
  const aboutNow = useRef(null), langNow = useRef(lang)
  langNow.current = lang
  open.current = onOpen
  active.current = visible
  useEffect(() => {
    const session = taskSession(render, destination => open.current?.(destination), () => active.current, preview && { chatId: preview.chatId, root: () => stage.current },
      { put: text => aboutNow.current ? withCanvas(text, aboutNow.current, langNow.current) : text, take: wordsOf })
    commands.current = session
    const onReload = () => void session.reload().catch(session.report)
    window.addEventListener('vora:task-reload', onReload)
    return () => { window.removeEventListener('vora:task-reload', onReload); session.dispose() }
  }, [])
  useEffect(() => { if (visible) void commands.current.seen().catch(() => { /* Saving says so when the Host is away. */ }) }, [visible])
  const run = (name, ...args) => {
    const session = commands.current
    if (session) void session[name](...args).catch(session.report)
  }
  useEffect(() => {
    setDialog(null)
    if (target?.chatId) run('change', target.chatId, false, target.messageId)
    if (target?.renew) run('change', undefined, true)
    if (target?.rename) {
      if (chat?.task && (chat.messages.length || chat.task.project) && ready && !sending) setDialog({ action: 'rename' })
      else notify(t.renameUnavailable)
    }
    if (target?.createPartner) setDialog({ action: 'create', projectId: target.projectId })
    if (target?.managePartner) setDialog({ action: 'manage', partnerId: target.managePartner, page: target.page })
  }, [target])
  const { chat, ready, sending, unknown, store, id } = view
  useEffect(() => { setModelReady(null) }, [id])
  const { files = [], images = [], quote, edit } = view.draft ?? {}
  const text = edit ? view.draft.text : view.text
  const said = useMemo(() => [...(chat?.messages ?? []).filter(row => row.role === 'user').map(row => row.content), ...(chat?.queue.inputs ?? []).map(row => row.content ?? row), ...(view.outbox ?? []).map(row => row.content ?? row)], [chat?.messages, chat?.queue.inputs, view.outbox])
  const [about, forgoAbout] = useAbout(ready ? onCanvas : null, id, said)
  aboutNow.current = about
  const { asks: pending, settling, settle } = useAsks(chat?.interactions ?? NOTHING, id)
  // One approval at a time: the next one comes once the card before it is gone, so nobody presses what just took its place.
  const approval = pending.find(ask => ask.row.kind === 'approval'), questions = pending.filter(ask => ask.row.kind !== 'approval' && !ask.outcome)
  const subject = chat?.partner ?? chat?.task
  const asks = useMemo(() => requestsOf(chat?.requests), [chat?.requests])
  // A partner with quick replies answers while its tasks go on, so neither they nor what they ask hold up the composer.
  const quick = Boolean(chat?.quick)
  const tasks = chat?.work ?? []
  const live = Boolean((chat?.replying ?? subject?.running) || !tasks.length && chat?.interactions.length)
  const starting = !compact && !chat?.partner && !chat?.messages.length && !live
  const empty = !text.trim() && !files.length && !images.length
  // A partner's own chat is a talk (talk/Talk.jsx): what the user says shows at once, and stopping stands beside what is stopped.
  const talk = Boolean(chat?.partner)
  const commandList = talk ? TALK_COMMANDS : undefined
  const sent = useRef(null), dock = useRef(null)
  const stop = live && !talk && !quick && !edit && empty
  const act = (method, payload) => run('act', method, payload)
  const disabled = !ready || sending || ['holding', 'saving', 'sending'].includes(edit?.phase)
  const locked = disabled || unknown
  // The partner linked to a project task.
  const worker = chat?.task?.partner ?? null
  // What the partner does here a group gave it to do.
  const errand = Boolean(chat?.task?.errand && worker)
  const face = chat?.partner ?? worker
  const paused = (chat?.partner ?? worker)?.status === 'paused'
  const engineOff = subject?.engine?.available === false
  const name = chat?.partner?.name || worker?.name || (compact ? 'Vora' : '')
  const title = chat?.partner?.name || chat?.task?.title || (compact ? 'Vora' : t.untitled)
  const planning = Boolean(chat?.plan?.on)
  const plan = chat ? openPlan(chat.messages, chat.queue.starting?.planId) : null
  const uncovered = useGateClear()
  // The first tour goes to Vora's chat at once: what moves on this page would be set up only to be taken down.
  const touring = useSyncExternalStore(tour.subscribe, tour.isAhead), alive = uncovered && !touring
  useSight(id, visible && ready && uncovered && !settingsOpen)
  const waiting = useSyncExternalStore(engineSetup.subscribe, () => waitingLine(engineSetup.getSnapshot(), lang))
  const here = visible && uncovered && ready && !preview && !settingsOpen
  const greets = useGreeting({ chat, here, lang, report: error => commands.current.report(error) })
  const first = useFirstTalk({ chat, here, ready: modelReady, waiting, lang, report: error => commands.current.report(error) })
  const start = useScreenStart(id)
  const seenChat = useMemo(() => talk ? onScreen(first.chat, start) : first.chat, [talk, first.chat, start])
  // What the user may say next, once the last round is answered and nothing is in the composer.
  const answered = chat?.messages.at(-1)?.seq
  const suggestible = Boolean(preferences.suggestions && visible && answered && empty && !quote && !edit && !live && !tasks.length && !asks.length && !first.writing && !greets && !planning && !locked && !paused && !engineOff)
  const suggestion = suggestible && view.suggestion?.revision === answered ? view.suggestion.text : null
  useEffect(() => {
    if (suggestible) void commands.current.suggest().catch(() => { /* No suggestion then. */ })
  }, [suggestible, id, answered])
  // A plan just written opens beside the conversation when there is room; one that was there when the conversation opened does not.
  const seen = useRef({})
  useEffect(() => {
    if (!ready) return
    const known = seen.current
    seen.current = { opened: view.opened, plan: plan?.id, mode: chat.plan }
    if (known.opened !== view.opened) return
    if (plan?.content.path && plan.id !== known.plan && visible && roomy && !compact) openPage(planPage(id, plan))
    if (known.mode?.on && !chat.plan?.supported) notify(t.planGone(engineName(chat.plan.engine)))
  }, [ready, view.opened, plan?.id, planning, chat?.plan?.engine])
  // What a confirmation is for shows by itself, so its card has nothing left to say.
  const answer = (row, decision) => row.confirm ? run('respond', row, { decision })
    : void settle(row, decision === 'reject' ? 'rejected' : 'allowed', () => commands.current.respond(row, { decision })).catch(error => commands.current.report(error))
  const standing = useMemo(() => ({ allowed: chat?.allowed ?? NOTHING, forget: keys => run('act', 'partners/allowed/remove', { keys }), settling }), [chat?.allowed, settling])
  const reply = (row, answer) => commands.current.respond(row, answer).catch(error => { commands.current.report(error); throw error })
  const modify = patch => commands.current.modify(patch)
  const call = commands.current?.partnerRequest ?? window.vora.request
  const primaryFolder = chat?.task?.project?.folders?.[0]?.path
  const workspace = view.workspaces?.find(row => row.path === primaryFolder)
  useLayoutEffect(() => {
    if (ready) onContext?.({ chatId: id, project: workspace && { ...workspace, projectId: chat.task.project.id }, projectId: chat?.task?.project?.id, partner: Boolean(chat?.partner), errandOf: errand ? worker.id : null, title, face })
  }, [onContext, ready, id, workspace, chat?.task?.project?.id, Boolean(chat?.partner), errand && worker.id, title, face?.id, face?.avatar])
  const stage = useRef(null)
  const outfit = useOutfit(preferences)
  useEffect(() => starting && alive ? mountSeason(stage.current, '.task-entry, .task-desk[data-outfit]') : undefined, [starting, alive])
  useLayoutEffect(() => {
    if (ready && !preview) document.body.dataset.ready = 'yes'
    // Opened beside the page it leaves the focus where the user has it, until something is sent from here.
    if ((preview || calm) && !wrote.current && !edit) return
    if (visible && ready && uncovered && !sending && !document.querySelector('[role="dialog"]')) {
      input.current?.focus({ preventScroll: true })
      wrote.current = false
    }
  }, [visible, compact, ready, uncovered, sending, id, edit?.phase])
  useLayoutEffect(() => { pinned.current = true; before.current = null; setMention(null) }, [id])
  useLayoutEffect(() => {
    const node = scroll.current
    if (!visible || !node || talk) return
    if (before.current !== null && !view.loadingOlder) {
      node.scrollTop = node.scrollHeight - before.current
      before.current = null
    } else if (pinned.current) node.scrollTop = node.scrollHeight
  }, [chat, visible, compact, view.loadingOlder])
  // A picture that takes its place late does not push the newest words out of sight.
  const follow = useCallback(() => { if (pinned.current) scroll.current.scrollTop = scroll.current.scrollHeight }, [])
  // Nor does a smaller window, where the buttons of what waits would be out of sight.
  useEffect(() => {
    // A talk keeps its own newest words in sight (talk/motion.mjs).
    if (talk) return
    const watch = new ResizeObserver(follow)
    watch.observe(scroll.current)
    return () => watch.disconnect()
  }, [follow, talk])
  function insert(reference, target) {
    const at = target?.start ?? text.length
    const after = text.slice(target?.end ?? at)
    const prefix = text.slice(0, at)
    const separator = !target && prefix && !/\s$/.test(prefix) ? ' ' : ''
    const inserted = reference ? separator + reference + (after.startsWith(' ') ? '' : ' ') : ''
    run('save', prefix + inserted + after)
    requestAnimationFrame(() => {
      if (commands.current.chatId !== id) return
      input.current?.focus()
      input.current?.setSelectionRange(at + inserted.length, at + inserted.length)
    })
  }
  const draftProject = chat?.task?.project
  // A partner's models are its own, not this chat's: they are chosen in its settings.
  const choosePartnerModel = () => setDialog({ action: 'manage', partnerId: id, page: 'model' })
  const createProject = () => window.dispatchEvent(new Event('vora:create-project'))
  // What is typed so far, and plan mode, follow the choice of where to work; a change that does not happen puts them back.
  function startIn(destination) {
    const session = commands.current
    const typed = edit ? '' : text
    if (typed) session.save('')
    if (planning) void session.plan(false).catch(session.report)
    void session.change(destination).catch(session.report).then(() => {
      if (typed) session.save(typed)
      if (planning) return session.plan(true)
    }).catch(session.report)
  }
  function leavePlan() {
    run('plan', false)
    input.current?.focus()
  }
  /** A command of a partner's chat (TALK_COMMANDS). There is nothing to clear in an empty one. */
  function obey(command) {
    if (command === 'clear') run('wipe')
    else if (chat.messages.length || chat.queue.inputs.length) setDialog({ action: 'clear' })
    input.current?.focus()
  }
  function send() {
    if (stop) return act('partners/interrupt')
    wrote.current = true
    pinned.current = true
    const command = !edit && !files.length && !images.length && !quote && commandOf(text, commandList)?.name
    if (command === 'compact') return run('compact')
    if (command === 'clear' || command === 'reset') {
      run('save', '')
      return obey(command)
    }
    const toPlan = !edit && planRequest(text)
    if (chat.plan && (command === 'plan' || toPlan)) {
      if (!chat.plan.supported) return notify(t.noPlan(engineName(chat.plan.engine)))
      return toPlan ? run('planFor', toPlan) : run('plan', true, '')
    }
    if (talk && !edit) sent.current = commands.current.say()
    else run('send')
  }
  const crew = chat?.task?.project && !errand && { lang, partners: roster.partners, current: worker, onChoose: partnerId => run('assign', partnerId),
    linked: roster.projects.find(item => item.id === chat.task.project.id)?.partners ?? [],
    onCreate: () => setDialog({ action: 'create', projectId: chat.task.project.id }) }
  const newChat = <Button id="new" className="task-new" variant="ghost" aria-label={t.create} disabled={disabled} onClick={() => run('change')}>
    <Icon name="addCircle" size={16} absoluteStrokeWidth={false} /><span>{t.create}</span>
    <kbd aria-hidden="true">{shortcutLabel(preferences.shortcuts.newChat || (nativeMenuShortcut('KeyN') && 'KeyN'))}</kbd>
  </Button>
  const nav = preview ? null : document.getElementById('task-create')
  // The page's own controls are found by ID; a view beside it has none.
  const own = name => preview ? undefined : name
  function onQuote(message) {
    if (locked) return
    const { text, images, files } = message.content
    modify({ quote: { messageId: message.id, role: message.role, text: text?.slice(0, 120) ?? '', images: images?.length, files: files?.length } })
    input.current?.focus()
  }
  function onFailure(action) {
    if (action === 'switch-model') talk ? choosePartnerModel() : requestModelPick()
    else if (action === 'continue') run('continueInNew')
    else if (action === 'setup' || action === 'engines') openProviders()
  }
  // The group the user came from to see what is done for it.
  const from = group && group.chatId === (chat?.task?.id ?? chat?.partner?.id) ? group.id : null
  const actions = <Actions bare={Boolean(preview)} {...{ view, t, run, call, disabled, notify, dialog, setDialog, onVisit, lang }} onPartner={partnerChanged} live={live || tasks.length > 0} crew={crew && !starting && crewMenu(crew)}
    copy={chat?.task && copyMenu({ id, folder: chat.task.project?.folders?.[0]?.path, t: strings[lang].references, notify })} />
  const partnerSettings = talk && <Tooltip label={t.manage} side="bottom"><Button id={own('partner-settings')} aria-label={t.manage} size="icon" variant="ghost" disabled={disabled}
    onClick={() => setDialog({ action: 'manage', partnerId: id })}><Icon name="settings" size={16} /></Button></Tooltip>
  const answersWith = [partnerWords[lang].pages.model, modelName].filter(Boolean).join(' · ')
  const partnerModel = talk && <Tooltip label={answersWith} side="bottom"><Button id={own('partner-model')} aria-label={answersWith} size="icon" variant="ghost" disabled={disabled} onClick={choosePartnerModel}>
    <EngineMark id={chat.partner.engine?.id} /></Button></Tooltip>
  const errands = talk && <ErrandsButton partnerId={id} errands={chat.errands ?? []} lang={lang} onOpen={row => onWatch(row.id, { name: row.title, partner: chat.partner })} />
  const talkDoes = talk && {
    quote: onQuote, jump: key => run('jump', key), again: key => run('again', key), drop: key => run('drop', key), stop: () => act('partners/interrupt'), stopTask: workId => act('partners/work/stop', { workId }), answer,
    respond: reply, older: () => run('older'), openChat: chatId => run('change', chatId), openGroup: onOpenGroup, fail: onFailure, retry: message => run('retry', message),
  }
  // What the partner asks for with a system ability, e.g. to open a group, beside its own questions.
  const requests = asks.length > 0 && <CrewProvider partners={roster.partners} avatars={avatars}>
    <Waiting asks={asks} t={strings[lang].group} act={{ nameOf: id => roster.partners.find(row => row.id === id)?.name ?? name, report: commands.current.report }} request={call} />
  </CrewProvider>
  const setUp = phase => <Button id={own('model-setup')} size="sm" variant="ghost" className="task-choice"
    disabled={phase === 'loading'} onClick={phase === 'error' ? reloadModels : phase === 'choose' ? choosePartnerModel : openProviders}>
    {phase === 'loading' ? t.connecting : phase === 'error' ? t.reload : phase === 'choose' ? t.model : t.configure}
  </Button>
  const modelControls = chat && <ModelControls key={[id, view.opened, modelsVersion].join(':')} lang={lang} onModel={setModelName} changes={[partnerVersion, chat.partner?.engine?.id].join(':')} call={window.vora.request}
    unavailable={phase => !talk ? setUp(phase) : phase === 'empty' ? <SetupNotice watching={visible && uncovered && !settingsOpen} lang={lang} openSettings={openProviders} /> : phase !== 'loading' && <div className="pc-composer-chip"><span>{t.noModel[phase]}</span>{setUp(phase)}</div>} picker={!talk} chatId={id} permission={talk ? null : Boolean(chat.task?.project)} onNotice={notify}
    onOpenEngines={openProviders} onSetup={openProviders}
    onModelReady={(ready, read) => setModelReady(ready ? read || null : false)} pickRequest={pickRequest}
    conversed={chat.messages.some(row => row.role === 'user')}
    engineSwitch={chat.messages.findLast(row => row.role === 'agent_switch')?.id}
    modelChange={[worker?.id, chat.messages.findLast(row => row.content?.kind === 'model-change')?.id].join(':')}
    onSwitchRegistered={({ engine, model }) => notify(t.registered + ' ' + engine + ' · ' + model)} />
  return <AvatarCache.Provider value={avatars}>
    {nav && createPortal(newChat, nav)}
    <PortalContainer.Provider value={container}><TooltipProvider><Asks.Provider value={standing}>
    {/* Menus and dialogs of a view this small open over the whole app. */}
    {preview && createPortal(<div ref={setContainer} className="task-page preview-layer" />, document.body)}
    <section ref={preview ? undefined : setContainer} className="task-page" hidden={!visible} data-compact={!!compact} data-start={starting}
      onDropCapture={event => {
        if (event.nativeEvent.isTrusted && event.dataTransfer.files.length && !locked) commands.current.beginDrop()
      }}
      data-task={chat?.task?.id} data-crew={Boolean(worker || chat?.task && chat.messages.some(row => row.content?.reason === 'partner-change'))} data-partner={chat?.partner?.id} aria-label={t.messages}>
      {preview ? <PreviewHeading {...{ preview, title, lang, errand }} partner={chat?.partner ?? worker} name={chat?.partner ? '' : worker?.name} waits={Boolean(chat?.interactions.length || asks.length)} live={!talk && (live || tasks.length > 0)}>{errands}{partnerModel}{partnerSettings}</PreviewHeading> : <header className="task-heading">
        {!starting && <>
          {from && <Tooltip label={strings[lang].group.back}><Button size="icon" variant="ghost" aria-label={strings[lang].group.back} onClick={() => onOpenGroup(from)}><Icon name="chevronLeft" size={16} /></Button></Tooltip>}
          {lead ?? (chat?.partner ? <PartnerAvatar partner={chat.partner} /> : errand ? <><Button variant="ghost" size="sm" className="task-whose" onClick={() => run('change', worker.id)}><PartnerAvatar partner={worker} /><Whose name={worker.name} t={strings[lang].group} /></Button><i>/</i></> : worker ? <CrewBadge partner={worker} /> : compact && <img className="task-avatar" src={avatar} alt="" />)}
          <span className="task-title">{title}</span>
          {!talk && (live || tasks.length > 0) && <WorkingLamp label={t.replying} />}
        </>}
        {!nav && newChat}
        <span id="connection" data-connected={ready}>{t[view.connection]}</span>
        {!starting && <TasksButton chatId={id} lang={lang} />}
        {actions}
        {errands}
        {talk && <CallButton lang={lang} partner={chat.partner} />}
        {partnerModel}
        {partnerSettings}
        {!compact && !workspaceOpen && onVisit && <Tooltip label={t.workspace}><Button id="open-workspace" size="icon" variant="ghost"
          aria-label={t.workspace} disabled={!ready || Boolean(primaryFolder && !workspace)} onClick={() => onVisit('workspace')}><Icon name="panelRight" size={16} absoluteStrokeWidth={false} /></Button></Tooltip>}
      </header>}
      {preview && actions}
      <div ref={stage} className="task-stage">
        <ScrollArea id={own('messages')} ref={scroll} className={talk ? 'task-scroll pt-scroll' : 'task-scroll'} aria-label={t.messages} role="log"
          onScroll={event => {
            const node = event.currentTarget
            pinned.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80
          }}>
          {talk ? <Talk key={id} {...{ canvas, store, live, visible, ready, own, t, lang, approval, questions }} chat={seenChat} writing={first.writing || (greets ? 'typing' : null)} greeting={first.greeting} chatId={id} partners={roster.partners} sending={view.outbox} loadingOlder={view.loadingOlder}
            refs={{ view: scroll, dock, sent }} on={talkDoes} requests={requests} /> : <div className="task-column">
            {chat?.hasMore && <Button variant="ghost" className="pc-older" disabled={view.loadingOlder} onClick={() => {
              before.current = scroll.current.scrollHeight - scroll.current.scrollTop
              run('older')
            }}>{t.older}</Button>}
            {chat && !chat.messages.length && !starting && !live && <p className="task-empty">{t.empty(name)}</p>}
            {chat && <Timeline canvas={canvas} key={id} {...{ chat, t, lang, store, notify, live }} partners={roster.partners} chatId={id} onGrow={follow}
              onJump={key => run('jump', key)} onQuote={onQuote} onRetry={message => run('retry', message)} onOpenChat={chatId => run('change', chatId)} onOpenGroup={onOpenGroup} onStartPlan={planId => commands.current.startPlan(planId)} onFailureAction={onFailure} />}
            {approval && <PartnerSide key={approval.row.id}>
              <Approval interaction={approval.row} outcome={approval.outcome} own={own} disabled={!ready || approval.busy} onAnswer={decision => answer(approval.row, decision)} />
            </PartnerSide>}
            {!preview && (!approval || approval.outcome) && <aside id="approval" hidden />}
            {questions.map(({ row }) =>
              <PartnerSide key={row.id}><AskQuestion interaction={row} onAnswer={answer => reply(row, answer)} /></PartnerSide>)}
            {requests && <PartnerSide>{requests}</PartnerSide>}
          </div>}
        </ScrollArea>
        {starting && <div className="task-hero">
          {worker ? <CrewHero key={worker.id} partner={worker} /> : <Brand live={alive && !preferences.reduced} typed={text} outfit={outfit} />}
          <Greeting lang={lang} />
        </div>}
        <div ref={dock} className={talk ? 'task-column task-dock pt-dock' : 'task-column task-dock'}>
          {talk && modelControls}
          {chat && <QueuePanel key={'queue:' + id} {...{ chat, store, edit, live }} wordsOf={wordsOf} chatId={id} onContinue={chat.partner ? undefined : () => commands.current.continueInNew().catch(commands.current.report)} />}
          {view.notice && <div className="pc-error" role="alert">{view.notice}<Button size="sm" onClick={() => store.dismissNotice(id)}>{t.close}</Button></div>}
          {engineOff && <div className="pc-error" role="status">{subject.engine.message}<Button size="sm" onClick={openProviders}>{t.configure}</Button></div>}
          {paused && <div className="pc-composer-chip">{t.paused}<Button size="sm" onClick={() => store.resumePartner(id, (chat.partner ?? worker).id).then(() => run('refresh'))}>{t.resume}</Button></div>}
          {edit && <div className="pc-composer-chip"><span>{edit.phase === 'detached' ? t.detached : t.edit}</span>
            <Button size="sm" disabled={disabled} onClick={() => store.cancelEdit(id)}>{t.cancel}</Button></div>}
          {about && !edit && <div className="pc-composer-chip"><Icon name="canvas" size={14} /><span>{about.name}</span>
            <Button size="sm" disabled={locked} onClick={forgoAbout}>{t.remove}</Button></div>}
          {quote && !talk && <div className="pc-composer-chip"><span>{quote.text || t.image}</span>
            <Button size="sm" disabled={locked} onClick={() => modify({ quote: null })}>{t.remove}</Button></div>}
          <div className="task-feedback">
            <span id={own('status')} role="status">{t[view.status]}</span>
          </div>
          <input hidden type="file" multiple ref={fileInput} onChange={event => {
            run('attach', [...event.target.files])
            event.target.value = ''
          }} />
          {starting && !compact && !locked && empty && <Examples fill={prompt => {
            commands.current.save(prompt)
            input.current?.focus()
          }} />}
          <div className="task-entry" data-tray={starting}>
          {starting && <div className="task-tray">
            <TaskMenu label={draftProject?.name ?? t.noProject} icon="folder" disabled={disabled} items={[
              ...[null, ...(view.projects ?? [])].map(item => {
                const checked = item?.id === draftProject?.id
                return { label: item?.name ?? t.noProject, checked, onSelect: () => { if (!checked) startIn(item ? { projectId: item.id } : undefined) } }
              }),
              { separator: true },
              { label: t.newProject, onSelect: createProject },
            ]} />
            {workspace && <Branch key={workspace.id} {...{ workspace, lang, disabled, notify }}
              dirty={edits && [...edits.values()].flat().includes(workspace.id)} />}
            {crew && <CrewPicker {...crew} disabled={disabled} />}
          </div>}
          <Composer id={own('draft')} ref={input} value={text} disabled={locked} placeholder={planning ? plan ? t.toRevise : t.toPlan : errand ? strings[lang].group.demand(name) : t.placeholder(name)} plan={edit ? null : chat?.plan} onPlan={text => run('plan', true, text)}
            token={planning && <PlanToken lang={lang} disabled={locked} onLeave={leavePlan} />} onRemoveToken={leavePlan}
            suggestion={suggestion} onTakeSuggestion={words => { run('save', words); input.current?.focus() }}
            chatId={id} lang={lang} InputComponent={SuggestingInput} commands={commandList} onCommand={obey} onMention={target => setMention({ id: Date.now(), target })} onNotice={notify}
            onKeyDownCapture={event => {
              if (event.altKey && event.key === 'Enter') { event.stopPropagation(); return }
              if (preferences.sendKey !== 'modEnter' || event.key !== 'Enter' || event.shiftKey ||
                event.nativeEvent.isComposing || event.keyCode === 229 || event.currentTarget.getAttribute('aria-expanded') === 'true') return
              if (!event.ctrlKey && !event.metaKey) event.stopPropagation()
            }}
            onChange={value => commands.current.type(value)}
            onPaste={event => {
              if (event.clipboardData.files.length) { event.preventDefault(); run('attach', [...event.clipboardData.files]); return }
              const { selectionStart: start, selectionEnd: end } = event.currentTarget
              pasteReference(event, { chatId: id, refer: commands.current.refer, insert: words => insert(words, { start, end }), notify, t: strings[lang].references })
            }}
            sendId={own(stop ? 'stop' : 'send')} sendLabel={stop ? t.stop : edit?.phase === 'editing' ? t.save : live && !quick ? t.queue : t.send}
            sendDisabled={!stop && (unknown || empty || (!edit && (paused || engineOff || modelMissing)))}
            onSend={send} expandLabel={t.expand} shrinkLabel={t.shrink}
            attachments={<>{quote && talk && <Quoted text={quote.text || t.image} label={t.remove} disabled={locked} onRemove={() => modify({ quote: null })} />}<Attachments {...{ t, files, images }} busy={locked} onChange={modify} draw={image => <StoredImage store={store} chatId={id} image={image} />} /></>}
            leading={<AddPicker key={[id, worker?.id].join(':')} call={call} chatId={id} busy={locked} request={mention}
              onInsert={insert} onRemoveMention={target => insert('', target)} onClose={() => input.current?.focus()}
              onRefer={conversation => { commands.current.refer(conversation); input.current?.focus() }} commands={commandList} onCommand={obey}
              onAttach={() => fileInput.current.click()} plan={chat?.plan} onPlan={on => { run('plan', on); input.current?.focus() }}
              onLinkProject={chat?.partner && (() => setDialog({ action: 'manage', partnerId: id, page: 'environment' }))} />}>
            {!talk && modelControls}
            {!talk && !preview && !onCanvas && chat && <ContextRing chatId={id} visible={visible} lang={lang} onOpen={() => openPage({ type: 'context' })} />}
            <VoiceButton key={id} {...{ lang, notify, input }} />
          </Composer>
          </div>
        </div>
      </div>
    </section>
    </Asks.Provider></TooltipProvider></PortalContainer.Provider>
  </AvatarCache.Provider>
}
