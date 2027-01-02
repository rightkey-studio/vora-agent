/** DeepSeek Harness, the built-in engine: the DeepSeek account only it can use, its models, its way of working, plugins and configuration file. */
import React, { useContext, useState, useSyncExternalStore } from 'react'
import { formatWallet } from 'vora-account:models'
import { modelSession as account } from '../account/index.jsx'
import { LocalPlugins, StoppedComponents, usePlugins } from '../plugins/index.jsx'
import { WorkMode } from '../plugins/WorkMode.jsx'
import { engineSetup as setup } from '../setup/session.mjs'
import { Button } from '../../../packages/ui/index.jsx'
import { SettingItem, SettingRow } from '../../../packages/ui/settings.jsx'
import { ModelList, ModelSources } from './ModelList.jsx'

const labels = {
  zh: {
    runs: n => `运行 ${n} 个密钥`, vora: '运行 Vora 模型', join: '，',
    balance: value => `DeepSeek 账号余额 ${value}`, signedIn: '已登录 DeepSeek 账号', unread: 'DeepSeek 账号余额暂时读不到',
    connected: '已连接', check: '要检查', stopped: '部分组件没启动', login: '登录', logout: '退出登录',
    account: 'DeepSeek 账号', bonus: value => `另有赠送余额 ${value}`, usage: '用量明细', topUp: '充值',
    file: '配置文件', fileHint: '并发数、子智能体、网页搜索和命令超时在这里改', open: '打开',
    fileDenied: '无法安全打开配置文件，请检查它是否为链接或可执行文件', fileFailed: '无法打开配置文件，请检查文件权限和系统文本编辑器',
  },
  en: {
    runs: n => n === 1 ? 'runs 1 key' : `runs ${n} keys`, vora: 'runs Vora models', join: ', ',
    balance: value => `DeepSeek balance ${value}`, signedIn: 'signed in to DeepSeek', unread: 'DeepSeek balance unavailable',
    connected: 'Connected', check: 'Needs a look', stopped: 'Some components did not start', login: 'Sign in', logout: 'Sign out',
    account: 'DeepSeek account', bonus: value => `${value} more in bonus credit`, usage: 'Usage', topUp: 'Top up',
    file: 'Configuration file', fileHint: 'Concurrency, subagents, web search and command timeouts are set here', open: 'Open',
    fileDenied: 'Check that the configuration file is a regular file without links or execute permissions', fileFailed: 'Could not open the configuration file. Check its permissions and your text editor',
  },
}

function ConfigurationFile({ t, notify }) {
  const [busy, setBusy] = useState(false)
  async function open() {
    setBusy(true)
    try { await window.vora.request('desktop/openSettingsDocument', {}) }
    catch (error) { notify(error.code === 'access-denied' ? t.fileDenied : t.fileFailed) }
    finally { setBusy(false) }
  }
  return <SettingRow label={t.file} hint={t.fileHint}><Button id="open-settings-document" busy={busy} onClick={open}>{t.open}</Button></SettingRow>
}

/**
 * @param {object} props `row` is what every engine's row shows (EngineRows.jsx); once `connected`, the balance and the
 * keys stand in it. `keys` are the API keys it runs, `busy` a write of this page in progress, and `onPluginsChange` lets
 * the shell read its pages again.
 */
export function HarnessRow({ lang, notify, row, connected, keys, busy, onPluginsChange }) {
  const t = labels[lang]
  const state = useSyncExternalStore(account.subscribe, account.getSnapshot)
  const { sources } = useContext(ModelSources)
  const plugins = usePlugins({ lang, notify, onChange: onPluginsChange })
  const [leaving, setLeaving] = useState(false)
  const signedIn = state.status === 'signed-in'
  const running = keys.filter(entry => entry.configured !== false).length
  const wallet = state.balance && state.balance !== 'failed' ? formatWallet(state.balance.wallets) ?? '¥ 0.00' : null
  const bonus = wallet && formatWallet(state.balance.bonus)
  const about = [signedIn && (wallet ? t.balance(wallet) : state.balance === 'failed' ? t.unread : t.signedIn), running > 0 && t.runs(running)].filter(Boolean)
  if (!about.length && state.catalog?.vora) about.push(t.vora)
  const own = connected && { sub: about.join(t.join), status: [t.connected, 'ok'],
    action: signedIn ? null : { label: t.login, disabled: busy, run: () => { if (!busy) void setup.run('dsh', 'login') } } }
  async function signOut() {
    setLeaving(true)
    try { await account.signOut() }
    finally { setLeaving(false) }
  }
  const profile = state.profile && state.profile !== 'failed' ? state.profile : null
  return <SettingItem {...row} {...own} {...(plugins.troubled && { sub: t.stopped, status: [t.check, 'warn'] })}>
    <StoppedComponents {...{ lang, notify }} rows={plugins.stopped} />
    {signedIn && <SettingRow label={t.account} hint={[profile?.name ?? profile?.contact, bonus && t.bonus(bonus)].filter(Boolean).join(t.join)}>
      {state.links && <><Button variant="ghost" onClick={() => account.open('usage')}>{t.usage}</Button><Button variant="ghost" onClick={() => account.open('top-up')}>{t.topUp}</Button></>}
      <Button busy={leaving} onClick={signOut}>{t.logout}</Button>
    </SettingRow>}
    <ModelList sources={sources.filter(source => source.engine === 'dsh' && source.id !== 'vora' && !keys.some(entry => entry.name === source.id))} />
    <WorkMode {...{ lang, notify }} />
    <LocalPlugins {...{ lang, plugins }} />
    <ConfigurationFile {...{ t, notify }} />
  </SettingItem>
}
