/** Vora-owned controls for the active Profile's execution settings. Every change is saved as it is made. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Select } from '../../../packages/ui/index.jsx'
import { NumberField, SettingAlert, SettingGroup, SettingRow, Switch, TextField } from '../../../packages/ui/settings.jsx'

const request = (method, data = {}) => window.vora.request('execution/' + method, data)
const option = (value, label = value) => ({ value, label })
const text = {
  permission: ['权限', 'Permissions'],
  permissionHint: ['原生会话的默认权限，伙伴和任务沿用各自的审批模式', 'Default for new native sessions. Partners and tasks use their own approval modes'],
  'read-only': ['只读', 'Read only'], 'workspace-write': ['工作区内修改', 'Workspace write'],
  'danger-full-access': ['完全访问', 'Full access'],
  log: ['上传会话日志', 'Upload session logs'],
  logHint: ['使用 DeepSeek 官方 API 时上传，帮助改进模型与产品', 'Sent when using the official DeepSeek API, to help improve its models and products'],
  loop: ['Agent 循环', 'Agent loop'], parallel: ['并行工具调用数', 'Parallel tool calls'],
  parallelHint: ['Agent 每一步最多同时调用的工具数', 'How many tools the agent may call at once in a step'],
  child: ['子智能体', 'Subagents'],
  depth: ['最大递归深度', 'Maximum depth'], depthHint: ['设为 0 停用子智能体', 'Set to 0 to disable subagents'],
  capacity: ['最多同时运行数', 'Maximum active subagents'],
  selection: ['允许 Agent 选择模型', 'Let the agent choose models'],
  selectionHint: ['开启后，新会话可从下列模型中为子智能体挑选', 'New sessions may pick a model for each subagent from the list below'],
  models: ['可选模型', 'Available models'], add: ['添加模型', 'Add model'], loadingModels: ['正在读取…', 'Loading…'],
  modelsFailed: ['读取模型失败', 'Could not load models'], none: ['没有可添加的模型', 'No more models to add'], retry: ['重试', 'Retry'],
  required: ['添加一个模型后生效', 'Takes effect once a model is added'],
  remove: ['移除', 'Remove '], web: ['网页搜索与获取', 'Web search and fetch'],
  search: ['搜索方式', 'Search provider'], fetch: ['获取方式', 'Fetch provider'],
  auto: ['自动选择', 'Automatic'], account: ['已登录账号', 'Signed-in account'], 'api-key': ['API 密钥', 'API key'],
  'deepseek-search-api': ['DeepSeek Search API', 'DeepSeek Search API'],
  'deepseek-fetch-api': ['DeepSeek Fetch API', 'DeepSeek Fetch API'],
  'deepseek-official': ['DeepSeek 服务端搜索', 'DeepSeek server search'], http: ['本机直接获取', 'Direct HTTP'],
  count: ['每次搜索结果数', 'Results per search'], maxUses: ['单次请求最多搜索次数', 'Maximum searches per request'],
  searchBilling: ['搜索计费方式', 'Search billing'], fetchBilling: ['获取计费方式', 'Fetch billing'],
  locked: ['已由配置文件指定', 'Set by the configuration file'],
  base: ['服务端搜索地址', 'Server search URL'], baseHint: ['请求会带上密钥，只填可信地址', 'Requests carry your key. Only use an endpoint you trust'],
  baseInvalid: ['请输入 http 或 https 地址，不带参数', 'Enter an http or https address without parameters'],
  searchKey: ['服务端搜索密钥', 'Server search key'], configured: ['已配置，输入新密钥可替换', 'Configured. Enter a new key to replace it'], empty: ['未配置', 'Not configured'],
  shell: ['命令执行', 'Shell commands'], timeoutMs: ['命令超时', 'Command timeout'], maxOutputBytes: ['单流输出上限', 'Output limit per stream'],
  seconds: ['秒', 's'], ms: ['毫秒', 'ms'], bytes: ['字节', 'bytes'], items: ['条', ''], times: ['次', ''], units: ['个', ''], levels: ['层', ''],
  spill: ['超出部分转存到临时文件', 'Excess output goes to a temporary file'],
  reset: ['恢复默认', 'Restore defaults'], reload: ['重新加载', 'Reload'],
  failed: ['没有保存成功，已恢复为原来的值', 'Not saved. The previous value is back'],
  conflict: ['配置已在别处更改，已读取最新内容，请重新修改', 'Settings changed elsewhere. The latest values are loaded, so edit again'],
  unavailable: ['读取设置失败', 'Settings unavailable'], readonly: ['当前配置只读，无法修改', 'These settings are read-only'],
}
const providerNames = { 'deepseek-official': ['DeepSeek', 'DeepSeek'], 'deepseek-account': ['DeepSeek 账号', 'DeepSeek account'] }
const names = { maxParallelToolCalls: 'parallel', maxDepth: 'depth', maxActiveSubagents: 'capacity' }
const isEndpoint = value => {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
}

/** The Host refuses an enabled selection without a model, so the switch and the first model are stored together. */
function SubagentModels({ t, name, value, providers, disabled, save }) {
  const [pending, setPending] = useState(false)
  const [found, setFound] = useState(null)
  const [failed, setFailed] = useState(false)
  const selected = value.allowedModels ?? []
  const on = value.enabled || pending
  const load = useCallback(async () => {
    setFailed(false)
    const lists = await Promise.all(providers.map(provider => request('models', { provider }).then(models => ({ provider, models }), () => null)))
    setFound(lists.filter(Boolean))
    setFailed(lists.length > 0 && lists.every(list => list === null))
  }, [providers.join()])
  useEffect(() => { if (on) void load() }, [on, load])
  const key = row => JSON.stringify([row.provider, row.model])
  const taken = new Set(selected.map(key))
  const groups = (found ?? []).map(({ provider, models }) => ({
    label: name(provider), options: models.map(model => option(key({ provider, model }), model)).filter(item => !taken.has(item.value)),
  })).filter(group => group.options.length)
  function toggle(next) {
    setPending(next && !selected.length)
    if (selected.length || !next) save({ enabled: next })
  }
  function remove(row) {
    const allowedModels = selected.filter(item => key(item) !== key(row))
    if (!allowedModels.length) setPending(true)
    save(allowedModels.length ? { allowedModels } : { allowedModels, enabled: false })
  }
  return <>
    <SettingRow label={t('selection')} hint={t('selectionHint')}>
      <Switch id="execution-model-selection" label={t('selection')} checked={on} disabled={disabled} onChange={toggle} />
    </SettingRow>
    {on && <>
      <SettingRow label={t('models')} hint={!selected.length && t('required')} error={failed && t('modelsFailed')}>
        {failed ? <Button onClick={load}>{t('retry')}</Button>
          : <Select id="execution-subagent-model" aria-label={t('add')} value="" options={groups} disabled={disabled || !groups.length}
            placeholder={t(!found ? 'loadingModels' : groups.length ? 'add' : 'none')}
            onValueChange={id => {
              const [provider, model] = JSON.parse(id)
              setPending(false)
              save({ enabled: true, allowedModels: [...selected, { provider, model }] })
            }} />}
      </SettingRow>
      {selected.map(row => <SettingRow key={key(row)} label={row.model} hint={name(row.provider)}>
        <Button variant="ghost" disabled={disabled} aria-label={t('remove') + row.model} onClick={() => remove(row)}>{t('remove').trim()}</Button>
      </SettingRow>)}
    </>}
  </>
}

/**
 * @param {object} props The shell places permission and upload in General, and the run settings under engine components.
 * @returns {React.ReactNode} Settings for loaded Profile services only.
 */
export function ExecutionSettings({ lang, section }) {
  const at = lang === 'en' ? 1 : 0
  const t = key => text[key]?.[at] ?? key
  const provider = id => providerNames[id]?.[at] ?? id
  const [data, set] = useState(null)
  const [error, setError] = useState(null)
  const latest = useRef(null)
  const queue = useRef(Promise.resolve())
  const alive = useRef(false)
  function accept(value) {
    latest.current = value
    if (alive.current) set(value)
  }
  const load = () => request('get').then(value => { accept(value); return true }, () => { if (alive.current) setError({ code: 'unavailable' }) })
  useEffect(() => {
    alive.current = true
    void load()
    return () => { alive.current = false }
  }, [])
  // Changes run one after another, each on the revision the previous one left behind.
  function write(ns, send) {
    const run = queue.current.then(async () => {
      try {
        accept(await send(latest.current.sections[ns].revision, latest.current.sections[ns]))
        if (alive.current) setError(null)
      } catch (failure) {
        const code = failure?.code === 'conflict' ? 'conflict' : 'failed'
        if (code === 'conflict') await load()
        else set(value => value && { ...value })
        if (alive.current) setError({ ns, code })
      }
    })
    queue.current = run
    return run
  }
  // Read when its turn comes, so a save still on its way is restored too.
  const restore = ns => write(ns, (revision, { overridden }) => request('save', { ns, revision, patch: Object.fromEntries(overridden.map(key => [key, null])) }))
  const save = (ns, patch) => write(ns, revision => request('save', { ns, revision, patch }))
  if (!data) {
    if (error) return <SettingAlert action={<Button size="sm" variant="ghost" onClick={() => { setError(null); void load() }}>{t('reload')}</Button>}>{t('unavailable')}</SettingAlert>
    return section === 'plugins' ? null : <SettingRow aria-busy="true" label={t(section)} hint={t(section + 'Hint')} />
  }
  const { sections } = data
  const disabled = !data.writable
  const problem = ns => error?.ns === ns && t(error.code)
  if (section === 'permission') {
    const permission = sections.permission
    return permission && <SettingRow label={t('permission')} hint={t('permissionHint')} error={problem('permission')}>
      <Select id="execution-permission" aria-label={t('permission')} disabled={disabled} value={permission.value.defaultPreset}
        options={data.permissions.map(({ value, label }) => option(value, text[value] ? t(value) : label))}
        onValueChange={defaultPreset => save('permission', { defaultPreset })} />
    </SettingRow>
  }
  if (section === 'log') {
    const log = sections['session-log-deepseek']
    return log && <SettingRow label={t('log')} hint={t('logHint')} error={problem('session-log-deepseek')}>
      <Switch id="execution-log" label={t('log')} checked={log.value.enabled} disabled={disabled}
        onChange={enabled => save('session-log-deepseek', { enabled })} />
    </SettingRow>
  }
  const number = (ns, field, { min = 1, max, unit, hint, scale = 1 } = {}) => sections[ns] && <SettingRow label={t(names[field] ?? field)} hint={hint && t(hint)}>
    <NumberField id={ns + '-' + field} label={t(names[field] ?? field)} value={sections[ns].value[field] / scale} min={min} max={max} unit={unit && t(unit)}
      disabled={disabled} onCommit={value => save(ns, { [field]: value * scale })} />
  </SettingRow>
  const menu = (id, label, value, choices, onChange, hint, locked = false) => <SettingRow label={t(label)} hint={hint}>
    <Select id={'execution-' + id} aria-label={t(label)} disabled={disabled || locked} value={value}
      options={choices.map(item => option(item, t(item)))} onValueChange={onChange} />
  </SettingRow>
  const group = (title, namespaces, children) => {
    const present = namespaces.filter(ns => sections[ns])
    if (!present.length) return null
    const changed = present.filter(ns => sections[ns].overridden.length)
    const failed = present.find(ns => problem(ns))
    return <SettingGroup title={t(title)} data-execution={title} action={changed.length > 0 && !disabled && <Button variant="ghost" onClick={() => {
      for (const ns of changed) void restore(ns)
    }}>{t('reset')}</Button>}>
      {failed && <SettingAlert>{problem(failed)}</SettingAlert>}
      {children}
    </SettingGroup>
  }
  const shell = sections['pwsh-sandbox'] ? 'pwsh-sandbox' : 'bash-sandbox'
  const selection = sections['subagent-model-selection-settings']
  const legacy = sections['web-search-deepseek']
  const api = sections['web-deepseek-api']
  const chosen = id => sections.web?.value[id + 'Provider'] ?? 'auto'
  // Hide what the chosen provider never reads; an automatic choice may use any of them.
  const uses = (id, name) => ['auto', name].includes(chosen(id))
  const timeout = sections[shell]?.value.timeoutMs
  const whole = timeout % 1000 === 0
  return <>
    {disabled && <p className="setting-empty">{t('readonly')}</p>}
    {group('loop', ['agent-loop'], number('agent-loop', 'maxParallelToolCalls', { hint: 'parallelHint', unit: 'units' }))}
    {group('child', ['subagent', 'subagent-model-selection-settings'], <>
      {number('subagent', 'maxDepth', { min: 0, hint: 'depthHint', unit: 'levels' })}
      {number('subagent', 'maxActiveSubagents', { unit: 'units' })}
      {selection && <SubagentModels t={t} name={provider} value={selection.value} providers={data.providers} disabled={disabled}
        save={patch => save('subagent-model-selection-settings', patch)} />}
    </>)}
    {group('web', ['web', 'web-deepseek-api', 'web-search-deepseek'], <>
      {['search', 'fetch'].map(id => {
        const field = id + 'Provider'
        const selected = chosen(id)
        const choices = [...new Set([...(sections.web?.base[field] === undefined ? ['auto'] : []), ...data[id], selected])]
        const locked = data.billingLocked.includes(id)
        return <React.Fragment key={id}>
          {sections.web && menu(id, id, selected, choices, value => save('web', { [field]: value === 'auto' ? null : value }))}
          {api && uses(id, `deepseek-${id}-api`) && <>
            {id === 'search' && number('web-deepseek-api', 'count', { max: 50, unit: 'items' })}
            {menu(id + 'Billing', id + 'Billing', api.value[id + 'Billing'], ['auto', 'account', 'api-key'],
              value => save('web-deepseek-api', { [id + 'Billing']: value }), locked && t('locked'), locked)}
          </>}
          {id === 'search' && legacy && uses('search', 'deepseek-official') && <>
            {number('web-search-deepseek', 'maxUses', { unit: 'times' })}
            <TextField id="execution-search-base" label={t('base')} hint={t('baseHint')} type="url" value={legacy.value.baseURL} disabled={disabled}
              placeholder={legacy.base.baseURL} validate={value => value && !isEndpoint(value) ? t('baseInvalid') : ''}
              onCommit={value => save('web-search-deepseek', { baseURL: value || null })} />
            {!data.credential.shared && <TextField id="execution-search-key" type="password" label={t('searchKey')}
              hint={t(data.credential.configured ? 'configured' : 'empty')} disabled={disabled || !data.credential.writable}
              onCommit={key => key && write('web-search-deepseek', revision => request('credential', { revision, key }))}>
              {data.credential.configured && <Button variant="ghost" disabled={disabled || !data.credential.writable}
                onClick={() => write('web-search-deepseek', revision => request('credential', { revision, key: null }))}>{t('remove').trim()}</Button>}
            </TextField>}
          </>}
        </React.Fragment>
      })}
    </>)}
    {group('shell', [shell], <>
      {number(shell, 'timeoutMs', { scale: whole ? 1000 : 1, unit: whole ? 'seconds' : 'ms', max: data.maxTimeoutMs && Math.floor(data.maxTimeoutMs / (whole ? 1000 : 1)) })}
      {number(shell, 'maxOutputBytes', { unit: 'bytes', hint: 'spill' })}
    </>)}
  </>
}
