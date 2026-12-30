import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Dialog, Input, Menu, ScrollArea, Select, useToast } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem, SettingRow, Switch } from '../../../packages/ui/settings.jsx'
import { SavedText, reason, useSaveMark, useSavedText } from '../../../packages/ui/saving.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { engineName } from '../../../packages/partners/ui/composer-tools.js'
import { copyRows } from '../conversation/references.jsx'
import { strings } from '../locale.mjs'
import { VoicePicker } from '../voice/VoicePicker.jsx'
import { DUTIES, DUTIES_HINT, DUTIES_MAX, JOB, JOB_HINT, JOB_MAX, SOUL_HINT, Capabilities, EffortSelect, EngineSelect, Identity, ModelSelect, newProject, useConnectorList, useEfforts, useProjects, useRead } from './parts.jsx'

const PAGES = [['profile', '资料', 'user'], ['environment', '环境', 'folder'], ['capabilities', '能力', 'puzzle'], ['model', '模型', 'model'], ['voice', '音色', 'mic'],
  ['memory', '记忆', 'memory'], ['history', '聊天记录', 'history'], ['advanced', '高级', 'sliders']]
const MEMORY_TYPES = { user: '关于你', feedback: '你的要求', project: '项目', reference: '参考', digest: '归档' }

/** What a page shows until its first read answers; a failure offers the read again. */
function Unread({ read }) {
  return read.error ? <SettingAlert action={<Button size="sm" onClick={read.reload}>重试</Button>}>{read.error}</SettingAlert> : <p className="setting-empty" role="status">读取中</p>
}

/** A destructive or interrupting step asked about first. `run` closes the dialog once it is done. */
function Ask({ title, description, action, danger, run, onClose }) {
  const [busy, setBusy] = useState(false)
  return <Dialog open title={title} description={description} onOpenChange={open => { if (!open && !busy) onClose() }}
    footer={<><Button autoFocus disabled={busy} onClick={onClose}>取消</Button>
      <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={async () => { setBusy(true); await run(); onClose() }}>{action}</Button></>} />
}

function Profile({ profile, save, upload }) {
  const name = useSavedText(profile.name, name => save({ name }), text => text.trim() || profile.name)
  const face = useSaveMark()
  // A refused picture is told of where it is chosen.
  const worn = change => async value => { await change(value); face.follow(() => true) }
  return <div className="partner-form">
    <Identity partner={profile} name={name.text} nameError={name.error} mark={name.mark ?? face.mark} onAvatar={worn(avatar => save({ avatar }))} onUpload={worn(upload)}
      onName={name.change} onSettle={() => name.text.trim() ? name.settle() : name.reset()} />
    <SavedText label={JOB} maxLength={JOB_MAX} placeholder={JOB_HINT} value={profile.jobTitle} onSave={jobTitle => save({ jobTitle })} />
    <SavedText label={DUTIES} rows={3} maxLength={DUTIES_MAX} placeholder={DUTIES_HINT} value={profile.description} onSave={description => save({ description })} />
    <SavedText label="性格与说话习惯" rows={8} placeholder={SOUL_HINT} value={profile.soul} onSave={soul => save({ soul })} />
  </div>
}

function Environment({ partnerId, call, act }) {
  const projects = useProjects(call)
  if (!projects.value) return <Unread read={projects} />
  const linked = project => project.partners.some(partner => partner.id === partnerId)
  const set = async (projectId, on) => { if (await act('partners/projects/set', { partnerId, projectId, linked: on })) projects.reload() }
  const link = id => set(id, true)
  const rows = projects.value.filter(linked)
  const others = projects.value.filter(project => !linked(project)).map(project => ({ label: project.name, icon: 'folder', onSelect: () => link(project.id) }))
  return <SettingGroup title="关联项目" hint="可以读写项目里的所有文件夹" action={<Menu align="end" trigger={<Button><Icon name="plus" size={16} />关联项目</Button>}
    items={[...others, ...(others.length ? [{ separator: true }] : []), newProject(link)]} />}>
    {rows.map(project => <SettingItem key={project.id} mark={<Icon name="folder" size={16} />} name={project.name}
      sub={project.folders.map(folder => folder.name).join('、') || '还没有文件夹'} action={{ label: '移除', run: () => set(project.id, false) }}>
      {project.folders.length > 0 && project.folders.map((folder, index) => <div key={folder.path} className="partner-path"><span>{folder.path}</span>
        {index === 0 && project.folders.length > 1 && <i className="setting-badge">主文件夹</i>}</div>)}
    </SettingItem>)}
    {!rows.length && <p className="setting-empty">还没有关联项目</p>}
  </SettingGroup>
}

/** How far the partner goes without asking, in the chat with the user. What its engine cannot do is not offered. */
function Approvals({ partnerId, name, call, act }) {
  const read = useRead(async () => (await call('partners/model', { chatId: partnerId })).permissionModes)
  const [asking, setAsking] = useState(false)
  // Its own mark: one of the choices is only made once the question about it is answered.
  const kept = useSaveMark()
  const { current = '', options = [] } = read.value ?? {}
  async function choose(mode) {
    read.set(old => ({ ...old, current: mode }))
    const view = await act('partners/permission/set', { chatId: partnerId, mode })
    view ? read.set(view.permissionModes) : read.reload()
    return Boolean(view)
  }
  return <>
    <SettingRow label="审批方式" mark={kept.mark} help="只管和它的私聊，项目对话在各自的输入框下面选。" error={read.error} hint={options.find(mode => mode.id === current)?.description}>
      <Select aria-label="审批方式" disabled={options.length < 2} value={options.length ? current : ''} placeholder={read.value ? '暂不可用' : '读取中'} options={options.map(mode => ({ value: mode.id, label: mode.name }))}
        onValueChange={mode => { if (mode !== current) mode === 'full' ? setAsking(true) : void kept.follow(() => choose(mode)) }} /></SettingRow>
    {asking && <Ask title="开启完全访问？" description={`${name} 之后可以修改这台电脑上的任意文件、联网执行命令，都不再问你。随时可以在这里改回来。`} action="开启" danger
      onClose={() => setAsking(false)} run={() => kept.follow(() => choose('full'))} />}
  </>
}

function CapabilityPage({ partnerId, profile, call, act, save, onManage }) {
  const apps = useRead(async () => (await call('partners/apps', { partnerId })).apps)
  const skills = useRead(async () => (await call('partners/skills', { chatId: partnerId })).skills)
  const connectors = useConnectorList(call, { partnerId })
  const [removing, setRemoving] = useState(null)
  const lists = { app: apps, skill: skills, connector: connectors }
  if (Object.values(lists).some(list => !list.value)) return <Unread read={Object.values(lists).find(list => list.error) ?? apps} />
  // A switch moves at once and the Host follows; a refusal reads back what the partner really has.
  async function change(kind, names, enabled) {
    if (kind === 'system') return save({ system: Object.fromEntries(names.map(id => [id, enabled])) })
    const list = lists[kind]
    const id = row => kind === 'skill' ? row.name : row.id
    list.set(rows => rows.map(row => names.includes(id(row)) ? { ...row, enabled } : row))
    const done = await act(`partners/${kind}s/set`, { partnerId, [kind === 'skill' ? 'names' : kind + 's']: names, enabled })
    if (!done) list.reload()
    // An App brings its skills and takes them away.
    if (kind === 'app') skills.reload()
    return Boolean(done)
  }
  return <>
    <Approvals {...{ partnerId, call, act }} name={profile.name} />
    <Capabilities apps={apps.value} skills={skills.value} connectors={connectors.value} system={profile.system} onChange={change} onManage={onManage}
      details={skill => skill.origin === 'own' && <div className="partner-own"><span>它自己写的技能</span><Button size="sm" variant="danger" onClick={() => setRemoving(skill)}>删除</Button></div>} />
    {removing && <Ask title={'删除技能「' + removing.name + '」？'} description="会从它的技能文件夹里删除，无法恢复。" action="删除" danger onClose={() => setRemoving(null)}
      run={async () => { if (await act('partners/skills/remove', { partnerId, name: removing.name })) skills.reload() }} />}
  </>
}

function ModelPage({ partnerId, call, act, activity }) {
  const model = useRead(() => call('partners/model', { chatId: partnerId }))
  const [asking, setAsking] = useState(null)
  const [busy, setBusy] = useState(false)
  const kept = useSaveMark()
  const { route: named, engine, pending, catalog, workModes = [] } = model.value ?? {}
  // A partner nobody chose a model for runs on its engine's own.
  const route = named && { ...named, provider: named.provider ?? catalog.fallback?.provider, model: named.model ?? catalog.fallback?.model }
  const detail = useEfforts(call, route)
  if (!route) return <Unread read={model} />
  async function change(operation, payload) {
    setBusy(true)
    const view = await act(operation, payload)
    if (view?.route) model.set(old => ({ ...old, ...view }))
    // Another engine has its own ways of working.
    if (view?.route?.engine !== route.engine) model.reload()
    setBusy(false)
    return Boolean(view)
  }
  const choose = next => change('partners/model/set', { chatId: partnerId, ...next })
  const mode = workModes.find(row => row.id === route.preset)
  const interrupted = [activity.running && '正在进行的这一轮会停止', activity.queued && '等待发送的消息先暂停'].filter(Boolean).join('，')
  return <>
    <SettingGroup title="工作模型" help="负责动手做事：读写文件、运行命令、上网查、写内容。没开快速模型时，聊天也由它回答。">
      <SettingRow label="引擎" hint={pending ? `工作模型下次用到时从 ${engineName(engine)} 换到 ${engineName(route.engine)}，只带上最近几轮原话和更早对话的提要` : undefined}>
        <EngineSelect catalog={catalog} route={route} disabled={busy} onChange={choose} /></SettingRow>
      <SettingRow label="模型"><ModelSelect catalog={catalog} route={route} disabled={busy} onChange={choose} /></SettingRow>
      {route.model && detail?.efforts.length !== 0 && <SettingRow label="思考强度"><EffortSelect detail={detail} route={route} disabled={busy} onChange={choose} /></SettingRow>}
      {workModes.length > 0 && <SettingRow label="工作方式" mark={kept.mark} hint={mode?.description}><Select aria-label="工作方式" disabled={busy} value={route.preset ?? ''} placeholder="选择工作方式"
        options={workModes.map(row => ({ value: row.id, label: row.name }))}
        // While an engine switch waits, the way of working is part of it and rebuilds nothing, so it is not asked about.
        onValueChange={preset => { if (preset !== route.preset) pending ? void kept.follow(() => change('partners/work-mode/set', { partnerId, preset })) : setAsking(workModes.find(row => row.id === preset)) }} /></SettingRow>}
    </SettingGroup>
    <QuickModel {...{ partnerId, call, act }} engine={route.engine} disabled={busy} />
    {asking && <Ask title={'换成「' + asking.name + '」？'} action="更换" onClose={() => setAsking(null)}
      description={'会新开一段底层会话，只带上最近几轮原话和更早对话的提要，工具调用的细节不会带过去。' + (interrupted && interrupted + '。')}
      run={() => kept.follow(() => change('partners/work-mode/set', { partnerId, preset: asking.id }))} />}
  </>
}

const quickKey = ({ engine, provider, model }) => JSON.stringify([engine, provider, model])

/** The model that talks while the primary one works; every engine's can be chosen. `engine` is the primary model's, whose own small model it is until one is. */
function QuickModel({ partnerId, engine: primary, disabled, call, act }) {
  const quick = useRead(() => call('partners/quick-model', { partnerId }), primary)
  const detail = useEfforts(call, quick.value?.route)
  if (!quick.value) return null
  const { enabled, route, available, name, catalog } = quick.value
  async function save(change) {
    quick.set(old => ({ ...old, ...change }))
    const next = await act('partners/quick-model/set', { partnerId, ...change })
    next ? quick.set(next) : quick.reload()
    return Boolean(next)
  }
  const groups = catalog.sources.filter(source => source.models.length)
    .map(source => ({ label: source.name, options: source.models.map(model => ({ value: quickKey({ engine: source.engine, provider: source.id, model: model.id }), label: model.name })) }))
  return <SettingGroup title="快速模型" help="开启后由它马上回话，要动手的事交给工作模型在后台做，期间可以继续聊天。"
    action={<Switch label="快速模型" checked={enabled} onChange={on => save({ enabled: on })} />}>
    <SettingRow label="模型" hint={available || !route ? (enabled ? '提示词建议也用它生成' : '现在只用来生成提示词建议') : `${name} 暂不可用，${enabled ? '现在由工作模型回答，' : ''}提示词建议已暂停`}>
      <Select aria-label="快速模型的型号" disabled={disabled || !groups.length} value={route && available ? quickKey(route) : ''} placeholder={route ? name + '（暂不可用）' : groups.length ? '选择模型' : '暂无可用模型'} options={groups}
        onValueChange={choice => {
          const [engine, provider, model] = JSON.parse(choice)
          if (!route || choice !== quickKey(route)) return save({ route: { engine, provider, model } })
        }} /></SettingRow>
    {route && available && detail?.efforts.length > 0 && <SettingRow label="思考强度">
      {/* Naming none is the model's own default here, not the low one a newly chosen model starts on. */}
      <EffortSelect detail={detail} route={route} disabled={disabled} onChange={next => save({ route: { reasoningEffort: null, ...next } })} /></SettingRow>}
  </SettingGroup>
}

function MemoryPage({ partnerId, name, call, act, run }) {
  const memory = useRead(() => call('partners/memory', { partnerId }))
  const [query, setQuery] = useState('')
  const [removing, setRemoving] = useState(null)
  const latest = useRef([])
  latest.current = memory.value?.entries ?? []
  if (!memory.value) return <Unread read={memory} />
  const { enabled, entries } = memory.value
  const words = query.toLowerCase().split(/\s+/u).filter(Boolean)
  const shown = entries.filter(entry => words.every(word => `${entry.title}\n${entry.description}\n${entry.body}`.toLowerCase().includes(word)))
  // Each save names the entry as the one before it left it, so two quick edits never refuse each other.
  const save = (filename, changes) => run(async () => {
    const { entry } = await call('partners/memory/update', { partnerId, filename, expectedUpdatedAt: latest.current.find(row => row.filename === filename).updatedAt, ...changes })
    latest.current = latest.current.map(row => row.filename === filename ? entry : row)
    memory.set(value => ({ ...value, entries: latest.current }))
  })
  return <>
    <SettingRow label="开启记忆" hint={enabled ? undefined : '已关闭，不会读取或保存记忆'}>
      <Switch label="开启记忆" checked={enabled} onChange={async on => {
        memory.set(value => ({ ...value, enabled: on }))
        const value = await act('partners/memory/enabled', { partnerId, enabled: on })
        if (value) memory.set(value)
        else memory.reload()
        return Boolean(value)
      }} /></SettingRow>
    <SettingGroup title="记住的事">
      {entries.length > 0 && <Input type="search" aria-label="搜索记忆" placeholder="搜索记忆" value={query} onChange={event => setQuery(event.target.value)} />}
      {shown.map(entry => <SettingItem key={entry.filename} name={<>{entry.title}<i className="setting-badge">{MEMORY_TYPES[entry.type] ?? entry.type}</i></>} sub={entry.description}>
        <SavedText label="标题" maxLength={100} value={entry.title} onSave={title => save(entry.filename, { title })} />
        <SavedText label="内容" rows={6} value={entry.body} onSave={body => save(entry.filename, { body })} />
        <div className="partner-own"><span /><Button size="sm" variant="danger" onClick={() => setRemoving(entry)}>删除</Button></div>
      </SettingItem>)}
      {!shown.length && <p className="setting-empty">{entries.length ? '没有匹配的记忆' : '还没有记忆'}</p>}
    </SettingGroup>
    {removing && <Ask title="删除这条记忆？" description={`${name}之后不会再参考「${removing.title}」。`} action="删除" danger onClose={() => setRemoving(null)}
      run={async () => {
        const { updatedAt } = latest.current.find(row => row.filename === removing.filename) ?? removing
        const value = await act('partners/memory/remove', { partnerId, filename: removing.filename, expectedUpdatedAt: updatedAt })
        if (value) memory.set(value)
        else memory.reload()
      }} />}
  </>
}

function HistoryPage({ partnerId, call }) {
  const notify = useToast()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState({ busy: false, hits: null, error: '' })
  async function search() {
    if (!query.trim() || result.busy) return
    setResult({ busy: true, hits: null, error: '' })
    try { setResult({ busy: false, hits: (await call('partners/history/search', { partnerId, query: query.trim() })).hits, error: '' }) }
    catch (failure) { setResult({ busy: false, hits: null, error: reason(failure) }) }
  }
  return <>
    <SettingRow label="复制对话" hint="链接只能在这台电脑上打开">
      {copyRows({ id: partnerId, t: strings.zh.references, notify, alone: false }).map(row => <Button key={row.label} onClick={row.onSelect}>{row.label}</Button>)}
    </SettingRow>
    <form className="partner-search" role="search" onSubmit={event => { event.preventDefault(); void search() }}>
      <Input type="search" aria-label="搜索和它聊过的内容" placeholder="搜索和它聊过的内容" value={query} onChange={event => setQuery(event.target.value)} />
      <Button type="submit" busy={result.busy}>搜索</Button>
    </form>
    {result.error && <SettingAlert>{result.error}</SettingAlert>}
    {result.hits?.length === 0 && <p className="setting-empty">没有找到相关内容</p>}
    {result.hits?.map(hit => <div key={hit.id} className="partner-hit"><small>{hit.role === 'user' ? '你' : '它'}<time>{new Date(hit.createdAt).toLocaleString()}</time></small><p>{hit.text}</p></div>)}
  </>
}

function Advanced({ profile, call, act, onDeleted }) {
  const partnerId = profile.id
  const [asking, setAsking] = useState(false)
  const folder = useRead(() => call('partners/folder', { partnerId }))
  const tasks = useRead(async () => (await call('tasks/list', {})).tasks.filter(task => task.partner?.id === partnerId).length)
  const set = (operation, key) => on => act(operation, { partnerId, [key]: on })
  return <>
    {profile.status === 'paused' && <SettingRow label="已暂停" hint="恢复后才能接收消息"><Button onClick={() => set('partners/pause', 'paused')(false)}>恢复</Button></SettingRow>}
    <SettingRow label="置顶"><Switch label="置顶" checked={profile.pinnedAt !== null} onChange={set('partners/pin', 'pinned')} /></SettingRow>
    <SettingRow label="在侧栏隐藏" hint={profile.hidden ? '可在「搜索对话」里找到' : undefined}><Switch label="在侧栏隐藏" checked={profile.hidden} onChange={set('partners/hide', 'hidden')} /></SettingRow>
    <SettingRow label="伙伴文件夹" hint={folder.value?.path ?? '性格、记忆和它自己的技能都存在这里'}><Button onClick={() => act('partners/folder/open', { partnerId })}>打开</Button></SettingRow>
    {profile.kind !== 'default' && <SettingRow label="永久删除"><Button variant="danger" onClick={() => setAsking(true)}>删除</Button></SettingRow>}
    {asking && <Ask title={'删除「' + profile.name + '」？'} description={'资料、性格、记忆和聊天记录会一起删除，无法恢复。' + (tasks.value ? `${tasks.value} 个项目对话会保留，变为未关联伙伴。` : '关联的项目不受影响。')} action="删除" danger
      onClose={() => setAsking(false)} run={async () => { if (await act('partners/delete', { partnerId })) onDeleted(partnerId) }} />}
  </>
}

/**
 * Everything about one partner, in the same form as the app's own settings. Changes go to the Host one after another,
 * each profile edit naming the version the one before it left, so two quick edits never refuse each other.
 * @param {object} props `call` reaches the Host; `activity` says what a new underlying session would interrupt;
 * `onProfile` hears of every change and `onVisit` leaves for another page of the app.
 */
export function PartnerSettings({ partnerId, initialPage, call, activity, onClose, onProfile, onDeleted, onVisit }) {
  const notify = useToast()
  const [page, setPage] = useState(PAGES.some(([id]) => id === initialPage) ? initialPage : 'profile')
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')
  const latest = useRef(null)
  const queue = useRef(Promise.resolve())
  const scroll = useRef(null)
  const mounted = useRef(true)
  const show = value => {
    latest.current = value
    if (mounted.current) setProfile(value)
  }
  const read = useCallback(async () => {
    try { show(await call('partners/profile', { partnerId })); setError('') }
    catch (failure) { setError(reason(failure)) }
  }, [partnerId])
  useEffect(() => { mounted.current = true; void read(); return () => { mounted.current = false } }, [read])
  useEffect(() => { scroll.current?.scrollTo?.(0, 0) }, [page])

  function run(work) {
    const next = queue.current.then(work)
    queue.current = next.catch(() => {})
    return next
  }
  /** One profile edit. After a refusal over its version the newest profile is shown and the next try names it. */
  const edit = (operation, changes) => run(async () => {
    try {
      show(await call(operation, { partnerId, expectedVersion: latest.current.version, ...changes }))
      onProfile(latest.current)
    } catch (failure) {
      if (failure?.code === 'version-conflict') await read()
      throw failure
    }
  })
  /** Any other change; a failure is said once and answers null. The profile's version may have moved with it. */
  const act = (operation, payload) => run(async () => {
    try {
      const value = await call(operation, payload)
      if (operation !== 'partners/delete' && operation !== 'partners/folder/open') { await read(); onProfile(latest.current) }
      return value ?? {}
    } catch (failure) { notify(reason(failure)); return null }
  })
  const shared = { partnerId, call, act }
  return <Dialog open className="preferences partner-settings" title="伙伴设置" onOpenChange={open => { if (!open) onClose() }}>
    <div className="preferences-body">
      <nav aria-label="伙伴设置">{PAGES.map(([id, label, icon]) => <Button key={id} variant="ghost" aria-pressed={page === id} autoFocus={page === id} onClick={() => setPage(id)}><Icon name={icon} size={16} /><span>{label}</span></Button>)}</nav>
      <ScrollArea ref={scroll} className="pref-content"><div className="partner-page" data-page={page}>
        {!profile ? <Unread read={{ error, reload: read }} /> : <>
          {page === 'profile' && <Profile profile={profile} save={changes => edit('partners/profile/update', changes)} upload={({ mediaType, data }) => edit('partners/avatar/upload', { mediaType, data })} />}
          {page === 'environment' && <Environment {...shared} />}
          {page === 'capabilities' && <CapabilityPage {...shared} profile={profile} save={changes => edit('partners/profile/update', changes).catch(failure => { notify(reason(failure)); return false })}
            onManage={kind => { onClose(); kind === 'skill' ? onVisit('developer-tools', 'skills') : onVisit('connectors') }} />}
          {page === 'model' && <ModelPage {...shared} activity={activity} />}
          {page === 'voice' && <VoicePicker {...shared} />}
          {page === 'memory' && <MemoryPage {...shared} name={profile.name} run={run} />}
          {page === 'history' && <HistoryPage {...shared} />}
          {page === 'advanced' && <Advanced profile={profile} call={call} act={act} onDeleted={onDeleted} />}
        </>}
      </div></ScrollArea>
    </div>
  </Dialog>
}
