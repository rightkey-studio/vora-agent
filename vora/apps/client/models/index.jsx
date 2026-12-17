/** Provider configuration and the existing Vora account and engine rows. */
import React, { useCallback, useState, useSyncExternalStore } from 'react'
import { DeepSeekRow, VoraRow, SourcesList } from 'vora-account:models'
import { CodexSource } from 'vora-account:codex'
import { session } from '../account/index.jsx'
import { Button, Input, Select } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { modelAccount } from './account.mjs'
import './models.css'

const labels = {
  zh: {
    title: '模型供应商', help: '填入各提供商的 API 密钥即可使用其模型。', add: '添加模型提供商', edit: '编辑', done: '完成',
    key: 'API 密钥', id: '提供商标识', url: '服务地址', api: 'API 协议', models: '模型标识，用逗号分隔', model: '默认模型',
    save: '保存', saved: '配置已保存', selected: '默认模型已更新', select: '设为默认', remove: '移除', removeKey: '移除密钥',
    configured: '已配置', missing: '未配置', cancel: '取消', confirm: '确认移除', read: '查看', retry: '重新读取',
    error: '操作失败，请检查模型设置后重试。', invalid: '请检查提供商标识、HTTPS 地址、模型标识和密钥格式。',
    conflict: '配置已更改，请重新读取后再保存。', active: '请先选择其他默认模型，再移除此提供商。',
    engine: '无法更新本机 Codex 状态，请重试。', source: '密钥来源', waiting: '等待授权完成',
  },
  en: {
    title: 'Model providers', help: 'Enter a provider’s API key to use its models.', add: 'Add model provider', edit: 'Edit', done: 'Done',
    key: 'API key', id: 'Provider ID', url: 'Service URL', api: 'API protocol', models: 'Model IDs separated by commas', model: 'Default model',
    save: 'Save', saved: 'Configuration saved', selected: 'Default model updated', select: 'Set as default', remove: 'Remove', removeKey: 'Remove key',
    configured: 'Configured', missing: 'Not configured', cancel: 'Cancel', confirm: 'Confirm removal', read: 'View', retry: 'Reload',
    error: 'Could not update settings. Check the configuration and try again.', invalid: 'Check the provider ID, HTTPS URL, model IDs and API key.',
    conflict: 'Configuration changed. Reload before saving.', active: 'Choose another default model before removing this provider.',
    engine: 'Could not update the local Codex status. Try again.', source: 'Key source', waiting: 'Waiting for authorization',
  },
}
const request = (operation, payload) => window.vora.request(operation, payload)
const add = Symbol('new provider')
const protocols = [
  { value: 'openai-completions', label: 'OpenAI Chat Completions' },
  { value: 'openai-responses', label: 'OpenAI Responses' },
  { value: 'anthropic-messages', label: 'Anthropic Messages' },
]

function ProviderForm({ t, catalog, entry, save, busy, close }) {
  const [api, setApi] = useState(protocols[0].value)
  const [confirm, setConfirm] = useState(false)
  const [model, setModel] = useState('')
  const builtin = entry?.name === 'deepseek-official'
  const current = entry && catalog.current?.provider === entry.name
  const canRemove = builtin ? catalog.configured && catalog.source !== 'environment' : entry?.managed
  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const key = form.elements.namedItem('key').value.trim()
    form.elements.namedItem('key').value = ''
    if (builtin) return save('key', { key })
    const data = new FormData(form)
    return save('provider/add', {
      name: data.get('name').trim(), url: data.get('url').trim(), key, api, revision: catalog.revision,
      models: data.get('models').split(/[,，]/u).map(item => item.trim()).filter(Boolean),
    })
  }
  function remove() {
    if (!confirm) return setConfirm(true)
    if (builtin) return save('key', { key: null })
    return save('provider/remove', { name: entry.name, revision: catalog.revision })
  }
  return <div className="model-editor">
    {(builtin || !entry) && <form onSubmit={submit} autoComplete="off">
      {!entry && <>
        <label>{t.id}<Input name="name" required pattern="[a-z][a-z0-9\-]{0,47}" placeholder="example" /></label>
        <label>{t.url}<Input name="url" type="url" required placeholder="https://api.example.com/v1" /></label>
        <label>{t.api}<Select aria-label={t.api} value={api} options={protocols} onValueChange={setApi} /></label>
        <label>{t.models}<Input name="models" required placeholder="model-a, model-b" /></label>
      </>}
      <label>{t.key}<Input name="key" type="password" autoComplete="new-password" required maxLength={4096} /></label>
      {builtin && catalog.source && <small>{t.source} · {catalog.source}</small>}
      <div>
        <Button size="sm" onClick={close} disabled={busy}>{t.cancel}</Button>
        <Button size="sm" type="submit" variant="primary" busy={busy}>{t.save}</Button>
      </div>
    </form>}
    {entry && <div>
      <label>{t.model}
        {entry.models.length
          ? <Select aria-label={t.model} placeholder={current ? catalog.current.model : t.model} value={model}
            onValueChange={setModel} options={entry.models.map(value => ({ value, label: value }))} />
          : <Input value={model} placeholder={current ? catalog.current.model : ''} onChange={event => setModel(event.target.value)} />}
      </label>
      <Button size="sm" busy={busy} disabled={!model.trim() || (current && catalog.current.model === model.trim())}
        onClick={() => save('model/select', { provider: entry.name, model: model.trim() })}>{t.select}</Button>
    </div>}
    {canRemove && <div>
      {confirm && <Button size="sm" onClick={() => setConfirm(false)}>{t.cancel}</Button>}
      {current && !builtin && <small>{t.active}</small>}
      <Button variant="danger" size="sm" disabled={current && !builtin} busy={busy} onClick={remove}>
        {confirm ? t.confirm : builtin ? t.removeKey : t.remove}
      </Button>
    </div>}
  </div>
}

const AccountModel = React.createContext(null)

function DeepSeekSource({ children, ...props }) {
  const { Row, form } = React.useContext(AccountModel)
  return <Row {...props}>{children && <>{children}{form}</>}</Row>
}

/** @returns {React.ReactElement} Model sources with credential writes delegated to the Host. */
export function Models({ lang, notify }) {
  const t = labels[lang]
  const [error, setError] = useState('')
  const [account] = useState(() => modelAccount({ request, failed: code => setError(code || 'failed') }))
  const { catalog, attempt } = useSyncExternalStore(account.subscribe, account.getSnapshot)
  const [editor, setEditor] = useState(null)
  const [saving, setSaving] = useState(false)
  const busy = saving || !!attempt
  function edit(name) { setEditor(name); setError('') }
  async function save(method, payload) {
    setSaving(true)
    setError('')
    try {
      if (await account.update(method, payload)) {
        edit(null)
        notify(method === 'model/select' ? t.selected : t.saved)
      }
    } finally { setSaving(false) }
  }
  const call = useCallback(async (operation, payload) => {
    try { return await request(operation, payload) }
    catch (failure) {
      if (operation === 'partners/engines') throw Error(t.engine)
      notify(t.engine)
      return null
    }
  }, [notify, t])
  const entries = catalog?.entries ?? []
  const accountProvider = entries.find(entry => entry.name === 'deepseek-account')
  const accountModel = accountProvider && <ProviderForm {...{ t, catalog, save, busy }} entry={accountProvider} />
  return <section className="model-preferences">
    <h2>{t.title}</h2>
    <p>{t.help}</p>
    {error && <div role="alert">
      {error === 'conflict' ? t.conflict : error === 'invalid-argument' ? t.invalid : t.error}
      <Button size="sm" disabled={busy} onClick={() => { edit(null); account.refresh() }}>{t.retry}</Button>
    </div>}
    {entries.filter(entry => entry !== accountProvider).map(entry => {
      const open = editor === entry.name
      return <div key={entry.name} className="model-provider">
        <header><span>{entry.label}</span>
          {entry.configured != null && <i role="img" aria-label={entry.configured ? t.configured : t.missing} data-ready={entry.configured} />}
          <Button size="sm" aria-expanded={open} disabled={busy} onClick={() => edit(open ? null : entry.name)}>
            {open ? t.done : entry.managed || entry.name === 'deepseek-official' ? t.edit : t.read}
          </Button>
        </header>
        {open && <ProviderForm {...{ t, catalog, entry, save, busy }} close={() => edit(null)} />}
      </div>
    })}
    {editor === add ? <div className="model-provider">
      <ProviderForm {...{ t, catalog, save, busy }} close={() => edit(null)} />
    </div> : <Button className="model-add" variant="ghost" disabled={!catalog || busy} onClick={() => edit(add)}>
      <Icon name="plus" size={16} />{t.add}
    </Button>}
    <SourcesList renderSlot={(_, ui) => <>
      <AccountModel.Provider value={{ Row: ui.SourceRow, form: accountModel }}>
        <DeepSeekRow account={account} SourceRow={DeepSeekSource} />
      </AccountModel.Provider>
      <CodexSource {...ui} call={call} />
      <VoraRow {...ui} session={session} />
    </>} />
  </section>
}
