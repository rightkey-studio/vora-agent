/** User preferences for Vora's task view, keyboard actions and isolated browser. */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Button, Dialog, Select } from '../../../packages/ui/index.jsx'
import { Browser } from '../workspace/Browser.jsx'
import { labels } from '../workspace/labels.mjs'
import { generalSettings, nativeMenuShortcut, options, shortcutOf, shortcuts } from './preferences.mjs'
import { Shortcuts } from './Shortcuts.jsx'
import './style.css'

export { generalSettings, shortcutLabel } from './preferences.mjs'
const dictionary = {
  transcript: ['工作步骤展示', 'Work details'], transcriptHint: ['选择希望看到多少工具调用细节', 'Choose how much detail to show for tool calls'],
  detailed: ['详细', 'Detailed'], compact: ['简洁', 'Compact'], standard: ['标准', 'Standard'], verbose: ['完全展开', 'Verbose'],
  collapseSteps: ['工作步骤收起时机', 'Collapse work steps'], collapseStepsHint: ['选择何时自动收起工作步骤', 'Choose when to collapse work steps'],
  completion: ['回答结束后', 'After completion'], nextInput: ['下次有新消息时', 'On next message'],
  foldedReplies: ['收起后显示的回复', 'Replies after collapse'], foldedRepliesHint: ['工作步骤收起后，保留哪些助手回复', 'Choose which replies remain visible'],
  all: ['全部回复', 'All replies'], final: ['仅最终回答', 'Final reply only'],
  codeView: ['显示代码工作视图', 'Show coding view'], codeHint: ['开启后，显示工具调用轨迹和代码编辑差异', 'Show the tool trace and code edit changes'],
  shortcuts: ['快捷键', 'Keyboard shortcuts'], edit: ['编辑快捷键', 'Edit shortcuts'],
  shortcutHint: ['查看和编辑当前可用的快捷键和输入操作', 'View and edit keyboard shortcuts and input actions'],
  links: ['网页链接默认打开方式', 'Open web links in'], linksHint: ['对话中网页链接的打开位置', 'Choose where to open links from a conversation'],
  sidebar: ['应用内侧边栏', 'In-app sidebar'], browser: ['默认浏览器', 'Default browser'],
  busyAction: ['繁忙时的发送行为', 'While the agent is busy'], busyActionHint: ['纯文字消息可用 Ctrl 或 ⌘ 加回车切换发送方式', 'Use Ctrl or ⌘ with Enter for the other action on plain text'],
  queue: ['排队发送', 'Queue'], steer: ['插话', 'Steer'],
  notifications: ['通知', 'Notifications'], soon: ['暂未开放', 'Coming soon'],
  alerts: ['任务完成、伙伴消息时提醒你', 'Alerts when a task finishes or a partner messages you'],
  close: ['关闭', 'Close'],
  browserError: ['无法打开此网页，请检查地址', 'Could not open this web address'],
}
const translate = lang => key => dictionary[key][lang === 'en' ? 1 : 0]
const GeneralContext = createContext({ preferences: generalSettings() })

/** @returns {object} Live shell preferences used by the conversation. */
export const useGeneral = () => useContext(GeneralContext)

/** @param {object} props Shell callbacks and persisted preferences. */
export function GeneralProvider({ preferences, update, onCommand, notify, children }) {
  const [reference, showReference] = useState(false)
  const composing = useRef(false)
  const [preview, setPreview] = useState(null)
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
  function openLink(url, workspaceId) {
    if (preferences.links === 'browser') {
      window.vora.request('desktop/openExternal', { url }).catch(() => notify(t('browserError')))
    } else setPreview({ url, workspaceId })
  }
  return <GeneralContext.Provider value={{ preferences, openLink, showShortcuts: () => showReference(true) }}>
    {children}
    <Dialog className="general-browser" title={t('sidebar')} closeLabel={t('close')}
      open={!!preview} onOpenChange={open => { if (!open) setPreview(null) }}>
      {preview && <Browser initialURL={preview.url} idPrefix="link-preview" workspaceId={preview.workspaceId} t={labels[preferences.lang]} />}
    </Dialog>
    <Shortcuts open={reference} onOpenChange={showReference} {...{ preferences, update, composing }} />
  </GeneralContext.Provider>
}

function Row({ label, hint, children }) {
  return <div className="pref-row general-row"><span>{label}{hint && <small>{hint}</small>}</span><div>{children}</div></div>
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
    {menu('collapseSteps')}
    {menu('foldedReplies')}
    <Row label={t('codeView')} hint={t('codeHint')}>
      <Button id="general-codeView" className="pref-switch" role="switch" aria-label={t('codeView')}
        aria-checked={preferences.codeView} onClick={() => update({ codeView: !preferences.codeView })}><span /></Button>
    </Row>
    <Row label={t('shortcuts')} hint={t('shortcutHint')}>
      <Button id="general-shortcuts" onClick={showShortcuts}>{t('edit')}</Button>
    </Row>
    {menu('links')}
    {menu('busyAction')}
    <Row label={<>{t('notifications')} <small className="general-badge">{t('soon')}</small></>} hint={t('alerts')}>
      <Button role="switch" aria-label={t('notifications')} aria-checked={false} className="pref-switch" disabled><span /></Button>
    </Row>
  </>
}
