import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Button, Composer, Dialog, Menu, Message, ScrollArea, ToolCard, Tooltip } from '../../packages/ui/index.jsx'
import { Icon } from '../../packages/icons/index.jsx'
import { buildTimeline, toolName, workSummary } from '../../packages/dsh-assistant/dsh/ui/timeline.js'
import avatar from '../../packages/dsh-theme/assets/brand/vora-agent-avatar.webp'
import wordmark from '../../packages/dsh-theme/assets/brand/vora-agent-wordmark.svg'
import whale from '../../packages/dsh-theme/assets/brand/deepseek-mark.svg'
import './task.css'

const labels = {
  zh: {
    confirmChange: '确认更改', cancel: '取消', expand: '放大输入框', shrink: '缩小输入框',
    fullWarning: '完全访问可修改任意文件并联网执行命令，后续操作将无需审批。', switchEngine: '切换引擎会创建新会话，仅带入最近的对话及摘要。',
    connecting: '正在连接', ready: '已连接', offline: '连接中断，正在恢复', refresh: '刷新', create: '新对话',
    placeholder: name => '给 ' + name + ' 发消息', empty: name => '和 ' + name + ' 说点什么吧',
    send: '发送', stop: '停止', reject: '拒绝', allow: '允许', confirm: '允许执行这项操作吗？',
    messages: '任务消息', query: '查询发送结果', saved: '草稿已保存', saving: '正在保存',
    unknown: '发送结果未知，请稍后再次查询', queued: '消息已排队', accepted: '消息已收到',
    failed: '操作未完成，请刷新任务并检查连接', conflict: '草稿已更改，请刷新后核对',
    dialogue: '对话', attach: '添加附件', remove: '移除', model: '选择模型', effort: '思考档位',
    ask: '请求批准', auto: '帮我批准', full: '完全访问', work: '工作过程', interrupted: '已停止',
    tool: '工具', notice: '任务状态已更新', tooLarge: '附件过大，请选择较小的文件',
  },
  en: {
    confirmChange: 'Confirm change', cancel: 'Cancel', expand: 'Expand input', shrink: 'Collapse input',
    fullWarning: 'Full access allows file changes and network commands without approval.', switchEngine: 'Switching engines creates a new session with recent messages and a summary.',
    connecting: 'Connecting', ready: 'Connected', offline: 'Reconnecting', refresh: 'Refresh', create: 'New chat',
    placeholder: name => 'Message ' + name, empty: name => 'Say something to ' + name,
    send: 'Send', stop: 'Stop', reject: 'Reject', allow: 'Allow', confirm: 'Allow this action?',
    messages: 'Task messages', query: 'Check delivery', saved: 'Draft saved', saving: 'Saving',
    unknown: 'Delivery unknown. Check again later.', queued: 'Message queued', accepted: 'Message received',
    failed: 'Check the connection and refresh this task.', conflict: 'Draft changed. Refresh and review it.',
    dialogue: 'Chat', attach: 'Add attachment', remove: 'Remove', model: 'Select model', effort: 'Reasoning effort',
    ask: 'Ask first', auto: 'Auto review', full: 'Full access', work: 'Work details', interrupted: 'Stopped',
    tool: 'Tool', notice: 'Task updated', tooLarge: 'Choose a smaller file.',
  },
}

const initial = { connection: 'connecting', text: '', files: [], chat: null, ready: false, status: '', saved: '' }

// A single mounted editor serves the full page and the side panel. Only its current generation may commit reads.
function taskSession(render, onOpen) {
  const request = window.vora.request
  let view = initial
  let chatId = localStorage.getItem('activeChat')
  let revision = 0
  let generation = 0
  let serial = 0
  let disposed = false
  let writes = Promise.resolve()
  const drafts = new Map()
  function update(change) {
    if (disposed) return
    view = { ...view, ...change }
    render(view)
  }
  const current = turn => !disposed && generation === turn
  function report(error) { update({ status: error.code === 'conflict' ? 'conflict' : 'failed', saving: false }) }
  function save(text) {
    const turn = generation
    const id = chatId
    drafts.set(id, text)
    update({ text, saved: 'saving' })
    writes = writes.catch(() => {}).then(async () => {
      if (!current(turn)) return
      const result = await request('draft/save', { chatId: id, text, revision })
      if (!current(turn)) return
      revision = result.revision
      if (drafts.get(id) === text) {
        drafts.delete(id)
        localStorage.removeItem('unsaved:' + id)
        update({ saved: 'saved' })
      }
    })
    writes.catch(error => { if (current(turn)) { update({ saved: '' }); report(error) } })
    return writes
  }
  async function refresh() {
    const read = ++serial
    const turn = generation
    const snapshot = await request('partners/chat', { chatId })
    if (current(turn) && read === serial) update({ chat: snapshot })
  }
  async function query() {
    const turn = generation
    const clientId = localStorage.getItem('lastSend:' + chatId)
    if (!clientId) return
    const { status } = await request('partners/status', { chatId, clientId })
    if (!current(turn)) return
    if (status !== 'unknown') localStorage.removeItem('pending:' + chatId)
    update({ unknown: status === 'unknown', status })
    await refresh()
  }
  async function model() {
    const turn = generation
    const result = await request('partners/model', { chatId })
    if (current(turn)) update({ model: result })
  }
  async function open(destination) {
    const turn = ++generation
    update({ ready: false, status: '', sending: false, saved: '' })
    const id = typeof destination === 'string' ? destination : (await request('tasks/draft', destination || {})).id
    if (!current(turn)) return
    const [draft, chat] = await Promise.all([request('draft/get', { chatId: id }), request('partners/chat', { chatId: id })])
    if (!current(turn)) return
    localStorage.setItem('activeChat', id)
    const files = chatId === id ? view.files : []
    chatId = id
    revision = draft.revision
    writes = Promise.resolve()
    const unsaved = drafts.get(id) ?? localStorage.getItem('unsaved:' + id)
    const unknown = Boolean(localStorage.getItem('pending:' + id))
    update({ chat, id, files, text: unsaved ?? draft.text, ready: true, model: null, unknown, query: Boolean(localStorage.getItem('lastSend:' + id)) })
    if (unsaved !== null) save(unsaved)
    void model().catch(() => { if (current(turn)) update({ model: null }) })
    if (unknown) await query()
  }
  async function connect(state) {
    if (disposed) return
    if (state.state === 'ready') {
      update({ connection: 'ready' })
      await open(chatId)
    } else {
      generation++
      update({ connection: 'offline', ready: false })
    }
  }
  async function change(destination) {
    if (!view.ready || view.sending || view.unknown) return
    await writes
    if (disposed) return
    onOpen()
    await open(destination)
  }
  async function send() {
    if (!view.ready || view.sending || view.unknown || (!view.text.trim() && !view.files.length)) return
    const turn = generation
    const id = chatId
    const clientId = crypto.randomUUID()
    update({ sending: true })
    try {
      await save(view.text)
      if (!current(turn)) return
      localStorage.setItem('lastSend:' + id, clientId)
      localStorage.setItem('pending:' + id, clientId)
      update({ query: true })
      const result = await request('partners/send', { chatId: id, clientId, text: view.text,
        ...(view.files.length ? { files: view.files } : {}) })
      if (!current(turn)) return
      localStorage.removeItem('pending:' + id)
      update({ status: result.duplicate ? 'accepted' : '', files: [] })
      await save('')
      await refresh()
    } catch (error) {
      if (current(turn)) {
        if (localStorage.getItem('pending:' + id)) update({ unknown: true, status: 'unknown' })
        else report(error)
      }
    } finally {
      if (current(turn)) update({ sending: false })
    }
  }
  async function act(operation, args = {}) {
    const turn = generation
    await request(operation, { chatId, ...args })
    if (!current(turn)) return
    if (operation.endsWith('/set')) await model()
    else await refresh()
  }
  async function attach(file) {
    const turn = generation
    if (file.size > 24 * 1024 * 1024) return update({ status: 'tooLarge' })
    const reader = new FileReader()
    reader.onload = () => {
      if (current(turn)) update({ files: [...view.files, { name: file.name, data: reader.result.split(',')[1] }] })
    }
    reader.onerror = () => { if (current(turn)) update({ status: 'failed' }) }
    reader.readAsDataURL(file)
  }
  const unsubscribe = window.vora.subscribe(event => {
    if (event.type === 'chat-changed' && event.chatId === chatId && view.ready) void refresh().catch(report)
    if (event.type === 'host.status') void connect(event).catch(report)
    if (event.type === 'desktop.command' && event.command === 'newChat') void change().catch(report)
  })
  const reload = () => request('host/status', {}).then(connect)
  void reload().catch(report)
  void request('workspaces/list', {}).then(({ workspaces }) => update({ workspaces })).catch(report)
  return {
    save, send, reload, act, change, query, report, attach,
    remove: index => update({ files: view.files.filter((_, i) => i !== index) }),
    dispose() { disposed = true; unsubscribe() },
  }
}

function Brand() {
  return <div className="task-brand" role="img" aria-label="Vora Agent, Built on DeepSeek Harness">
    <img className="task-avatar" src={avatar} alt="" draggable={false} />
    <span className="task-wordmark">
      <img src={wordmark} alt="" draggable={false} /><img src={wordmark} alt="" draggable={false} />
      <span><img src={whale} alt="" />Built on DeepSeek Harness</span>
    </span>
  </div>
}

function TaskMenu({ label, items, icon, disabled }) {
  return <Menu items={items} side="top" trigger={
    <Button size="sm" className="task-choice" variant="ghost" disabled={disabled || !items.length}>
      {icon && <Icon name={icon} size={16} />}<span>{label}</span><Icon name="chevronDown" size={14} />
    </Button>
  } />
}

function ModelControls({ data, chatId, act, t, lang, disabled }) {
  const [detail, setDetail] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const route = data?.route
  const engine = route?.engine
  const provider = route?.provider ?? data?.catalog?.fallback?.provider
  const model = route?.model ?? data?.catalog?.fallback?.model
  useEffect(() => {
    setDetail(null)
    if (!engine || !provider || !model) return
    let live = true
    window.vora.request('partners/model/describe', { chatId, engine, provider, model })
      .then(result => { if (live) setDetail(result) }, () => { if (live) setDetail(null) })
    return () => { live = false }
  }, [chatId, engine, provider, model])
  if (!data) return null
  const models = data.catalog.sources.flatMap(source => source.models.map(row => ({
    name: row.name, engine: source.engine, provider: source.id, model: row.id,
  })))
  const current = models.find(item => item.engine === engine && item.provider === provider && item.model === model)
  const permission = data.permissionModes
  const effort = detail?.efforts?.find(item => item.id === (route?.reasoningEffort ?? detail.defaultEffort))
  return <>
    <TaskMenu label={current?.name ?? model ?? t.model} disabled={disabled} items={models.map(item => {
      const select = () => act('partners/model/set', { engine: item.engine, model: item.model, provider: item.provider })
      return { label: item.name, onSelect: () => item.engine === data.engine ? select() : setConfirm({ select, reason: t.switchEngine }) }
    })} />
    {detail?.efforts?.length > 0 && <TaskMenu label={effort?.name ?? t.effort} disabled={disabled}
      items={detail.efforts.map(row => ({ label: row.name ?? row.id, onSelect: () => act('partners/model/set', {
        engine, provider, model, ...(row.id === detail.defaultEffort ? {} : { reasoningEffort: row.id }),
      }) }))} />}
    {permission && <TaskMenu label={t[permission.current]} disabled={disabled} items={permission.options.map(option => {
      const select = () => act('partners/permission/set', { mode: option.id })
      return { label: t[option.id], onSelect: () => option.id === 'full' ? setConfirm({ select, reason: t.fullWarning }) : select() }
    })} />}
    <Dialog open={Boolean(confirm)} onOpenChange={open => { if (!open) setConfirm(null) }}
      title={t.confirmChange} description={confirm?.reason} closeLabel={t.cancel} footer={<>
        <Button onClick={() => setConfirm(null)}>{t.cancel}</Button>
        <Button variant="primary" onClick={() => { confirm.select(); setConfirm(null) }}>{t.allow}</Button>
      </>} />
  </>
}

function Timeline({ chat, t, lang }) {
  return buildTimeline(chat.messages).map(item => {
    if (item.kind === 'work') return <ToolCard key={item.key} title={lang === 'zh' ? workSummary(item.steps) : t.work}>
      {item.steps.map(step => <div key={step.key}>{step.kind === 'tool' ? toolName(step) : t.work}</div>)}
    </ToolCard>
    const { message } = item
    const content = message.content
    const text = content?.text || message.text || (content?.kind === 'interrupted' ? t.interrupted : t.notice)
    return <Message key={item.key} role={message.role}>{text}</Message>
  })
}

/** Keep one editor and one Host subscription while the shell changes its placement. */
export function Task({ lang, visible, compact, collapsed, onOpen, target }) {
  const t = labels[lang]
  const [view, render] = useState(initial)
  const input = useRef(null)
  const fileInput = useRef(null)
  const scroll = useRef(null)
  const pinned = useRef(true)
  const commands = useRef(null)
  const open = useRef(onOpen)
  open.current = onOpen
  useEffect(() => {
    const session = taskSession(render, () => open.current?.())
    commands.current = session
    return session.dispose
  }, [])
  const run = (name, ...args) => {
    const session = commands.current
    if (session) void session[name](...args).catch(session.report)
  }
  useEffect(() => {
    if (target?.chatId) run('change', target.chatId)
  }, [target])
  const { chat, ready, sending, text, files, unknown } = view
  const interaction = chat?.interactions.find(row => row.kind === 'approval')
  const starting = !compact && !chat?.partner && !chat?.messages.length && !chat?.task?.running
  const stop = (chat?.task?.running || chat?.partner?.running || interaction) && !text.trim() && !files.length
  const act = (method, payload) => run('act', method, payload)
  const disabled = !ready || sending
  const name = chat?.partner?.name || (compact ? 'Vora' : 'Agent')
  const title = chat?.partner?.name || chat?.task?.title || (compact ? 'Vora' : t.create)
  const answer = decision => act('partners/respond', { interactionId: interaction.id, answer: { decision } })
  useLayoutEffect(() => {
    if (ready) document.body.dataset.ready = 'yes'
    if (visible && ready && !sending && !document.querySelector('[role="dialog"]')) input.current?.focus({ preventScroll: true })
  }, [visible, compact, ready, sending, view.id])
  useLayoutEffect(() => {
    const node = scroll.current
    if (visible && node && pinned.current) node.scrollTop = node.scrollHeight
  }, [chat, visible, compact])
  const newChat = <Tooltip label={collapsed ? t.create : null}>
    <Button id="new" className="task-new" variant="ghost" aria-label={t.create} disabled={disabled || unknown} onClick={() => run('change')}>
      <Icon name="plus" size={16} /><span>{t.create}</span>
    </Button>
  </Tooltip>
  const nav = document.getElementById('task-create')
  return <>
    {nav && createPortal(newChat, nav)}
    <section className="task-page" hidden={!visible} data-compact={!!compact} data-start={starting} aria-label={t.messages}>
      <header className="task-heading">
        {!starting && <>
          {(chat?.partner || compact) && <img className="task-avatar" src={avatar} alt="" />}
          <span className="task-title">{title}</span>
        </>}
        {!nav && newChat}
        <span id="connection" data-connected={ready}>{t[view.connection]}</span>
        <Tooltip label={t.refresh}>
          <Button id="refresh" size="icon" variant="ghost" aria-label={t.refresh} onClick={() => run('reload')}>
            <Icon name="refresh" size={16} />
          </Button>
        </Tooltip>
      </header>
      <div className="task-stage">
        <ScrollArea id="messages" ref={scroll} className="task-scroll" aria-label={t.messages} role="log"
          onScroll={event => {
            const node = event.currentTarget
            pinned.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80
          }}>
          <div className="task-column">
            {chat && !chat.messages.length && !starting && <p className="task-empty">{t.empty(name)}</p>}
            {chat && <Timeline chat={chat} t={t} lang={lang} />}
            {chat?.streaming?.text && <Message role="stream">{chat.streaming.text}</Message>}
          </div>
        </ScrollArea>
        <div className="task-column task-dock">
          {starting && <Brand />}
          <aside id="approval" hidden={!interaction}>
            <span id="reason">{interaction?.reason || t.confirm}</span>
            <Button id="reject" disabled={!ready} onClick={() => answer('reject')}>{t.reject}</Button>
            <Button id="allow" variant="primary" disabled={!ready} onClick={() => answer('allow')}>{t.allow}</Button>
          </aside>
          {files.map((file, index) => <Button key={index} size="sm" disabled={disabled}
            aria-label={t.remove + ' ' + file.name} onClick={() => commands.current.remove(index)}>{file.name}<Icon name="close" size={14} /></Button>)}
          <div className="task-feedback">
            <span id="status" role="status">{t[view.status]}</span>
            <Button id="query" size="sm" variant="ghost" hidden={!view.query} disabled={disabled} onClick={() => run('query')}>{t.query}</Button>
            <span id="saved" role="status">{t[view.saved]}</span>
          </div>
          <input hidden type="file" ref={fileInput} onChange={event => {
            const file = event.target.files[0]
            if (file) run('attach', file)
            event.target.value = ''
          }} />
          <Composer id="draft" ref={input} value={text} disabled={disabled} placeholder={t.placeholder(name)}
            onChange={value => flushSync(() => commands.current.save(value))}
            sendId={stop ? 'stop' : 'send'} sendLabel={stop ? t.stop : t.send}
            sendDisabled={!stop && (unknown || (!text.trim() && !files.length))}
            onSend={() => stop ? act('partners/interrupt') : run('send')} expandLabel={t.expand} shrinkLabel={t.shrink}
            header={starting && <TaskMenu label={chat?.task?.project?.name ?? t.dialogue} icon="message" disabled={disabled} items={[
              { label: t.dialogue, onSelect: () => run('change') },
              ...(view.workspaces ?? []).map(item => ({ label: item.title || item.path, onSelect: () => run('change', { workingDir: item.path }) })),
            ]} />}
            leading={<Tooltip label={t.attach}><Button size="icon" aria-label={t.attach} disabled={disabled} onClick={() => fileInput.current.click()}>
              <Icon name="plus" size={18} />
            </Button></Tooltip>}>
            <ModelControls key={view.id} data={view.model} chatId={view.id} act={act} t={t} lang={lang} disabled={disabled} />
          </Composer>
        </div>
      </div>
    </section>
  </>
}
