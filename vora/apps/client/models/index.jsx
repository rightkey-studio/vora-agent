/**
 * Where models come from, one kind per group: the default model, accounts signed in on this page, API keys, and engines
 * installed on this machine with their own sign-in.
 */
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { DeepSeekRow, Meter, VoraRow } from 'vora-account:models'
import { CodexSource } from 'vora-account:codex'
import { AntigravitySource, OpencodeSource, PiSource } from 'vora-account:programs'
import { modelSession as account, session } from '../account/index.jsx'
import { Button, Dialog, Input, Select } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem, SettingRow, Switch, TextField } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { ModelLogo } from '../../../packages/partners/ui/icons.js'
import './models.css'

const labels = {
  zh: {
    model: '默认模型', modelHint: '新对话沿用上次选的模型，没选过时用它', modelFrom: name => `新对话沿用上次选的模型，没选过时用它，来自${/^[a-z]/iu.test(name) ? ' ' : ''}${name}`, choose: '选择模型', noModel: '暂无可用模型',
    thisModel: '这个模型', modelAway: (name, now) => `${name}${/[a-z0-9]$/iu.test(name) ? ' ' : ''}现在不可用，${now ? `先用 ${now}` : '请换一个模型'}`, modelFailed: '没有读到可用的模型',
    accounts: '账号', accountsHint: '登录后即可使用，由内置的 DSH 引擎运行',
    keys: 'API 密钥', keysHint: '费用由提供商收取，默认由内置的 DSH 引擎运行', add: '添加',
    runs: '运行引擎', runsHint: '只影响新对话，已有对话仍用原来的引擎', runsMissing: '安装 Pi 后可改用 Pi', runsAway: 'Pi 现在不可用，请改回 DSH，或在下方安装 Pi', runsDsh: 'DSH（内置）', byPi: text => `${text}，由 Pi 运行`,
    engines: '本机应用', enginesHint: '使用本机已安装的应用，除 Pi 外额度来自它们自己的套餐',
    sources: { 'deepseek-account': 'DeepSeek', 'deepseek-official': 'DeepSeek API', codex: 'ChatGPT', antigravity: 'Antigravity' },
    key: 'API 密钥', replace: '输入新密钥可替换', official: '官方 API', fill: '填写', remove: '移除',
    environment: '密钥来自环境变量，请在环境变量中修改', file: '由配置文件管理', modelList: '模型', count: n => `${n} 个模型`,
    configured: '已配置', missing: '未配置', cancel: '取消', retry: '重新读取',
    removeTitle: name => `移除 ${name}`, removeKey: '密钥会从本机删除，之后需要重新填写。', removeProvider: '提供商和它的密钥会从本机删除，之后需要重新添加。',
    active: '它是当前的默认模型来源，请先选择其他默认模型',
    addTitle: '添加提供商', name: '名称', nameHint: '小写字母开头，可用数字和短横线', url: '服务地址', api: 'API 协议', models: '模型', modelsHint: '多个模型用逗号分隔',
    nameInvalid: '请用小写字母开头，只含小写字母、数字和短横线，最多 48 个字符', nameTaken: '已有同名的提供商', urlInvalid: '请输入 https 开头的完整地址，不带参数', required: '不能为空', duplicate: '模型不能重复',
    error: '操作失败，请重试', invalid: '填写的内容未通过检查，请核对后重试', conflict: '配置已在别处更改，请重新读取', engine: '操作失败，请重试',
  },
  en: {
    model: 'Default model', modelHint: 'New chats keep the model you last chose, or use this one', modelFrom: name => `New chats keep the model you last chose, or use this one from ${name}`, choose: 'Choose a model', noModel: 'No models available',
    thisModel: 'This model', modelAway: (name, now) => now ? `${name} is unavailable. Using ${now} for now` : `${name} is unavailable. Choose another model`, modelFailed: 'The available models could not be read',
    accounts: 'Accounts', accountsHint: 'Ready after signing in, run by the built-in DSH engine',
    keys: 'API keys', keysHint: 'Billed by each provider, run by the built-in DSH engine unless changed', add: 'Add',
    runs: 'Engine', runsHint: 'Applies to new chats. Existing chats keep their engine', runsMissing: 'Install Pi to use it here', runsAway: 'Pi is unavailable. Switch back to DSH or install Pi below', runsDsh: 'DSH (built in)', byPi: text => `${text}, run by Pi`,
    engines: 'Local apps', enginesHint: 'Apps installed on this computer, using their own plans except for Pi',
    sources: { 'deepseek-account': 'DeepSeek', 'deepseek-official': 'DeepSeek API', codex: 'ChatGPT', antigravity: 'Antigravity' },
    key: 'API key', replace: 'Enter a new key to replace it', official: 'Official API', fill: 'Add key', remove: 'Remove',
    environment: 'The key comes from an environment variable. Change it there', file: 'Managed by the configuration file', modelList: 'Models', count: n => n === 1 ? '1 model' : `${n} models`,
    configured: 'Configured', missing: 'Not configured', cancel: 'Cancel', retry: 'Reload',
    removeTitle: name => `Remove ${name}`, removeKey: 'The key is deleted from this computer. You will need to enter it again.', removeProvider: 'The provider and its key are deleted from this computer. You will need to add them again.',
    active: 'It provides the current default model. Choose another default first',
    addTitle: 'Add provider', name: 'Name', nameHint: 'Starts with a lowercase letter. Digits and hyphens are allowed', url: 'Service URL', api: 'API protocol', models: 'Models', modelsHint: 'Separate several models with commas',
    nameInvalid: 'Start with a lowercase letter and use only lowercase letters, digits and hyphens, up to 48 characters', nameTaken: 'A provider with this name exists', urlInvalid: 'Enter a full https address without parameters', required: 'Required', duplicate: 'Models must be different',
    error: 'Something went wrong. Try again', invalid: 'Some values were rejected. Check them and try again', conflict: 'Settings changed elsewhere. Reload them', engine: 'Something went wrong. Try again',
  },
}
const request = (operation, payload) => window.vora.request(operation, payload)
const builtin = 'deepseek-official'
const programOf = operation => /^partners\/engines\/(antigravity|opencode|pi)(?:\/|$)/u.exec(operation)?.[1]
const protocols = [
  { value: 'openai-completions', label: 'OpenAI Chat Completions' },
  { value: 'openai-responses', label: 'OpenAI Responses' },
  { value: 'anthropic-messages', label: 'Anthropic Messages' },
]
const message = (t, error) => error === 'conflict' ? t.conflict : error === 'invalid-argument' ? t.invalid : t.error
const isEndpoint = value => {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash
}

const modelKey = ({ engine, provider, model }) => JSON.stringify([engine, provider, model])

/**
 * The default model as the Host resolves it: every listed model, the user's choice and the one new tasks take.
 * @param {string | null} version Changes whenever a source on this page may have gained or lost its models.
 */
function useDefaultModel(version) {
  const [state, setState] = useState({ view: null, failed: false })
  const latest = useRef(0)
  const load = useCallback(async () => {
    const id = ++latest.current
    try {
      const view = await request('preferences/default-model', {})
      if (id === latest.current) setState({ view, failed: false })
    } catch {
      // The Host may be restarting or a source not answering; the row says so and the next focus reads again.
      if (id === latest.current) setState(({ view }) => ({ view, failed: true }))
    }
  }, [])
  useEffect(() => { if (version !== null) void load() }, [version, load])
  useEffect(() => {
    window.addEventListener('focus', load)
    return () => { latest.current++; window.removeEventListener('focus', load) }
  }, [load])
  return { ...state, load }
}

function DefaultModel({ t, view, failed, entries, busy, save }) {
  const { chosen = null, current = null, sources = [] } = view ?? {}
  // The user's API keys run on DSH or Pi: any other engine may have a provider of the same ID.
  const label = (engine, id, name) => t.sources[id] ?? (engine === 'dsh' || engine === 'pi' ? entries.find(entry => entry.name === id)?.label : null) ?? name ?? id
  const sourceOf = route => sources.find(source => source.engine === route.engine && source.id === route.provider)
  const modelOf = route => sourceOf(route)?.models.find(model => model.id === route.model)
  const groups = sources.map(source => ({ label: label(source.engine, source.id, source.name),
    options: source.models.map(model => ({ value: modelKey({ engine: source.engine, provider: source.id, model: model.id }), label: model.name })) }))
  const shown = chosen ?? current
  const away = chosen !== null && !modelOf(chosen)
  // The user's choice stays visible while its source cannot run it.
  if (away) groups.unshift({ label: label(chosen.engine, chosen.provider), options: [{ value: modelKey(chosen), label: chosen.model }] })
  const error = failed ? t.modelFailed
    : away && t.modelAway(sourceOf(chosen) ? t.thisModel : label(chosen.engine, chosen.provider), current && modelOf(current)?.name)
  return <SettingRow label={t.model} hint={shown ? t.modelFrom(label(shown.engine, shown.provider, sourceOf(shown)?.name)) : t.modelHint} error={error}>
    <Select id="default-model" aria-label={t.model} value={shown ? modelKey(shown) : ''} options={groups} disabled={busy || !groups.length}
      placeholder={groups.length || !view ? t.choose : t.noModel}
      onValueChange={choice => {
        const [engine, provider, model] = JSON.parse(choice)
        if (!shown || choice !== modelKey(shown)) void save('model/select', { engine, provider, model })
      }} />
  </SettingRow>
}

const providerMark = entry => ModelLogo({ provider: entry.name, name: entry.label }) ?? <span className="vora-source-glyph">{entry.label[0].toUpperCase()}</span>

// Which engine runs a key's models. `pi` says whether Pi can run any: undefined until its row has asked.
function KeyEngine({ t, entry, pi, busy, save }) {
  const away = entry.engine === 'pi' && pi === false
  return <SettingRow label={t.runs} hint={away ? null : pi ? t.runsHint : pi === false && t.runsMissing} error={away && t.runsAway}>
    <Select aria-label={`${entry.label} ${t.runs}`} value={entry.engine} disabled={busy} options={[{ value: 'dsh', label: t.runsDsh }, { value: 'pi', label: 'Pi', disabled: !pi }]}
      onValueChange={engine => { if (engine !== entry.engine) void save('provider/engine', { name: entry.name, engine }) }} />
  </SettingRow>
}

function KeyRow({ t, entry, catalog, pi, busy, save, askRemove }) {
  const [open, setOpen] = useState(false)
  const official = entry.name === builtin
  const fixed = official && catalog.source === 'environment'
  const inUse = !official && catalog.chosen?.engine === (entry.engine ?? 'dsh') && catalog.chosen.provider === entry.name
  const action = official && !entry.configured
    ? { label: t.fill, run: () => setOpen(true) }
    : official || entry.managed
      ? { label: t.remove, disabled: fixed || inUse, busy, hint: fixed ? t.environment : inUse ? t.active : undefined,
        run: () => { if (!fixed && !inUse) askRemove(entry) } }
      : null
  const about = official ? t.official : t.count(entry.models.length)
  return <SettingItem data-provider={entry.name} mark={providerMark(entry)}
    name={entry.label} sub={entry.engine === 'pi' ? t.byPi(about) : about} action={action} open={open} onOpenChange={setOpen}
    status={entry.configured === null ? null : entry.configured ? [t.configured, 'ok'] : [t.missing, 'off']}>
    {official
      ? !fixed && <TextField id="deepseek-key" type="password" label={t.key} hint={entry.configured && t.replace} disabled={busy} autoFocus={!entry.configured}
        onCommit={async key => { if (key && await save('key', { key })) setOpen(false) }} />
      : <dl className="model-facts"><dt>{t.modelList}</dt><dd>{entry.models.join('、') || '—'}</dd>{!entry.managed && <dd>{t.file}</dd>}</dl>}
    {entry.engine && <KeyEngine {...{ t, entry, pi, busy, save }} />}
  </SettingItem>
}

function AddProvider({ t, catalog, busy, error, save, close }) {
  const form = useRef(null)
  const [api, setApi] = useState(protocols[0].value)
  const [errors, setErrors] = useState({})
  async function submit(event) {
    event.preventDefault()
    const data = new FormData(form.current)
    const read = name => data.get(name).trim()
    const models = read('models').split(/[,，]/u).map(item => item.trim()).filter(Boolean)
    const next = {
      name: !/^[a-z][a-z0-9-]{0,47}$/u.test(read('name')) ? t.nameInvalid : catalog.entries.some(entry => entry.name === read('name')) ? t.nameTaken : '',
      url: isEndpoint(read('url')) ? '' : t.urlInvalid,
      models: !models.length ? t.required : new Set(models).size !== models.length ? t.duplicate : '',
      key: read('key') ? '' : t.required,
    }
    setErrors(next)
    const wrong = Object.keys(next).find(name => next[name])
    if (wrong) { form.current.elements.namedItem(wrong).focus(); return }
    if (await save('provider/add', { name: read('name'), url: read('url'), key: read('key'), api, models, revision: catalog.revision })) close()
  }
  const field = (name, hint, props) => <label className="model-field"><span>{t[name]}</span>
    <Input name={name} autoComplete="off" spellCheck={false} aria-invalid={Boolean(errors[name])} onChange={() => { if (errors[name]) setErrors({ ...errors, [name]: '' }) }} {...props} />
    {(errors[name] || hint) && <small role={errors[name] ? 'alert' : undefined} data-tone={errors[name] ? 'error' : undefined}>{errors[name] || hint}</small>}
  </label>
  return <Dialog open onOpenChange={open => { if (!open) close() }} title={t.addTitle} footer={<>
    <Button onClick={close}>{t.cancel}</Button>
    <Button variant="primary" type="submit" form="add-provider" busy={busy}>{t.add}</Button>
  </>}>
    <form id="add-provider" ref={form} className="model-form" onSubmit={submit} noValidate autoComplete="off">
      {error && <SettingAlert>{message(t, error)}</SettingAlert>}
      {field('name', t.nameHint, { placeholder: 'my-provider' })}
      {field('url', null, { placeholder: 'https://api.example.com/v1' })}
      <div className="model-field"><span>{t.api}</span><Select aria-label={t.api} value={api} options={protocols} onValueChange={setApi} align="start" /></div>
      {field('models', t.modelsHint, { placeholder: 'model-a, model-b' })}
      {field('key', null, { type: 'password', autoComplete: 'new-password', maxLength: 4096 })}
    </form>
  </Dialog>
}

const SwitchRow = ({ label, note, checked, busy, onCheckedChange }) => <SettingRow label={label} hint={note}>
  <Switch label={label} checked={checked} busy={busy} onChange={onCheckedChange} />
</SettingRow>
const ActionRow = ({ label, note, action }) => <SettingRow label={label} hint={note}><Button busy={action.busy} onClick={action.run}>{action.label}</Button></SettingRow>
const parts = { SourceRow: SettingItem, Meter, SwitchRow, ActionRow }

/** @returns {React.ReactElement} Model sources with credential writes delegated to the Host. */
export function Models({ lang, notify }) {
  const t = labels[lang]
  const { catalog, attempt, requestError: error } = useSyncExternalStore(account.subscribe, account.getSnapshot)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [saving, setSaving] = useState(false)
  const busy = saving || !!attempt
  // Sign-in polling repeats the same catalog; only a change of what can run asks the engines again.
  const version = catalog && !catalog.waiting ? JSON.stringify([catalog.revision, catalog.configured, catalog.status, catalog.chosen, catalog.entries.map(entry => entry.engine)]) : null
  const { view: defaults, failed, load: reloadDefaults } = useDefaultModel(version)
  async function save(method, payload) {
    setSaving(true)
    account.clearError()
    try { return Boolean(await account.update(method, payload)) }
    finally { setSaving(false) }
  }
  const programs = useRef({})
  const [pi, setPi] = useState()
  const call = useCallback(async (operation, payload) => {
    try {
      const value = await request(operation, payload)
      if (operation === 'partners/engines/codex/disconnect' || operation === 'partners/engines/codex/restore') void reloadDefaults()
      // These programs are also signed in, installed and updated on this page, which their rows learn by asking again.
      const program = programOf(operation)
      if (program) {
        const usable = value.state === 'connected' && JSON.stringify([value.account, value.names, value.ownConfig])
        if (programs.current[program] !== undefined && programs.current[program] !== usable) void reloadDefaults()
        programs.current[program] = usable
        if (program === 'pi') setPi(value.state === 'connected')
      }
      return value
    } catch (failure) {
      const program = programOf(operation)
      const reads = operation === 'partners/engines' || operation === 'partners/engines/' + program
      if (!reads) notify(t.engine)
      // These rows say it themselves, or keep what they showed.
      if (reads || program) throw Error(t.engine)
      return null
    }
  }, [notify, t, reloadDefaults])
  function remove() {
    const { name } = removing
    setRemoving(null)
    void (name === builtin ? save('key', { key: null }) : save('provider/remove', { name, revision: catalog.revision }))
  }
  const keys = catalog?.entries ?? []
  return <div className="model-preferences">
    {error && !adding && <SettingAlert action={<Button size="sm" variant="ghost" disabled={busy} onClick={() => { account.clearError(); account.refresh() }}>{t.retry}</Button>}>
      {message(t, error)}
    </SettingAlert>}
    {catalog && <DefaultModel {...{ t, view: defaults, failed, busy, save }} entries={keys} />}
    <SettingGroup title={t.accounts} hint={t.accountsHint} data-sources="accounts">
      <DeepSeekRow account={account} {...parts} />
      <VoraRow session={session} {...parts} />
    </SettingGroup>
    <SettingGroup title={t.keys} hint={t.keysHint} data-sources="keys"
      action={<Button id="add-provider-open" disabled={!catalog || busy} onClick={() => { account.clearError(); setAdding(true) }}><Icon name="plus" size={16} />{t.add}</Button>}>
      {keys.map(entry => <KeyRow key={entry.name} {...{ t, entry, catalog, pi, busy, save }} askRemove={setRemoving} />)}
    </SettingGroup>
    <SettingGroup title={t.engines} hint={t.enginesHint} data-sources="engines">
      <CodexSource {...parts} call={call} />
      <AntigravitySource {...parts} call={call} />
      <OpencodeSource {...parts} call={call} />
      <PiSource {...parts} call={call} />
    </SettingGroup>
    {adding && <AddProvider {...{ t, catalog, busy, error, save }} close={() => { account.clearError(); setAdding(false) }} />}
    {removing && <Dialog open onOpenChange={open => { if (!open) setRemoving(null) }} title={t.removeTitle(removing.label)}
      description={removing.name === builtin ? t.removeKey : t.removeProvider} footer={<>
        <Button onClick={() => setRemoving(null)}>{t.cancel}</Button>
        <Button variant="danger" onClick={remove}>{t.remove}</Button>
      </>} />}
  </div>
}
