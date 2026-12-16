/** Vora-owned controls for the active Profile's execution settings. */
import React, { useEffect, useState } from 'react'
import { Button, Input, Select } from '../../../packages/ui/index.jsx'
import { ApiError } from '../../../packages/client-api/index.mjs'

const request = (method, data = {}) => window.vora.request('execution/' + method, data)
const option = (value, label = value) => ({ value, label })
const text = {
  permission: ['权限', 'Permissions'],
  permissionHint: ['选择原生会话的默认权限。伙伴和任务沿用各自的审批模式。', 'Default for new native sessions. Partners and tasks use their own approval modes.'],
  'read-only': ['只读', 'Read only'], 'workspace-write': ['工作区内修改', 'Workspace write'],
  'danger-full-access': ['完全访问', 'Full access'],
  log: ['在使用官方模型 API 时上传 Session Log', 'Upload session logs when using the official model API'],
  logHint: ['帮助改进 DeepSeek 模型与产品。下次符合条件的请求生效。', 'Help improve DeepSeek. Applies to the next eligible request.'],
  loop: ['Agent 循环', 'Agent loop'], parallel: ['并行工具调用数', 'Parallel tool calls'],
  parallelHint: ['限制同一步内的并行调用。从下一次工具派发起生效。', 'Maximum per step, applied on the next tool dispatch.'],
  child: ['子智能体', 'Subagents'],
  depth: ['最大递归深度', 'Maximum depth'], depthHint: ['设置为 0 可停用子智能体。下一次委派生效。', 'Set to 0 to disable delegation. Applies on the next delegation.'],
  capacity: ['最多同时运行的子智能体数量', 'Maximum active subagents'],
  capacityHint: ['调整后续委派的容量，已运行的任务继续执行。', 'Controls admission of new subagents. Active tasks continue.'],
  selection: ['允许选择子智能体模型', 'Allow subagent model selection'],
  selectionHint: ['适用于新会话。关闭后保留已选模型。', 'Applies to new sessions. Switching off keeps saved choices.'],
  provider: ['模型供应商', 'Model provider'], models: ['选择模型', 'Choose a model'], load: ['加载模型', 'Load models'],
  required: ['请至少选择一个模型', 'Choose at least one model'],
  remove: ['移除', 'Remove'], web: ['网页搜索与获取', 'Web search and fetch'],
  search: ['网页搜索提供方', 'Search provider'], fetch: ['网页获取提供方', 'Fetch provider'],
  auto: ['自动选择', 'Automatic'], account: ['已登录账号', 'Signed-in account'], 'api-key': ['API Key', 'API key'],
  'deepseek-search-api': ['DeepSeek Search API', 'DeepSeek Search API'],
  'deepseek-fetch-api': ['DeepSeek Fetch API', 'DeepSeek Fetch API'],
  'deepseek-official': ['DeepSeek 服务端搜索', 'DeepSeek server search'], http: ['本机直接获取', 'Direct HTTP'],
  next: ['下次请求生效', 'Applies to the next request'],
  count: ['每次搜索结果数', 'Results per search'], maxUses: ['单次请求最多搜索次数', 'Maximum searches per request'],
  searchBilling: ['搜索计费方式', 'Search billing'], fetchBilling: ['获取计费方式', 'Fetch billing'],
  locked: ['配置文件指定了服务或凭据，计费方式由该配置决定。', 'The profile controls the endpoint or credential and overrides billing.'],
  configured: ['已配置密钥', 'Key configured'], empty: ['未配置密钥', 'No key configured'],
  shell: ['Shell', 'Shell'], timeoutMs: ['命令超时（毫秒）', 'Command timeout (ms)'],
  maxOutputBytes: ['单流输出上限（字节）', 'Output limit per stream (bytes)'],
  timeoutHint: ['下次执行命令生效。超时上限为', 'Applies to the next command. Maximum timeout'],
  spill: ['超出部分转存到临时文件。下次执行命令生效。', 'Excess output goes to a temporary file. Applies on the next command.'],
  saved: ['设置已保存', 'Settings saved'], save: ['保存', 'Save'], reset: ['恢复默认', 'Reset'],
  reload: ['重新加载', 'Reload'], loading: ['正在读取设置…', 'Loading settings…'],
  failed: ['无法保存设置，请检查输入并重试', 'Could not save settings. Check the values and try again.'],
  conflict: ['配置已变更。请重新加载后再编辑。', 'Settings changed. Reload before editing.'],
  unavailable: ['无法读取设置', 'Settings unavailable'], readonly: ['配置只读', 'Read-only settings'],
}

function Row({ label, hint, children }) {
  return <div className="pref-row"><span style={{ whiteSpace: 'normal', paddingBlock: 12 }}>{label}
    {hint && <small style={{ display: 'block', marginTop: 6, color: 'var(--vora-faint)', fontSize: 12, lineHeight: '18px' }}>{hint}</small>}
  </span><div>{children}</div></div>
}

function Toggle({ id, label, value, change, disabled }) {
  return <Button id={id} role="switch" className="pref-switch" aria-label={label} aria-checked={value}
    disabled={disabled} onClick={() => change(!value)}><span /></Button>
}

/** One revision per editor. Unrelated saves must not rebase an existing draft. */
function Editor({ ns, document, save, t, disabled, children }) {
  const [draft, setDraft] = useState(null)
  const base = draft?.document ?? document
  const patch = draft?.patch ?? {}
  const edit = (field, value) => setDraft({ document: base, patch: { ...patch, [field]: value } })
  const get = key => Object.hasOwn(patch, key) ? patch[key] ?? base.base[key] : base.value[key]
  const number = (field, label, hint, min = 1, max) => <Row label={label} hint={hint}>
    <Input id={ns + '-' + field} aria-label={label} type="number" min={min} max={max} step="1" disabled={disabled}
      style={{ width: 112 }} value={patch[field] === null ? '' : get(field) ?? ''} placeholder={String(base.base[field] ?? '')}
      onChange={event => edit(field, event.target.value === '' ? null : event.target.valueAsNumber)} />
  </Row>
  const reset = Object.fromEntries([...new Set([...base.overridden, ...Object.keys(patch)])].map(key => [key, null]))
  return <form onSubmit={async event => {
    event.preventDefault()
    if (draft && await save(ns, base.revision, patch)) setDraft(null)
  }}>
    {children({ get, edit, number })}
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingBlock: 10 }}>
      <Button size="sm" variant="ghost" disabled={disabled || !Object.keys(reset).length}
        onClick={() => setDraft({ document: base, patch: reset })}>{t('reset')}</Button>
      <Button size="sm" id={ns + '-save'} type="submit" disabled={disabled || !draft}>{t('save')}</Button>
    </div>
  </form>
}

function Models({ t, disabled, get, edit, providers, notify }) {
  const [provider, choose] = useState(providers[0] ?? '')
  const [models, setModels] = useState([])
  const [busy, setBusy] = useState(false)
  const selected = get('allowedModels')
  const key = row => JSON.stringify([row.provider, row.model])
  const remaining = models.filter(model => !selected.some(row => row.provider === provider && row.model === model))
  return <>
    <Row label={t('selection')} hint={t('selectionHint')}>
      <Toggle id="execution-model-selection" label={t('selection')} value={get('enabled')} change={v => edit('enabled', v)} disabled={disabled} />
    </Row>
    <Row label={t('provider')}>
      <Select aria-label={t('provider')} value={provider} disabled={disabled || busy || !providers.length}
        options={providers.map(id => option(id))} onValueChange={id => { choose(id); setModels([]) }} />
      <Button size="sm" busy={busy} disabled={!provider || disabled} onClick={async () => {
        setBusy(true)
        try { setModels(await request('models', { provider })) }
        catch (error) { notify(t('unavailable')) }
        finally { setBusy(false) }
      }}>{t('load')}</Button>
    </Row>
    {!!remaining.length && <Row label={t('models')}>
      <Select aria-label={t('models')} value="" placeholder={t('models')} options={remaining.map(id => option(id))}
        disabled={disabled} onValueChange={model => edit('allowedModels', [...selected, { provider, model }])} />
    </Row>}
    {selected.map(row => <Row key={key(row)} label={row.model} hint={row.provider}>
      <Button disabled={disabled} onClick={() => edit('allowedModels', selected.filter(item => key(item) !== key(row)))}>{t('remove')}</Button>
    </Row>)}
    {get('enabled') && !selected.length && <p role="alert">{t('required')}</p>}
  </>
}

/**
 * @param {object} props The shell places permission and upload in General, and execution editors under Plugins.
 * @returns {React.ReactNode} Settings for loaded Profile services only.
 */
export function ExecutionSettings({ lang, notify, section = 'all' }) {
  const t = key => text[key]?.[lang === 'en' ? 1 : 0] ?? key
  const [data, set] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [secret, setSecret] = useState('')
  const [revision, reload] = useState(0)
  useEffect(() => {
    let active = true
    request('get').then(value => { if (active) set(value) }, () => { if (active) setError('unavailable') })
    return () => { active = false }
  }, [revision])
  async function write(method, args) {
    setBusy(true)
    setError('')
    try {
      const accepted = await request(method, args)
      set(accepted)
      notify(t('saved'))
      return true
    } catch (failure) {
      setError(failure?.code === 'conflict' ? 'conflict' : 'failed')
      notify(lang === 'en' ? t(failure?.code === 'conflict' ? 'conflict' : 'failed') : new ApiError(failure?.code).message)
      return false
    } finally { setBusy(false) }
  }
  const save = (ns, revision, patch) => write('save', { ns, revision, patch })
  const warning = error && <Row label={<span role="alert">{t(error)}</span>}>
    <Button disabled={busy} onClick={() => { set(null); setError(''); setSecret(''); reload(value => value + 1) }}>{t('reload')}</Button>
  </Row>
  if (!data) return warning || <Row label={t('loading')} />
  const disabled = busy || !data.writable
  const { sections } = data
  const permission = sections.permission
  const log = sections['session-log-deepseek']
  const legacy = sections['web-search-deepseek']
  const shell = sections['pwsh-sandbox'] ? 'pwsh-sandbox' : 'bash-sandbox'
  const show = id => section === 'all' || section === id
  const editor = (ns, children) => sections[ns] && <Editor ns={ns} document={sections[ns]} disabled={disabled} save={save} t={t}>
    {children}
  </Editor>
  const menu = (id, label, value, choices, set, hint, locked = false) => <Row label={t(label)} hint={hint}>
    <Select id={'execution-' + id} aria-label={t(label)} disabled={disabled || locked} value={value}
      options={choices.map(item => option(item, t(item)))} onValueChange={set} />
  </Row>
  async function storeSecret(key) {
    if (await write('credential', { revision: legacy.revision, key })) setSecret('')
  }
  return <>
    {warning}
    {!data.writable && <p>{t('readonly')}</p>}
    {show('permission') && permission && <Row label={t('permission')} hint={t('permissionHint')}>
      <Select id="execution-permission" aria-label={t('permission')} disabled={disabled} value={permission.value.defaultPreset}
        options={data.permissions.map(({ value, label }) => option(value, text[value] ? t(value) : label))}
        onValueChange={defaultPreset => save('permission', permission.revision, { defaultPreset })} />
    </Row>}
    {show('log') && log && <Row label={t('log')} hint={t('logHint')}>
      <Toggle id="execution-log" label={t('log')} value={log.value.enabled} disabled={disabled}
        change={enabled => save('session-log-deepseek', log.revision, { enabled })} />
    </Row>}
    {show('plugins') && <>
      {sections['agent-loop'] && <h3>{t('loop')}</h3>}
      {editor('agent-loop', ({ number }) => number('maxParallelToolCalls', t('parallel'), t('parallelHint')))}
      {(sections.subagent || sections['subagent-model-selection-settings']) && <h3>{t('child')}</h3>}
      {editor('subagent', ({ number }) => <>
        {number('maxDepth', t('depth'), t('depthHint'), 0)}
        {number('maxActiveSubagents', t('capacity'), t('capacityHint'))}
      </>)}
      {editor('subagent-model-selection-settings', fields => <Models {...fields} t={t} disabled={disabled} providers={data.providers} notify={notify} />)}
      {sections.web && <h3>{t('web')}</h3>}
      {editor('web', ({ get, edit }) => <>
        {['search', 'fetch'].map(id => {
          const key = id + 'Provider'
          const selected = get(key) ?? 'auto'
          const options = [...new Set([...(sections.web.base[key] === undefined ? ['auto'] : []), ...data[id], selected])]
          return <React.Fragment key={id}>{menu(id, id, selected, options,
            value => edit(key, value === 'auto' ? null : value), t('next'))}</React.Fragment>
        })}
      </>)}
      {editor('web-deepseek-api', ({ get, edit, number }) => <>
        {number('count', t('count'), '1–50', 1, 50)}
        {['search', 'fetch'].map(id => {
          const field = id + 'Billing'
          const locked = data.billingLocked.includes(id)
          return <React.Fragment key={field}>{menu(field, field, get(field), ['auto', 'account', 'api-key'],
            value => edit(field, value), t(locked ? 'locked' : 'next'), locked)}</React.Fragment>
        })}
      </>)}
      {legacy && <h4>{t('deepseek-official')}</h4>}
      {editor('web-search-deepseek', ({ get, edit, number }) => <>
        {number('maxUses', t('maxUses'), t('next'))}
        <Row label="Base URL" hint={lang === 'en' ? 'Only use an endpoint you trust with your key.' : '请填写可信地址。服务会向该地址发送请求凭据。'}>
          <Input id="execution-search-base" aria-label="Base URL" type="url" value={get('baseURL') ?? ''}
            disabled={disabled} onChange={event => edit('baseURL', event.target.value || null)} />
        </Row>
      </>)}
      {legacy && <Row label={t('api-key')} hint={t(data.credential.configured ? 'configured' : 'empty')}>
        <Input type="password" autoComplete="new-password" id="execution-search-key" aria-label={t('api-key')}
          value={secret} onChange={event => setSecret(event.target.value)} disabled={disabled || !data.credential.writable} />
        <Button size="sm" disabled={disabled || !secret.trim() || !data.credential.writable} onClick={() => storeSecret(secret)}>{t('save')}</Button>
        {data.credential.configured && <Button size="sm" disabled={disabled || !data.credential.writable} onClick={() => storeSecret(null)}>{t('remove')}</Button>}
      </Row>}
      {sections[shell] && <h3>{t('shell')}</h3>}
      {editor(shell, ({ number }) => <>
        {number('timeoutMs', t('timeoutMs'), t('timeoutHint') + ' ' + data.maxTimeoutMs + ' ms')}
        {number('maxOutputBytes', t('maxOutputBytes'), t('spill'))}
      </>)}
    </>}
  </>
}
