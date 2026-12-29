/** DeepSeek Harness, the built-in engine: the DeepSeek account only it can use, its models, its way of working, plugins and configuration file. */
import React, { useContext, useState, useSyncExternalStore } from 'react'
import { formatWallet } from 'vora-account:models'
import { modelSession as account } from '../account/index.jsx'
import { LocalPlugins, StoppedComponents, usePlugins } from '../plugins/index.jsx'
import { WorkMode } from '../plugins/WorkMode.jsx'
import { Button } from '../../../packages/ui/index.jsx'
import { SettingItem, SettingRow } from '../../../packages/ui/settings.jsx'
import { ModelLogo } from '../../../packages/partners/ui/icons.js'
import { EngineAbout } from './About.jsx'
import { ModelList, ModelSources } from './ModelList.jsx'

const labels = {
  zh: {
    builtin: '内置', needs: '已内置，登录 DeepSeek 账号或填写密钥后可用', runs: n => `运行 ${n} 个密钥`, join: '，',
    balance: value => `DeepSeek 账号余额 ${value}`, signedIn: '已登录 DeepSeek 账号', unread: 'DeepSeek 账号余额暂时读不到',
    finding: '正在读取…', reading: '读取中', connected: '已连接', signIn: '要登录', waiting: '等待浏览器授权', unfinished: '登录没有完成', stopped: '部分组件没启动',
    login: '登录', cancel: '取消', logout: '退出登录',
    account: 'DeepSeek 账号', bonus: value => `另有赠送余额 ${value}`, usage: '用量明细', topUp: '充值',
    file: '配置文件', fileHint: '并发数、子智能体、网页搜索和命令超时在这里改', open: '打开',
    fileDenied: '无法安全打开配置文件，请检查它是否为链接或可执行文件', fileFailed: '无法打开配置文件，请检查文件权限和系统文本编辑器',
  },
  en: {
    builtin: 'Built in', needs: 'Built in. Sign in to DeepSeek or add a key to use it', runs: n => n === 1 ? 'runs 1 key' : `runs ${n} keys`, join: ', ',
    balance: value => `DeepSeek balance ${value}`, signedIn: 'signed in to DeepSeek', unread: 'DeepSeek balance unavailable',
    finding: 'Loading…', reading: 'Loading', connected: 'Connected', signIn: 'Sign in needed', waiting: 'Waiting for the browser', unfinished: 'Sign-in not completed', stopped: 'Some components did not start',
    login: 'Sign in', cancel: 'Cancel', logout: 'Sign out',
    account: 'DeepSeek account', bonus: value => `${value} more in bonus credit`, usage: 'Usage', topUp: 'Top up',
    file: 'Configuration file', fileHint: 'Concurrency, subagents, web search and command timeouts are set here', open: 'Open',
    fileDenied: 'Check that the configuration file is a regular file without links or execute permissions', fileFailed: 'Could not open the configuration file. Check its permissions and your text editor',
  },
}
const mark = ModelLogo({ provider: 'deepseek' })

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
 * @param {object} props `keys` are the API keys it runs, `busy` a write of this page in progress, and `onPluginsChange`
 * lets the shell read its pages again.
 */
export function HarnessRow({ lang, notify, keys, busy, onPluginsChange }) {
  const t = labels[lang]
  const state = useSyncExternalStore(account.subscribe, account.getSnapshot)
  const { sources } = useContext(ModelSources)
  const plugins = usePlugins({ lang, notify, onChange: onPluginsChange })
  const [leaving, setLeaving] = useState(false)
  const known = state.status !== 'unavailable', signedIn = state.status === 'signed-in', waiting = state.attempt !== null
  const running = keys.filter(entry => entry.configured).length
  const ready = signedIn || keys.some(entry => entry.configured !== false)
  const wallet = state.balance && state.balance !== 'failed' ? formatWallet(state.balance.wallets) ?? '¥ 0.00' : null
  const bonus = wallet && formatWallet(state.balance.bonus)
  const about = [signedIn && (wallet ? t.balance(wallet) : state.balance === 'failed' ? t.unread : t.signedIn), running > 0 && t.runs(running)].filter(Boolean)
  const status = !known ? [t.reading, 'off'] : waiting ? [t.waiting, 'warn'] : plugins.troubled ? [t.stopped, 'warn']
    : state.error && !signedIn ? [t.unfinished, 'warn'] : ready ? [t.connected, 'ok'] : [t.signIn, 'warn']
  const action = !known || signedIn ? null : waiting ? { label: t.cancel, run: account.cancel } : { label: t.login, disabled: busy, run: () => { if (!busy) account.signIn() } }
  async function signOut() {
    setLeaving(true)
    try { await account.signOut() }
    finally { setLeaving(false) }
  }
  const profile = state.profile && state.profile !== 'failed' ? state.profile : null
  return <SettingItem data-engine="dsh" mark={mark} name="DeepSeek Harness" help={<EngineAbout id="dsh" name="DeepSeek Harness" lang={lang} />} status={status} action={action}
    sub={!known ? t.finding : ready ? [t.builtin, ...about].join(t.join) : t.needs}>
    <StoppedComponents {...{ lang, notify }} rows={plugins.stopped} />
    {signedIn && <SettingRow label={t.account} hint={[profile?.name ?? profile?.contact, bonus && t.bonus(bonus)].filter(Boolean).join(t.join)}>
      {state.links && <><Button variant="ghost" onClick={() => account.open('usage')}>{t.usage}</Button><Button variant="ghost" onClick={() => account.open('top-up')}>{t.topUp}</Button></>}
      <Button busy={leaving} onClick={signOut}>{t.logout}</Button>
    </SettingRow>}
    <ModelList sources={sources.filter(source => source.engine === 'dsh' && !keys.some(entry => entry.name === source.id))} />
    <WorkMode {...{ lang, notify }} />
    <LocalPlugins {...{ lang, plugins }} />
    <ConfigurationFile {...{ t, notify }} />
  </SettingItem>
}
