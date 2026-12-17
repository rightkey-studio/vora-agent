/** User preferences for Vora's task view, keyboard actions and isolated browser. */
import React, { createContext, useContext, useEffect, useState } from 'react'
import { Button, Dialog, Select } from '../../../packages/ui/index.jsx'
import { Browser } from '../workspace/Browser.jsx'
import { labels } from '../workspace/labels.mjs'
import { available, generalSettings, options, shortcutOf, shortcuts } from './preferences.mjs'
import './style.css'

export { generalSettings }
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
  collapse: ['切换侧边栏', 'Toggle sidebar'], settings: ['设置', 'Settings'], newChat: ['新对话', 'New chat'],
  focus: ['聚焦输入框', 'Focus composer'], sendKey: ['发送消息', 'Send message'], sendKeyHint: ['按 Shift + Enter 换行', 'Press Shift + Enter for a new line'],
  enter: ['Enter', 'Enter'], assign: ['添加快捷键', 'Add shortcut'], reset: ['恢复默认', 'Reset defaults'],
  conflict: ['该组合已被使用，请换一个快捷键', 'This shortcut is taken. Try another.'],
  clear: ['清除', 'Clear'], close: ['关闭', 'Close'], listening: ['请按下组合键', 'Press a shortcut'],
  browserError: ['无法打开此网页，请检查地址', 'Could not open this web address'],
}
const translate = lang => key => dictionary[key][lang === 'en' ? 1 : 0]
const GeneralContext = createContext({ preferences: generalSettings() })

/** @returns {object} Live shell preferences used by the conversation. */
export const useGeneral = () => useContext(GeneralContext)

/** Format a stored key code for the shortcut editor and the sidebar. */
export function shortcutLabel(chord) {
  const mac = navigator.platform.includes('Mac')
  return (mac ? '⌘' : 'Ctrl+') + chord.replace(/Key|Digit/u, '').replace('Shift+', mac ? '⇧' : 'Shift+')
}

/** @param {object} props Shell callbacks and persisted preferences. */
export function GeneralProvider({ preferences, toggle, showSettings, notify, children }) {
  const [preview, setPreview] = useState(null)
  const t = translate(preferences.lang)
  useEffect(() => {
    function key(event) {
      if (event.defaultPrevented || document.querySelector('[role=menu],[role=listbox],[role=dialog]')) return
      const chord = shortcutOf(event)
      if (!chord) return
      const action = Object.keys(shortcuts).find(key => preferences.shortcuts[key] === chord)
      if (!action) return
      event.preventDefault()
      if (action === 'collapse') toggle()
      if (action === 'settings') showSettings()
      if (action === 'newChat') document.getElementById('new')?.click()
      if (action === 'focus') document.getElementById('draft')?.focus()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [preferences.shortcuts, toggle, showSettings])
  function openLink(url, workspaceId) {
    if (preferences.links === 'browser') {
      window.vora.request('desktop/openExternal', { url }).catch(() => notify(t('browserError')))
    } else setPreview({ url, workspaceId })
  }
  return <GeneralContext.Provider value={{ preferences, openLink }}>
    {children}
    <Dialog className="general-browser" title={t('sidebar')} closeLabel={t('close')}
      open={!!preview} onOpenChange={open => { if (!open) setPreview(null) }}>
      {preview && <Browser initialURL={preview.url} idPrefix="link-preview" workspaceId={preview.workspaceId} t={labels[preferences.lang]} />}
    </Dialog>
  </GeneralContext.Provider>
}

function Row({ label, hint, children }) {
  return <div className="pref-row general-row"><span>{label}{hint && <small>{hint}</small>}</span><div>{children}</div></div>
}

/** @param {object} props Controlled shell settings. Changes persist through the shell's preference writer. */
export function General({ lang, preferences, update, notify }) {
  const t = translate(lang)
  const [editing, setEditing] = useState(false)
  const [capture, listen] = useState('')
  const mac = navigator.platform.includes('Mac')
  const mod = mac ? '⌘' : 'Ctrl+'
  const reserved = { newChat: mod + 'N', settings: mod + ',' }
  const menu = key => <Row label={t(key)} hint={t(key + 'Hint')}>
    <Select id={'general-' + key} aria-label={t(key)} value={preferences[key]}
      options={options[key].map(value => ({ value, label: value === 'modEnter' ? mod + 'Enter' : t(value) }))}
      onValueChange={value => update({ [key]: value })} />
  </Row>
  function change(key, chord) {
    if (chord && (!available(chord) || Object.entries(preferences.shortcuts).some(([other, value]) => other !== key && value === chord))) {
      notify(t('conflict'))
      return
    }
    update({ shortcuts: { ...preferences.shortcuts, [key]: chord } })
    listen('')
  }
  return <>
    {menu('transcript')}
    {menu('collapseSteps')}
    {menu('foldedReplies')}
    <Row label={t('codeView')} hint={t('codeHint')}>
      <Button id="general-codeView" className="pref-switch" role="switch" aria-label={t('codeView')}
        aria-checked={preferences.codeView} onClick={() => update({ codeView: !preferences.codeView })}><span /></Button>
    </Row>
    <Row label={t('shortcuts')} hint={t('shortcutHint')}>
      <Button id="general-shortcuts" onClick={() => setEditing(true)}>{t('edit')}</Button>
    </Row>
    {menu('links')}
    {menu('busyAction')}
    <Row label={<>{t('notifications')} <small className="general-badge">{t('soon')}</small></>} hint={t('alerts')}>
      <Button role="switch" aria-label={t('notifications')} aria-checked={false} className="pref-switch" disabled><span /></Button>
    </Row>
    <Dialog title={t('shortcuts')} closeLabel={t('close')} open={editing} onOpenChange={open => { setEditing(open); listen('') }}
      footer={<Button onClick={() => { update({ shortcuts: { ...shortcuts }, sendKey: 'enter' }); listen('') }}>{t('reset')}</Button>}>
      {Object.entries(preferences.shortcuts).map(([key, value]) => <Row key={key} label={t(key)} hint={reserved[key]}>
        <Button id={'shortcut-' + key} aria-pressed={capture === key} onClick={() => listen(capture === key ? '' : key)}
          onBlur={() => listen('')} onKeyDown={event => {
            if (capture !== key || event.isComposing || event.keyCode === 229 || ['Tab', 'Escape'].includes(event.key)) return
            event.preventDefault()
            if (['Meta', 'Control', 'Shift', 'Alt'].includes(event.key)) return
            const chord = shortcutOf(event)
            if (chord) change(key, chord)
          }}>{capture === key ? t('listening') : value ? <kbd>{shortcutLabel(value)}</kbd> : t('assign')}</Button>
        {value && <Button size="sm" variant="ghost" onClick={() => change(key, '')}>{t('clear')}</Button>}
      </Row>)}
      {menu('sendKey')}
    </Dialog>
  </>
}
