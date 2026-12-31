/** The app's connectors: MCP services on the web or on this computer that the partners may use. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CONNECTOR_NAME_MAX, CONNECTORS_PER_ADD, isServiceUrl, parseEnvironment, readMcpConfig, splitCommand } from '../../../packages/client-api/connectors.mjs'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { Button, Dialog, Input, Segmented, Textarea } from '../../../packages/ui/index.jsx'
import { KeyField } from '../keys/KeyField.jsx'
import { SettingAlert, SettingGroup, SettingItem } from '../../../packages/ui/settings.jsx'
import { session } from '../account/index.jsx'
import { connectorMark, connectorStatus, voraSub } from './mark.jsx'
import './connectors.css'

const labels = {
  zh: {
    builtin: '内置', custom: '自定义', customHint: '添加后伙伴都能使用，没有伙伴的对话除外', add: '添加', empty: '还没有添加连接器', loading: '读取中', retry: '重试',
    connect: '连接', disconnect: '断开', signIn: '登录', fill: '填写密钥', renew: '更新密钥', edit: '编辑', remove: '移除', cancel: '取消', close: '关闭',
    address: '服务地址', command: '启动命令', why: '原因', tools: '工具', more: n => `另外 ${n} 个`, users: '可用的伙伴', nobody: '没有',
    removeTitle: name => `移除 ${name}`, removeHint: '伙伴将不能再使用它，保存的密钥会从本机删除。', added: '已添加', saved: '已保存', removed: name => `已移除 ${name}`,
    addTitle: '添加连接器', editTitle: '编辑连接器', kind: '接入方式', remote: '远程服务', local: '本机程序', config: '粘贴配置',
    omitted: n => `${n} 个工具没有提供给伙伴：数量或内容超出上限`, name: '名称', key: '密钥', optional: '可选', replace: '输入新密钥可替换', again: '地址换了，需要重新填写', env: '环境变量', keep: '值留空则保持不变', json: 'MCP 配置',
    save: '保存并连接', addSome: n => `添加 ${n} 个`,
    required: '不能为空', taken: '已有同名的连接器', takenName: name => `已有同名的连接器：${name}`, url: '请输入 https 开头的完整地址', quote: '引号没有成对', hidden: '隐藏的密钥需要重新填写', keyInvalid: '密钥不能包含空格或中文',
    envLine: name => `「${name}」这一行要写成 名称=值`, envRepeat: name => `${name} 重复了`, configJson: '不是完整的 JSON', configServers: '没有找到 mcpServers', configServer: name => `${name} 的内容不完整或地址不是 https`, configMany: `一次最多添加 ${CONNECTORS_PER_ADD} 个`,
    reasons: {
      'command-missing': detail => `没有找到 ${detail}，请先安装`, 'command-refused': detail => `没有权限运行 ${detail}`, exited: () => '程序已退出', timeout: () => '连接超时',
      unauthorized: (_, hasKey) => hasKey ? '密钥不可用' : '需要密钥', 'sign-in': (_, hasKey) => hasKey ? '密钥不可用' : '需要登录授权，暂不支持', unreachable: () => '连不上这个服务', protocol: () => '没有得到 MCP 服务的回应',
    },
  },
  en: {
    builtin: 'Built in', custom: 'Custom', customHint: 'Every partner can use what you add. Chats and project chats do not', add: 'Add', empty: 'No connectors yet', loading: 'Loading', retry: 'Retry',
    connect: 'Connect', disconnect: 'Disconnect', signIn: 'Sign in', fill: 'Add key', renew: 'Update key', edit: 'Edit', remove: 'Remove', cancel: 'Cancel', close: 'Close',
    address: 'Service URL', command: 'Command', why: 'Reason', tools: 'Tools', more: n => `${n} more`, users: 'Partners', nobody: 'None',
    added: 'Added', saved: 'Saved', removeTitle: name => `Remove ${name}`, removeHint: 'Partners lose access to it, and its saved keys are deleted from this computer.', removed: name => `Removed ${name}`,
    addTitle: 'Add connector', editTitle: 'Edit connector', kind: 'Connection type', remote: 'Remote service', local: 'Local program', config: 'Paste config',
    omitted: n => `${n} tools are not offered to partners: too many or too large`, name: 'Name', key: 'Key', optional: 'Optional', replace: 'Enter a new key to replace it', again: 'The address changed. Enter the key again', env: 'Environment variables', keep: 'Leave a value empty to keep it', json: 'MCP configuration',
    save: 'Save and connect', addSome: n => `Add ${n}`,
    required: 'Required', taken: 'A connector with this name exists', takenName: name => `A connector named ${name} exists`, url: 'Enter a full https address', quote: 'A quote is not closed', hidden: 'Enter the hidden key again', keyInvalid: 'Keys have no spaces or special letters',
    envLine: name => `Write "${name}" as NAME=value`, envRepeat: name => `${name} appears twice`, configJson: 'Not complete JSON', configServers: 'No mcpServers found', configServer: name => `${name} is incomplete or its address is not https`, configMany: `Add up to ${CONNECTORS_PER_ADD} at a time`,
    reasons: {
      'command-missing': detail => `${detail} was not found. Install it first`, 'command-refused': detail => `No permission to run ${detail}`, exited: () => 'The program exited', timeout: () => 'Connection timed out',
      unauthorized: (_, hasKey) => hasKey ? 'The key was refused' : 'A key is required', 'sign-in': (_, hasKey) => hasKey ? 'The key was refused' : 'Needs a sign-in, which is not supported yet', unreachable: () => 'The service cannot be reached', protocol: () => 'No answer from an MCP service',
    },
  },
}
const TOOLS_SHOWN = 12
const SAMPLE = '{\n  "mcpServers": {\n    "fetch": { "command": "uvx", "args": ["mcp-server-fetch"] }\n  }\n}'
const request = (operation, payload = {}) => window.vora.request(operation, payload).catch(error => { throw new ApiError(error.code) })
const wantsKey = item => !item.builtin && item.kind === 'remote' && ['unauthorized', 'sign-in'].includes(item.reason)

/** The connectors as the Host has them now; every change there is read again. */
function useConnectors() {
  const [state, setState] = useState({ rows: null, error: '' })
  const latest = useRef(0)
  const run = useCallback(async (operation, payload) => {
    const id = ++latest.current
    const { connectors } = await request(operation, payload)
    if (id === latest.current) setState({ rows: connectors, error: '' })
  }, [])
  const load = useCallback(() => { run('connectors/list').catch(error => setState(old => ({ ...old, error: error.message }))) }, [run])
  useEffect(() => {
    load()
    const off = window.vora.subscribe(event => {
      if (event.type === 'connectors.changed' || (event.type === 'host.status' && event.state === 'ready')) load()
    })
    return () => { latest.current++; off() }
  }, [load])
  return { ...state, load, run }
}

/** The partners that have this connector on, read when its row opens. */
function Users({ id, t }) {
  const [users, setUsers] = useState(null)
  useEffect(() => {
    let live = true
    void (async () => {
      const { partners } = await request('partners/list')
      const on = await Promise.all(partners.map(async partner => (await request('partners/connectors', { partnerId: partner.id })).connectors.find(row => row.id === id)?.enabled))
      if (live) setUsers(partners.filter((_, index) => on[index]))
    })().catch(() => { if (live) setUsers([]) })
    return () => { live = false }
  }, [id])
  return <dd className="connector-users">{users && (users.length ? users.map(row => <span key={row.id}><PartnerAvatar partner={row} />{row.name}</span>) : t.nobody)}</dd>
}

function Tools({ tools, t }) {
  const [all, setAll] = useState(false)
  return <dd className="connector-tools">{(all ? tools : tools.slice(0, TOOLS_SHOWN)).map(tool => <code key={tool.name}>{tool.name}</code>)}
    {!all && tools.length > TOOLS_SHOWN && <Button size="sm" variant="ghost" onClick={() => setAll(true)}>{t.more(tools.length - TOOLS_SHOWN)}</Button>}</dd>
}

function Row({ item, t, lang, act, edit, remove, signIn }) {
  const { id, status, address, tools } = item
  const reason = status === 'failed' ? t.reasons[item.reason]?.(item.detail, item.hasKey) ?? t.reasons.protocol() : ''
  const action = status === 'on' ? { label: t.disconnect, run: () => act('connectors/disconnect', { id }) }
    : status === 'signed-out' ? { label: t.signIn, run: signIn }
      : status === 'failed' && wantsKey(item) ? { label: item.hasKey ? t.renew : t.fill, run: () => edit(item) }
        : { label: status === 'failed' ? t.retry : t.connect, busy: status === 'connecting', run: () => act('connectors/connect', { id }) }
  const stoppable = status === 'failed' || status === 'connecting'
  const detail = item.detail && !item.reason?.startsWith('command-') ? item.detail : ''
  return <SettingItem data-connector={item.name} mark={connectorMark(item)} name={item.name} sub={reason || (item.builtin ? voraSub[lang] : address)} status={connectorStatus(status, lang)} action={action}>
    <dl className="connector-facts">
      {detail && <><dt>{t.why}</dt><dd>{detail}</dd></>}
      {reason && !item.builtin && <><dt>{item.kind === 'local' ? t.command : t.address}</dt><dd className="vora-mono">{address}</dd></>}
      {tools.length > 0 && <><dt>{t.tools}</dt><Tools {...{ tools, t }} /></>}
      {item.omitted > 0 && <><dt /><dd>{t.omitted(item.omitted)}</dd></>}
      <dt>{t.users}</dt><Users {...{ id, t }} />
    </dl>
    {(!item.builtin || stoppable) && <div className="connector-actions">
      {stoppable && <Button onClick={() => act('connectors/disconnect', { id })}>{t.disconnect}</Button>}
      {!item.builtin && <><Button onClick={() => edit(item)}>{t.edit}</Button><Button variant="danger" onClick={() => remove(item)}>{t.remove}</Button></>}
    </div>}
  </SettingItem>
}

/** @param {object} props `close` leaves the settings for the sign-in stage. */
export function Connectors({ lang, notify, close }) {
  const t = labels[lang]
  const { rows, error, load, run } = useConnectors()
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  async function act(operation, payload) {
    try { await run(operation, payload); return true } catch (failure) { notify(failure.message); return false }
  }
  if (!rows) return error ? <SettingAlert action={<Button size="sm" onClick={load}>{t.retry}</Button>}>{error}</SettingAlert> : <p className="setting-empty" role="status">{t.loading}</p>
  const row = item => <Row key={item.id} {...{ item, t, lang, act }} edit={setEditing} remove={setRemoving} signIn={() => { close(); session.requestSignIn() }} />
  const own = rows.filter(item => !item.builtin)
  return <>
    <SettingGroup title={t.builtin}>{rows.filter(item => item.builtin).map(row)}</SettingGroup>
    <SettingGroup title={t.custom} hint={t.customHint} action={<Button id="add-connector" onClick={() => setEditing({})}><Icon name="plus" size={16} />{t.add}</Button>}>
      {own.map(row)}
      {!own.length && <p className="setting-empty">{t.empty}</p>}
    </SettingGroup>
    {editing && <Editor {...{ t, lang, run, notify }} item={editing.id ? editing : null} taken={rows.filter(item => item.id !== editing.id).map(item => item.name.toLowerCase())} close={() => setEditing(null)} />}
    {removing && <Dialog open title={t.removeTitle(removing.name)} description={t.removeHint} closeLabel={t.cancel} onOpenChange={open => { if (!open) setRemoving(null) }} footer={<>
      <Button autoFocus onClick={() => setRemoving(null)}>{t.cancel}</Button>
      <Button variant="danger" onClick={async () => { setRemoving(null); if (await act('connectors/remove', { id: removing.id })) notify(t.removed(removing.name)) }}>{t.remove}</Button>
    </>} />}
  </>
}

const originOf = value => URL.canParse(value) ? new URL(value).origin : null

/** Reads the form into connectors to add, or says what is wrong with which field. */
function readForm(kind, form, { t, item, taken }) {
  if (kind === 'config') {
    if (!form.config.trim()) return { errors: { config: t.required } }
    const read = readMcpConfig(form.config)
    if (read.error) return { errors: { config: { json: t.configJson, servers: t.configServers, server: t.configServer(read.name) }[read.error] } }
    if (read.found.length > CONNECTORS_PER_ADD) return { errors: { config: t.configMany } }
    const names = read.found.map(row => row.name.toLowerCase())
    const repeat = read.found.find((row, index) => taken.includes(names[index]) || names.indexOf(names[index]) !== index)
    return repeat ? { errors: { config: t.takenName(repeat.name) } } : { found: read.found }
  }
  const errors = {}
  const name = form.name.trim()
  if (!name) errors.name = t.required
  else if (taken.includes(name.toLowerCase())) errors.name = t.taken
  const address = form[kind].trim()
  if (!address) errors[kind] = t.required
  if (kind === 'remote') {
    const key = form.key.trim()
    if (address && !isServiceUrl(address)) errors.remote = t.url
    if (!/^[\x21-\x7e]*$/u.test(key)) errors.key = t.keyInvalid
    return Object.keys(errors).length ? { errors } : { found: [{ name, url: address, ...(key ? { key } : {}) }] }
  }
  if (address && !splitCommand(address)?.[0]) errors.local = t.quote
  const env = parseEnvironment(form.env)
  if (env.error) errors.env = env.error === 'env-line' ? t.envLine(env.name) : t.envRepeat(env.name)
  if (Object.keys(errors).length) return { errors }
  return { found: [{ name, command: address, env: env.rows.map(row => ({ name: row.name, value: row.value === '' && item?.env.includes(row.name) ? null : row.value })) }] }
}

function Field({ label, note, error, children }) {
  return <label className="project-field"><span className="connector-label">{label}{note && <i>{note}</i>}{error && <em role="alert">{error}</em>}</span>
    {React.cloneElement(children, { 'aria-label': label, 'aria-invalid': Boolean(error), autoComplete: children.props.autoComplete ?? 'off', spellCheck: false })}</label>
}

function Editor({ item, taken, t, lang, run, notify, close }) {
  const [kind, setKind] = useState(item?.kind ?? 'remote')
  const [form, setForm] = useState(() => ({ name: item?.name ?? '', remote: item?.kind === 'remote' ? item.address : '', local: item?.kind === 'local' ? item.address : '',
    key: '', env: (item?.env ?? []).map(name => name + '=').join('\n'), config: '' }))
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false), [touched, setTouched] = useState(false)
  const root = useRef(null)
  const field = name => ({ name, value: form[name], onChange: event => { setTouched(true); setForm({ ...form, [name]: event.target.value }); setErrors({ ...errors, [name]: undefined }) } })
  const parsed = kind === 'config' && form.config.trim() ? readMcpConfig(form.config).found : null
  const moved = item?.hasKey && kind === 'remote' && originOf(form.remote.trim()) !== originOf(item.address)
  function refuse(next) {
    setErrors(next)
    root.current.querySelector(`[name="${Object.keys(next)[0]}"]`)?.focus()
  }
  async function submit() {
    if (busy) return
    const read = readForm(kind, form, { t, item, taken })
    if (read.errors) return refuse(read.errors)
    setBusy(true)
    setFailure('')
    try {
      await (item ? run('connectors/update', { id: item.id, connector: read.found[0] }) : run('connectors/add', { connectors: read.found }))
      close()
      notify(item ? t.saved : t.added)
    } catch (error) {
      setBusy(false)
      if (error.code === 'connector-duplicate') refuse({ [kind === 'config' ? 'config' : 'name']: t.taken })
      else if (error.code === 'connector-hidden') refuse({ [kind]: t.hidden })
      else setFailure(error.message)
    }
  }
  return <Dialog open className="connector-editor" dirty={touched && !busy} closeButton closeLabel={t.close} title={item ? t.editTitle : t.addTitle} onOpenChange={open => { if (!open && !busy) close() }}
    footer={<Button variant="primary" type="submit" form="connector-form" className="connector-submit" busy={busy}>{item ? t.save : parsed?.length > 1 ? t.addSome(parsed.length) : t.add}</Button>}>
    <form id="connector-form" ref={root} className="partner-form" noValidate autoComplete="off" onSubmit={event => { event.preventDefault(); void submit() }}
      onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) { event.preventDefault(); void submit() } }}>
      <Segmented label={t.kind} value={kind} onValueChange={value => { setKind(value); setErrors({}) }}
        options={['remote', 'local', ...(item ? [] : ['config'])].map(value => ({ value, label: t[value] }))} />
      {failure && <SettingAlert>{failure}</SettingAlert>}
      {kind !== 'config' && <Field label={t.name} error={errors.name}><Input autoFocus={!wantsKey(item ?? {})} maxLength={CONNECTOR_NAME_MAX} {...field('name')} /></Field>}
      {kind === 'remote' && <>
        <Field label={t.address} error={errors.remote}><Input placeholder="https://" {...field('remote')} /></Field>
        <Field label={t.key} note={wantsKey(item ?? {}) ? '' : t.optional} error={errors.key}><KeyField lang={lang} maxLength={4096} autoFocus={wantsKey(item ?? {})} placeholder={moved ? t.again : item?.hasKey ? t.replace : ''} {...field('key')} /></Field></>}
      {kind === 'local' && <>
        <Field label={t.command} error={errors.local}><Input className="vora-mono" placeholder="npx -y @playwright/mcp@latest" {...field('local')} /></Field>
        <Field label={t.env} note={item?.env.length ? t.keep : t.optional} error={errors.env}><Textarea className="vora-mono" rows={2} placeholder="API_KEY=" {...field('env')} /></Field></>}
      {kind === 'config' && <Field label={t.json} error={errors.config}><Textarea autoFocus className="vora-mono" rows={9} placeholder={SAMPLE} {...field('config')} /></Field>}
    </form>
  </Dialog>
}
