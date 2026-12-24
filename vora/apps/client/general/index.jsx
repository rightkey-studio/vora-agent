/** User preferences for Vora's task view, keyboard actions and where links open. */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Button, Select } from '../../../packages/ui/index.jsx'
import { SettingRow as Row, Switch } from '../../../packages/ui/settings.jsx'
import { localAddress, publicAddress } from '../../../packages/client-api/addresses.mjs'
import { generalSettings, nativeMenuShortcut, options, shortcutOf, shortcuts } from './preferences.mjs'
import { Shortcuts } from './Shortcuts.jsx'
import './style.css'

export { generalSettings, shortcutLabel } from './preferences.mjs'
const dictionary = {
  transcript: ['工作步骤展示', 'Work details'], transcriptHint: ['选择希望看到多少工具调用细节', 'Choose how much detail to show for tool calls'],
  detailed: ['详细', 'Detailed'], compact: ['简洁', 'Compact'], verbose: ['完全展开', 'Verbose'],
  collapseSteps: ['工作步骤收起时机', 'Collapse work steps'], collapseStepsHint: ['选择何时自动收起工作步骤', 'Choose when to collapse work steps'],
  completion: ['回答结束后', 'After completion'], nextInput: ['下次有新消息时', 'On next message'],
  foldedReplies: ['收起后显示的回复', 'Replies after collapse'], foldedRepliesHint: ['工作步骤收起后，保留哪些助手回复', 'Choose which replies remain visible'],
  all: ['全部回复', 'All replies'], final: ['仅最终回答', 'Final reply only'],
  codeView: ['显示代码工作视图', 'Show coding view'], codeHint: ['开启后，显示工具调用轨迹和代码编辑差异', 'Show the tool trace and code edit changes'],
  shortcuts: ['快捷键', 'Keyboard shortcuts'], edit: ['编辑快捷键', 'Edit shortcuts'],
  shortcutHint: ['查看和编辑当前可用的快捷键和输入操作', 'View and edit keyboard shortcuts and input actions'],
  links: ['网页链接默认打开方式', 'Open web links in'], linksHint: ['本机预览地址始终在右侧工作区打开', 'Pages served on this computer always open in the workspace'],
  sidebar: ['右侧工作区', 'Workspace'], browser: ['默认浏览器', 'Default browser'],
  busyAction: ['繁忙时的发送行为', 'While the agent is busy'], busyActionHint: ['纯文字消息可用 Ctrl 或 ⌘ 加回车切换发送方式', 'Use Ctrl or ⌘ with Enter for the other action on plain text'],
  queue: ['排队发送', 'Queue'], steer: ['插话', 'Steer'],
  suggestions: ['提示词建议', 'Prompt suggestions'], suggestionsHint: ['回答结束后，用快速模型猜你的下一句，按 Tab 填入', 'After a reply, the quick model guesses your next message. Press Tab to use it'],
  notifications: ['通知', 'Notifications'], soon: ['暂未开放', 'Coming soon'],
  alerts: ['对话完成、伙伴消息时提醒你', 'Alerts when a chat finishes or a partner messages you'],
  browserError: ['无法打开此网页，请检查地址', 'Could not open this web address'],
}
const translate = lang => key => dictionary[key][lang === 'en' ? 1 : 0]
const GeneralContext = createContext({ preferences: generalSettings() })

/** @returns {object} Live shell preferences used by the conversation. */
export const useGeneral = () => useContext(GeneralContext)

/**
 * @param {object} props Shell callbacks and persisted preferences.
 * @param {(page: { type: 'browser' | 'file', key: string }) => void} props.onPage Shows a page or file in the workspace beside the chat.
 */
export function GeneralProvider({ preferences, update, onCommand, onPage, notify, children }) {
  const [reference, showReference] = useState(false)
  const composing = useRef(false)
  const t = translate(preferences.lang)
  useEffect(() => {
    function start() { composing.current = true }
    function end() { composing.current = false }
    function key(event) {
      if (reference || event.defaultPrevented || composing.current || event.getModifierState?.('AltGraph')) return
      if (event.target.closest?.('.project-terminal') && event.ctrlKey && event.code !== 'Backquote') return
      const chord = shortcutOf(event)
      if (!chord || nativeMenuShortcut(chord)) return
      const action = Object.keys(shortcuts).find(key => preferences.shortcuts[key] === chord)
      if (!action || document.querySelector('[role=menu],[role=listbox]')) return
      if (document.querySelector(action === 'shortcuts' ? '[role=dialog]:not(.preferences)' : '[role=dialog]')) return
      if (action === 'shortcuts') showReference(true)
      else if (onCommand(action) === false) return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('compositionstart', start, true)
    window.addEventListener('compositionend', end, true)
    window.addEventListener('blur', end)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('compositionstart', start, true)
      window.removeEventListener('compositionend', end, true)
      window.removeEventListener('blur', end)
      window.removeEventListener('keydown', key, true)
    }
  }, [preferences.shortcuts, onCommand, reference])
  const openOutside = url => { window.vora.request('desktop/openExternal', { url }).catch(() => notify(t('browserError'))) }
  // The workspace shows pages of this computer and of the public web; an address in the local network opens outside.
  function openLink(url) {
    const local = localAddress(url)
    if (local || preferences.links !== 'browser' && publicAddress(url)) onPage({ type: 'browser', key: url, url })
    else openOutside(url)
  }
  return <GeneralContext.Provider value={{ preferences, openLink, openOutside, openPage: onPage, showShortcuts: () => showReference(true) }}>
    {children}
    <Shortcuts open={reference} onOpenChange={showReference} {...{ preferences, update, composing }} />
  </GeneralContext.Provider>
}

/** @param {object} props Controlled shell settings. Changes persist through the shell's preference writer. */
export function General({ lang, preferences, update }) {
  const t = translate(lang)
  const { showShortcuts } = useGeneral()
  const menu = key => <Row label={t(key)} hint={t(key + 'Hint')}>
    <Select id={'general-' + key} aria-label={t(key)} value={preferences[key]}
      options={options[key].map(value => ({ value, label: t(value) }))}
      onValueChange={value => update({ [key]: value })} />
  </Row>
  return <>
    {menu('transcript')}
    {preferences.transcript === 'verbose' && menu('collapseSteps')}
    {menu('foldedReplies')}
    <Row label={t('codeView')} hint={t('codeHint')}>
      <Switch id="general-codeView" label={t('codeView')} checked={preferences.codeView} onChange={codeView => update({ codeView })} />
    </Row>
    <Row label={t('shortcuts')} hint={t('shortcutHint')}>
      <Button id="general-shortcuts" onClick={showShortcuts}>{t('edit')}</Button>
    </Row>
    {menu('links')}
    {menu('busyAction')}
    <Row label={t('suggestions')} hint={t('suggestionsHint')}>
      <Switch id="general-suggestions" label={t('suggestions')} checked={preferences.suggestions} onChange={suggestions => update({ suggestions })} />
    </Row>
    <Row label={t('notifications')} hint={t('alerts')}>
      <Switch label={t('notifications')} checked={false} disabled reason={t('soon')} />
    </Row>
  </>
}
