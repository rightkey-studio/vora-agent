/** User preferences for Vora's task view, keyboard actions and where links open. */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Button, Select } from '../../../packages/ui/index.jsx'
import { SettingGroup, SettingRow as Row, Switch } from '../../../packages/ui/settings.jsx'
import { localAddress, publicAddress } from '../../../packages/client-api/addresses.mjs'
import { generalSettings, nativeMenuShortcut, options, shortcutOf, shortcuts } from './preferences.mjs'
import { SettingGuide } from '../guides/index.jsx'
import { Shortcuts } from './Shortcuts.jsx'
import './style.css'

export { generalSettings, shortcutLabel } from './preferences.mjs'
const dictionary = {
  input: ['输入', 'Input'], display: ['显示', 'Display'],
  transcript: ['工作步骤', 'Work steps'], transcriptHint: ['思考和调用工具的过程显示多少', 'How much of the thinking and tool use to show'],
  compact: ['简洁', 'Compact'], detailed: ['详细', 'Detailed'], verbose: ['完全展开', 'Verbose'],
  collapseSteps: ['步骤收起时机', 'Fold steps'],
  completion: ['回答结束后', 'After the reply'], nextInput: ['下次发消息时', 'On the next message'],
  foldedReplies: ['步骤收起后保留', 'Keep after folding'],
  all: ['全部回复', 'All replies'], final: ['仅最终回答', 'Final reply only'],
  codeView: ['代码改动', 'Code changes'], codeHint: ['显示改了哪些文件、每次编辑的前后差异', 'Show changed files and what each edit replaced'],
  shortcuts: ['快捷键', 'Keyboard shortcuts'], edit: ['编辑', 'Edit'],
  shortcutHint: ['包括用哪个键发送消息', 'Includes the key that sends a message'],
  links: ['打开网页链接', 'Open web links in'], linksHint: ['本机地址始终在右侧工作区打开', 'Pages served on this computer always open in the workspace'],
  sidebar: ['右侧工作区', 'Workspace'], browser: ['默认浏览器', 'Default browser'],
  busyAction: ['回答途中发消息', 'Sending during a reply'], busyActionHint: ['按 ⌘ 或 Ctrl 加回车，这一条换用另一种', 'Press ⌘ or Ctrl with Enter to use the other way once'],
  queue: ['排队', 'Queue'], steer: ['插话', 'Steer'],
  suggestions: ['提示词建议', 'Prompt suggestions'], suggestionsHint: ['回答结束后，用快速模型猜你的下一句', 'After a reply, the quick model guesses your next message'],
  notifications: ['通知', 'Notifications'], soon: ['暂未开放', 'Coming soon'],
  alerts: ['对话完成或伙伴找你时提醒', 'When a chat finishes or a partner writes to you'],
  browserError: ['无法打开此网页，请检查地址', 'Could not open this web address'],
}
// The choices of the work steps from least to most; the stored list starts with its default.
const LEVELS = ['compact', 'detailed', 'verbose']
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

const Menu = ({ t, name, values = options[name], hint, help, preferences, update }) => <Row label={t(name)} hint={hint && t(hint)} help={help}>
  <Select id={'general-' + name} aria-label={t(name)} value={preferences[name]}
    options={values.map(value => ({ value, label: t(value) }))} onValueChange={value => update({ [name]: value })} />
</Row>

/** @param {object} props Controlled shell settings. Changes persist through the shell's preference writer. */
export function General({ lang, preferences, update }) {
  const t = translate(lang)
  const { showShortcuts } = useGeneral()
  return <>
    <Menu {...{ t, preferences, update }} name="links" hint="linksHint" />
    <Row label={t('shortcuts')} hint={t('shortcutHint')}>
      <Button id="general-shortcuts" aria-label={t('edit') + ' ' + t('shortcuts')} onClick={showShortcuts}>{t('edit')}</Button>
    </Row>
    <Row label={t('notifications')} hint={t('alerts')}>
      <Switch label={t('notifications')} checked={false} disabled reason={t('soon')} />
    </Row>
  </>
}

/** @param {object} props Controlled shell settings of writing to a chat and reading it, for every engine. */
export function Conversation({ lang, preferences, update }) {
  const t = translate(lang)
  const menu = { t, preferences, update }
  const toggle = (name, hint, help) => <Row label={t(name)} hint={t(hint)} help={help}>
    <Switch id={'general-' + name} label={t(name)} checked={preferences[name]} onChange={value => update({ [name]: value })} />
  </Row>
  return <>
    <SettingGroup title={t('input')}>
      <Menu {...menu} name="busyAction" hint="busyActionHint" help={<SettingGuide name="busy" lang={lang} />} />
      {toggle('suggestions', 'suggestionsHint', <SettingGuide name="suggestion" lang={lang} />)}
    </SettingGroup>
    <SettingGroup title={t('display')}>
      <Menu {...menu} name="transcript" values={LEVELS} hint="transcriptHint" help={<SettingGuide name="steps" lang={lang} />} />
      {preferences.transcript === 'verbose' && <Menu {...menu} name="collapseSteps" />}
      <Menu {...menu} name="foldedReplies" />
      {preferences.transcript !== 'compact' && toggle('codeView', 'codeHint')}
    </SettingGroup>
  </>
}
