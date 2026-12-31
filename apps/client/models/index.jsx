/**
 * 模型引擎: the default model, then the engines, each with its account, quota and models in its own row, then the keys and
 * credits that DeepSeek Harness or Pi runs.
 */
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { VoraRow } from 'vora-account:models'
import { modelSession as account, session } from '../account/index.jsx'
import { Button, Dialog, Input, Select } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem, SettingRow } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { ModelLogo } from '../../../packages/partners/ui/icons.js'
import { ENGINES, isReading, isStuck } from '../setup/engines.mjs'
import { labels as setupLabels } from '../setup/labels.mjs'
import { engineSetup as setup } from '../setup/session.mjs'
import { KeyField } from '../keys/KeyField.jsx'
import { KeyEntry } from '../keys/KeyEntry.jsx'
import { EngineRows } from './EngineRows.jsx'
import { ModelList, ModelSources } from './ModelList.jsx'
import './models.css'

const labels = {
  zh: {
    model: '默认模型', modelHint: '新对话沿用上次选的模型，没选过时用它', modelFrom: name => `新对话沿用上次选的模型，没选过时用它，来自${/^[a-z]/iu.test(name) ? ' ' : ''}${name}`, choose: '选择模型', noModel: '暂无可用模型',
    thisModel: '这个模型', modelAway: (name, now) => `${name}${/[a-z0-9]$/iu.test(name) ? ' ' : ''}现在不可用，${now ? `先用 ${now}` : '请换一个模型'}`, modelFailed: '没有读到可用的模型',
    noEngine: '连接下面任意一个引擎后可选',
    engines: '引擎', keys: '密钥与积分', keysHint: '由 DeepSeek Harness 或 Pi 运行，更换只影响新对话', add: '添加',
    runBy: name => `${name} 由谁运行`, byDsh: '由 DeepSeek Harness 运行', byPi: '由 Pi 运行', byPiMissing: '由 Pi 运行（未安装）', piAway: '先安装 Pi，或换一个引擎', away: '不可用',
    sources: { 'deepseek-account': 'DeepSeek 账号', 'deepseek-official': 'DeepSeek API', codex: 'ChatGPT', antigravity: 'Antigravity CLI' },
    key: 'API 密钥', keyTitle: 'DeepSeek API 密钥', keyAbout: '费用由 DeepSeek 从你的账户里扣，密钥只保存在这台电脑上。', replace: '更换', official: '官方 API', fill: '填写', remove: '移除',
    environment: '来自环境变量，请在环境变量中修改', file: text => `${text}，由配置文件管理`, count: n => `${n} 个模型`,
    missing: '未填写', removeRow: '移除密钥', removeHint: '从本机删除，之后需要重新填写', starFailed: '没有保存收藏，请重试', cancel: '取消', retry: '重新读取',
    removeTitle: name => `移除 ${name}`, removeKey: '密钥会从本机删除，之后需要重新填写。', removeProvider: '提供商和它的密钥会从本机删除，之后需要重新添加。',
    active: '它是当前的默认模型来源，请先选择其他默认模型',
    addTitle: '添加提供商', name: '名称', nameHint: '小写字母开头，可用数字和短横线', url: '服务地址', api: 'API 协议', models: '模型', modelsHint: '多个模型用逗号分隔',
    nameInvalid: '请用小写字母开头，只含小写字母、数字和短横线，最多 48 个字符', nameTaken: '已有同名的提供商', urlInvalid: '请输入 https 开头的完整地址，不带参数', required: '不能为空', duplicate: '模型不能重复',
    added: '已添加', error: '操作失败，请重试', invalid: '填写的内容未通过检查，请核对后重试', conflict: '配置已在别处更改，请重新读取',
  },
  en: {
    model: 'Default model', modelHint: 'New chats keep the model you last chose, or use this one', modelFrom: name => `New chats keep the model you last chose, or use this one from ${name}`, choose: 'Choose a model', noModel: 'No models available',
    thisModel: 'This model', modelAway: (name, now) => now ? `${name} is unavailable. Using ${now} for now` : `${name} is unavailable. Choose another model`, modelFailed: 'The available models could not be read',
    noEngine: 'Connect any engine below to choose one',
    engines: 'Engines', keys: 'Keys and credits', keysHint: 'Run by DeepSeek Harness or Pi. A change applies to new chats', add: 'Add',
    runBy: name => `Engine for ${name}`, byDsh: 'Run by DeepSeek Harness', byPi: 'Run by Pi', byPiMissing: 'Run by Pi (not installed)', piAway: 'Install Pi or choose another engine', away: 'Unavailable',
    sources: { 'deepseek-account': 'DeepSeek account', 'deepseek-official': 'DeepSeek API', codex: 'ChatGPT', antigravity: 'Antigravity CLI' },
    key: 'API key', keyTitle: 'DeepSeek API key', keyAbout: 'DeepSeek charges your own account, and the key stays on this computer.', replace: 'Replace', official: 'Official API', fill: 'Add key', remove: 'Remove',
    environment: 'Comes from an environment variable. Change it there', file: text => `${text}, managed by the configuration file`, count: n => n === 1 ? '1 model' : `${n} models`,
    missing: 'No key', removeRow: 'Remove key', removeHint: 'Deleted from this computer. You will need to enter it again', starFailed: 'The star was not saved. Try again', cancel: 'Cancel', retry: 'Reload',
    removeTitle: name => `Remove ${name}`, removeKey: 'The key is deleted from this computer. You will need to enter it again.', removeProvider: 'The provider and its key are deleted from this computer. You will need to add them again.',
    active: 'It provides the current default model. Choose another default first',
    addTitle: 'Add provider', name: 'Name', nameHint: 'Starts with a lowercase letter. Digits and hyphens are allowed', url: 'Service URL', api: 'API protocol', models: 'Models', modelsHint: 'Separate several models with commas',
    nameInvalid: 'Start with a lowercase letter and use only lowercase letters, digits and hyphens, up to 48 characters', nameTaken: 'A provider with this name exists', urlInvalid: 'Enter a full https address without parameters', required: 'Required', duplicate: 'Models must be different',
    added: 'Added', error: 'Something went wrong. Try again', invalid: 'Some values were rejected. Check them and try again', conflict: 'Settings changed elsewhere. Reload them',
  },
}
const request = (operation, payload) => window.vora.request(operation, payload)
const builtin = 'deepseek-official'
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

/** @param {object} props `view` and `failed` come from `preferences/default-model`, `entries` are the user's keys. `words` replaces sentences that point to this page. */
export function DefaultModel({ lang, view, failed, entries, busy, save, words }) {
  const t = { ...labels[lang], ...words }
  const { chosen = null, current = null, sources = [] } = view ?? {}
  // The user's API keys run on DeepSeek Harness or Pi: any other engine may have a provider of the same ID.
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
  return <SettingRow label={t.model} hint={shown ? t.modelFrom(label(shown.engine, shown.provider, sourceOf(shown)?.name)) : view && !groups.length ? t.noEngine : t.modelHint} error={error}>
    <Select id="default-model" aria-label={t.model} value={shown ? modelKey(shown) : ''} options={groups} disabled={busy || !groups.length}
      placeholder={groups.length || !view ? t.choose : t.noModel}
      onValueChange={choice => {
        const [engine, provider, model] = JSON.parse(choice)
        if (!shown || choice !== modelKey(shown)) return save('model/select', { engine, provider, model })
      }} />
  </SettingRow>
}

/** The default model of the settings. It says that the models are being read instead of asking for an engine that is already there; a choice of the user's stays in view meanwhile. */
function TopModel({ engines: view, ...props }) {
  const { modelHint, modelFailed } = setupLabels[props.lang].model, { defaults, failed } = view
  const looking = ENGINES.some(([id]) => !view.engines[id]) && !defaults?.current || isReading(view)
  if (looking && !defaults?.chosen) return <DefaultModel {...props} view={null} words={{ modelHint }} />
  return isStuck(view) ? <DefaultModel {...props} view={defaults} failed words={{ modelFailed }} /> : <DefaultModel {...props} view={defaults} failed={failed} />
}

const engineOf = entry => entry.engine ?? 'dsh'
const providerMark = entry => ModelLogo({ provider: entry.name, name: entry.label }) ?? <span className="vora-source-glyph">{entry.label[0].toUpperCase()}</span>

// `pi` says whether Pi can run any key: undefined until its row has asked.
function KeyRow({ t, entry, catalog, sources, pi, busy, save, askKey, askRemove }) {
  const [open, setOpen] = useState(false)
  const official = entry.name === builtin
  const fixed = official && catalog.source === 'environment'
  const inUse = !official && catalog.chosen?.engine === engineOf(entry) && catalog.chosen.provider === entry.name
  const away = entry.engine === 'pi' && pi === false
  const listed = entry.configured === false ? [] : sources.filter(source => source.engine === engineOf(entry) && source.id === entry.name)
  const about = official ? t.official : t.count(listed[0]?.models.length ?? entry.models.length)
  const action = entry.configured === false
    ? official ? { label: t.fill, disabled: busy, run: askKey } : null
    : entry.engine && <Select aria-label={t.runBy(entry.label)} value={entry.engine} disabled={busy}
      options={[{ value: 'dsh', label: t.byDsh }, { value: 'pi', label: pi === false ? t.byPiMissing : t.byPi, disabled: !pi }]}
      onValueChange={engine => { if (engine !== entry.engine) return save('provider/engine', { name: entry.name, engine }) }} />
  const details = [
    official && entry.configured && <SettingRow key="key" label={t.key} hint={fixed && t.environment}>
      {!fixed && <Button id="deepseek-key-replace" disabled={busy} onClick={askKey}>{t.replace}</Button>}</SettingRow>,
    listed.length > 0 && <ModelList key="models" sources={listed} />,
    (official ? entry.configured && !fixed : entry.managed) && <SettingRow key="remove" label={t.removeRow} hint={inUse ? t.active : t.removeHint}>
      <Button disabled={busy || inUse} onClick={() => askRemove(entry)}>{t.remove}</Button>
    </SettingRow>,
  ].filter(Boolean)
  return <SettingItem data-provider={entry.name} mark={providerMark(entry)} name={entry.label} open={open} onOpenChange={setOpen}
    sub={away ? t.piAway : official || entry.managed ? about : t.file(about)} action={action}
    status={away ? [t.away, 'warn'] : entry.configured === false ? [t.missing, 'off'] : null}>
    {details.length > 0 ? details : null}
  </SettingItem>
}

function AddProvider({ t, lang, catalog, busy, error, save, notify, close }) {
  const form = useRef(null)
  const [api, setApi] = useState(protocols[0].value), [key, setKey] = useState('')
  const [errors, setErrors] = useState({}), [touched, setTouched] = useState(false)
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
    if (await save('provider/add', { name: read('name'), url: read('url'), key: read('key'), api, models, revision: catalog.revision })) { close(); notify(t.added) }
  }
  const field = (name, hint, { as: Kind = Input, ...props }) => <label className="model-field"><span>{t[name]}</span>
    <Kind name={name} autoComplete="off" spellCheck={false} aria-invalid={Boolean(errors[name])} onChange={() => { if (errors[name]) setErrors({ ...errors, [name]: '' }) }} {...props} />
    {(errors[name] || hint) && <small role={errors[name] ? 'alert' : undefined} data-tone={errors[name] ? 'error' : undefined}>{errors[name] || hint}</small>}
  </label>
  return <Dialog open dirty={touched && !busy} onOpenChange={open => { if (!open) close() }} title={t.addTitle} footer={<>
    <Button onClick={close}>{t.cancel}</Button>
    <Button variant="primary" type="submit" form="add-provider" busy={busy}>{t.add}</Button>
  </>}>
    <form id="add-provider" ref={form} className="model-form" onInput={() => setTouched(true)} onSubmit={submit} noValidate autoComplete="off">
      {error && <SettingAlert>{message(t, error)}</SettingAlert>}
      {field('name', t.nameHint, { placeholder: 'my-provider' })}
      {field('url', null, { placeholder: 'https://api.example.com/v1' })}
      <div className="model-field"><span>{t.api}</span><Select aria-label={t.api} value={api} options={protocols} onValueChange={setApi} align="start" /></div>
      {field('models', t.modelsHint, { placeholder: 'model-a, model-b' })}
      {field('key', null, { as: KeyField, lang, autoComplete: 'new-password', maxLength: 4096, value: key, onChange: event => { setKey(event.target.value); if (errors.key) setErrors({ ...errors, key: '' }) } })}
    </form>
  </Dialog>
}

/** @param {object} props Shared locale and notifications; `onPluginsChange` lets the shell read its pages again. Credential writes are the Host's. */
export function Models({ lang, notify, onPluginsChange }) {
  const t = labels[lang]
  const { catalog, attempt, requestError: error } = useSyncExternalStore(account.subscribe, account.getSnapshot)
  const [adding, setAdding] = useState(false)
  const [keying, setKeying] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [saving, setSaving] = useState(false)
  const busy = saving || !!attempt
  // Sign-in polling repeats the same catalog; only a change of what can run asks the engines again.
  const version = catalog && !catalog.waiting ? JSON.stringify([catalog.revision, catalog.configured, catalog.status, catalog.chosen, catalog.entries.map(entry => entry.engine)]) : null
  const engines = useSyncExternalStore(setup.subscribe, setup.getSnapshot), { defaults } = engines
  // The engines, the account and the keys are read and followed as long as the page is open; it opens with what was known last.
  useEffect(() => setup.watch(), [])
  useEffect(() => { if (version !== null) void setup.readDefaults() }, [version])
  async function save(method, payload) {
    setSaving(true)
    account.clearError()
    try { return Boolean(await account.update(method, payload)) }
    finally { setSaving(false) }
  }
  // Unknown until Pi has answered.
  const pi = engines.engines.pi && engines.engines.pi.state !== 'unread' ? engines.engines.pi.state === 'connected' : undefined
  function remove() {
    const { name } = removing
    setRemoving(null)
    void (name === builtin ? save('key', { key: null }) : save('provider/remove', { name, revision: catalog.revision }))
  }
  const keys = catalog?.entries ?? []
  const listed = useMemo(() => ({
    lang, busy, sources: defaults?.sources ?? [], favorites: defaults?.favorites ?? [], shown: defaults?.chosen ?? defaults?.current ?? null,
    choose: route => { void save('model/select', route) }, star: (route, on) => setup.star(route, on).catch(() => notify(t.starFailed)),
  }), [lang, busy, defaults, notify])
  return <ModelSources.Provider value={listed}><div className="model-preferences">
    {error && !adding && !keying && <SettingAlert action={<Button size="sm" variant="ghost" disabled={busy} onClick={() => { account.clearError(); account.refresh() }}>{t.retry}</Button>}>
      {message(t, error)}
    </SettingAlert>}
    {catalog && <TopModel {...{ lang, engines, busy, save }} entries={keys} />}
    <SettingGroup title={t.engines} data-sources="engines">
      <EngineRows {...{ view: engines, lang, notify, busy, onPluginsChange, keys }} />
    </SettingGroup>
    <SettingGroup title={t.keys} hint={t.keysHint} data-sources="keys"
      action={<Button id="add-provider-open" disabled={!catalog || busy} onClick={() => { account.clearError(); setAdding(true) }}><Icon name="plus" size={16} />{t.add}</Button>}>
      {keys.map(entry => <KeyRow key={entry.name} {...{ t, entry, catalog, pi, busy, save }} sources={listed.sources} askKey={() => { account.clearError(); setKeying(true) }} askRemove={setRemoving} />)}
      <VoraRow session={session} SourceRow={SettingItem} />
    </SettingGroup>
    {adding && <AddProvider {...{ t, lang, catalog, busy, error, save, notify }} close={() => { account.clearError(); setAdding(false) }} />}
    {keying && <KeyEntry {...{ lang }} title={t.keyTitle} about={t.keyAbout} close={() => { account.clearError(); setKeying(false) }}
      onSave={async key => { if (!await save('key', { key })) throw Error(message(t, account.getSnapshot().requestError)) }} />}
    {removing && <Dialog open onOpenChange={open => { if (!open) setRemoving(null) }} title={t.removeTitle(removing.label)}
      description={removing.name === builtin ? t.removeKey : t.removeProvider} footer={<>
        <Button onClick={() => setRemoving(null)}>{t.cancel}</Button>
        <Button variant="danger" onClick={remove}>{t.remove}</Button>
      </>} />}
  </div></ModelSources.Provider>
}
