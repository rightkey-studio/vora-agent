/**
 * The engines of Settings → 模型引擎. State, sentences and the recommendation are those of 接引擎 (setup/engines.mjs), so
 * an engine reads the same in both places; what a connected one opens onto is written here.
 */
import React, { useContext, useEffect, useRef, useState } from 'react'
import { Meter } from 'vora-account:models'
import { resetText, windowLabel } from 'vora-account:codex'
import { Button } from '../../../packages/ui/index.jsx'
import { SettingItem, SettingRow, Switch } from '../../../packages/ui/settings.jsx'
import { ENGINES, isConnected, isRunning, isUsable, nameOf, recommended, rowOf } from '../setup/engines.mjs'
import { labels as setupLabels } from '../setup/labels.mjs'
import { Edge, MARKS } from '../setup/Mark.jsx'
import { engineSetup as setup } from '../setup/session.mjs'
import { EngineAbout } from './About.jsx'
import { HarnessRow } from './HarnessRow.jsx'
import { ModelList, ModelSources } from './ModelList.jsx'

const labels = {
  zh: {
    disconnect: '断开', quota: '额度', runs: n => `运行 ${n} 个密钥`, runsNone: '在下方选择由它运行的密钥',
    version: (sub, version) => `${sub}，agy ${version}`, more: (sub, names) => `${sub}，已接入 ${names.join('、')}`,
    account: 'OpenCode 账号', accountHint: '登录后可用你的套餐和余额', login: '登录', own: name => `沿用我的 ${name} 配置`,
    setup: {
      chatgpt: ['Codex', '带上你在 Codex 里装的插件、MCP、hooks 和 Codex 记忆', '不带你的插件、MCP、hooks 和 Codex 记忆；全局 AGENTS.md 仍会读到'],
      opencode: ['OpenCode', '带上你在 OpenCode 里配的提供商、技能、MCP 和规则', '不带你的自定义提供商、技能、MCP 和规则'],
      antigravity: ['Antigravity CLI', '带上你在 Antigravity CLI 里装的技能、MCP 和规则', '不带你的技能、MCP 和规则'],
    },
  },
  en: {
    disconnect: 'Disconnect', quota: 'Usage', runs: n => n === 1 ? 'Runs 1 key' : `Runs ${n} keys`, runsNone: 'Choose the keys it runs below',
    version: (sub, version) => `${sub}, agy ${version}`, more: (sub, names) => `${sub}, connected to ${names.join(', ')}`,
    account: 'OpenCode account', accountHint: 'Sign in to use your plan and balance', login: 'Sign in', own: name => `Use my ${name} setup`,
    setup: {
      chatgpt: ['Codex', 'With the plugins, MCP servers, hooks and memories you have in Codex', 'Without your plugins, MCP servers, hooks and memories. The global AGENTS.md is still read'],
      opencode: ['OpenCode', 'With the providers, skills, MCP servers and rules you have in OpenCode', 'Without your own providers, skills, MCP servers and rules'],
      antigravity: ['Antigravity CLI', 'With the skills, MCP servers and rules you have in Antigravity CLI', 'Without your skills, MCP servers and rules'],
    },
  },
}

/** Words that fade in when they change while the page is open; those it opens with are simply there. */
function Words({ children: text }) {
  const first = useRef(text)
  return <span key={text} className={text === first.current ? undefined : 'setup-now'}>{text}</span>
}

/** The mark with its light. It closes in green only for an engine that came to work while the page is open, never for one found working. */
function Mark({ id, busy, usable, settled }) {
  const before = useRef(null), [done, setDone] = useState(false)
  useEffect(() => {
    if (!settled) return
    const came = before.current === false
    before.current = usable
    setDone(old => usable && (old || came))
  }, [settled, usable])
  const tone = busy ? 'busy' : done ? 'done' : null
  return <>{MARKS[id]}{tone && <Edge tone={tone} />}</>
}

/** What the settings say more than the first run: how many keys Pi runs, what else OpenCode is connected to, the version of agy, and the code to compare in the browser. */
function subOf({ id, engine, sub, keys, lang }) {
  const t = labels[lang]
  if (engine.state === 'signing-in' && engine.step) return setupLabels[lang].step(engine.step)
  if (engine.state !== 'connected' || engine.failure) return sub
  if (id === 'pi') return keys ? t.runs(keys) : t.runsNone
  if (id === 'antigravity') return t.version(sub, engine.version)
  const more = id === 'opencode' && engine.account ? engine.names.filter(name => name !== 'OpenCode') : []
  return more.length ? t.more(sub, more) : sub
}

/** Everything of a row but what it opens onto. `keys` is how many of the user's API keys run on Pi, `locked` a write of the page in progress. */
function rowProps({ id, view, best, lang, keys, locked }) {
  const t = setupLabels[lang], engine = view.engines[id], name = nameOf(id)
  const { sub, status: [word, tone], action } = engine ? rowOf(id, view, lang) : { sub: t.looking, status: [t.states.looking, 'off'] }
  // A sign-in is itself a write in progress, and can always be given up.
  const held = locked && action?.task !== 'cancel'
  return {
    'data-engine': id, 'data-best': best || undefined,
    // Whether Pi can answer is known only with the models.
    mark: <Mark id={id} busy={!engine || isRunning(engine)} settled={Boolean(engine) && (id !== 'pi' || Boolean(view.defaults))} usable={isUsable(id, view)} />,
    name: <>{name}{id === 'dsh' && <i className="setting-badge" data-tone="brand">{t.builtin}</i>}{best && <i className="setting-badge" data-tone="solid">{t.best}</i>}</>,
    help: <EngineAbout id={id} name={name} lang={lang} managed={engine?.managed} />,
    sub: <Words>{engine ? subOf({ id, engine, sub, keys, lang }) : sub}</Words>, status: [<Words>{word}</Words>, tone],
    action: action && <Button variant={best ? 'primary' : 'secondary'} busy={view.stopping === id} aria-disabled={held || undefined}
      onClick={() => { if (!held) void setup.run(id, action.task, action.url) }}>{action.label}</Button>,
  }
}

function Details({ id, engine, lang, busy, change }) {
  const t = labels[lang], { sources } = useContext(ModelSources), [name, mine, others] = t.setup[id], own = t.own(name)
  const meters = id === 'chatgpt' ? [engine.usage?.primary, engine.usage?.secondary].filter(Boolean).map(({ minutes, ...rest }) => ({ label: windowLabel(minutes), ...rest })) : engine.usage ?? []
  return <>
    {meters.length > 0 && <section className="model-quota" aria-label={t.quota}>{meters.map(({ label, usedPercent, resetsAt }) => <Meter key={label} label={label} usedPercent={usedPercent} note={resetText(resetsAt)} />)}</section>}
    <ModelList sources={sources.filter(source => source.engine === (id === 'chatgpt' ? 'codex' : id))} />
    {id === 'opencode' && engine.state === 'connected' && !engine.account && <SettingRow label={t.account} hint={t.accountHint}><Button onClick={() => void setup.run(id, 'login')}>{t.login}</Button></SettingRow>}
    <SettingRow label={own} hint={engine.ownConfig ? mine : others}><Switch label={own} checked={Boolean(engine.ownConfig)} busy={busy === 'own-config'} onChange={enabled => change('own-config', { enabled })} /></SettingRow>
  </>
}

function EngineRow({ id, view, best, lang, keys }) {
  const [busy, setBusy] = useState(null), engine = view.engines[id], props = rowProps({ id, view, best, lang, keys })
  async function change(path, payload) {
    setBusy(path)
    try { await setup.change(id, path, payload) }
    finally { setBusy(null) }
  }
  // In use, what the row offers is to stop. Pi has no account and nothing to disconnect.
  if (engine?.state === 'connected') props.action = id === 'pi' ? null : <Button busy={busy === 'disconnect'} onClick={() => change('disconnect')}>{labels[lang].disconnect}</Button>
  return <SettingItem {...props}>{id !== 'pi' && isConnected(engine) ? <Details {...{ id, engine, lang, busy, change }} /> : null}</SettingItem>
}

/** @param {object} props `view` is the state of 接引擎 (setup/store.mjs), `keys` are the user's API keys, and `busy` a write of the page in progress. */
export function EngineRows({ view, lang, notify, busy, onPluginsChange, keys }) {
  const looking = ENGINES.some(([id]) => !view.engines[id]), best = looking ? null : recommended(view)
  const byPi = keys.filter(entry => entry.engine === 'pi').length
  return <div className="engine-rows" aria-busy={looking}>
    <HarnessRow {...{ lang, notify, busy, onPluginsChange }} connected={view.engines.dsh?.state === 'connected'} row={rowProps({ id: 'dsh', view, best: best === 'dsh', lang, locked: busy })}
      keys={keys.filter(entry => (entry.engine ?? 'dsh') === 'dsh')} />
    {ENGINES.slice(1).map(([id]) => <EngineRow key={id} {...{ id, view, lang }} best={best === id} keys={byPi} />)}
  </div>
}
