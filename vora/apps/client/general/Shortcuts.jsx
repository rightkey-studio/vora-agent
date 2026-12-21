/** The shortcut reference and recorder share the shell's persisted key map. */
import React, { useEffect, useRef, useState } from 'react'
import { Button, Dialog, Input, Select } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { available, nativeMenuShortcut, options, shortcutLabel, shortcutOf, shortcuts } from './preferences.mjs'
import './shortcuts.css'

const labels = {
  title: ['快捷键', 'Keyboard shortcuts'], close: ['关闭快捷键', 'Close shortcuts'],
  find: ['搜索快捷键', 'Search shortcuts'], clear: ['清空搜索', 'Clear search'],
  empty: ['没有匹配的快捷键', 'No matching shortcuts'], app: ['应用操作', 'Application'],
  shortcuts: ['快捷键速查', 'Shortcut reference'], newChat: ['新会话', 'New session'],
  collapse: ['展开 / 收起左侧栏', 'Toggle left sidebar'], search: ['搜索会话', 'Search sessions'],
  addWorkspace: ['添加工作区', 'Add workspace'], rename: ['重命名会话', 'Rename session'],
  settings: ['打开设置', 'Open settings'], openLocal: ['在本地打开', 'Open locally'],
  toggleRight: ['展开 / 收起右侧栏', 'Toggle right sidebar'], split: ['切换分栏', 'Toggle split view'],
  fullscreen: ['切换全屏', 'Toggle full screen'], closePage: ['关闭页面', 'Close page'],
  refreshPage: ['刷新页面', 'Refresh page'], browser: ['打开浏览器', 'Open browser'],
  files: ['打开文件', 'Open files'], terminal: ['打开终端', 'Open terminal'],
  focus: ['聚焦输入框', 'Focus composer'], sendKey: ['发送消息', 'Send message'],
  input: ['消息输入', 'Message input'], menus: ['菜单与弹层', 'Menus and dialogs'],
  move: ['移动菜单选择', 'Move menu selection'], select: ['选择菜单项', 'Select menu item'],
  dismiss: ['关闭菜单或顶层弹窗', 'Close menu or dialog'], newline: ['换行', 'Insert line break'],
  queue: ['繁忙时排队发送', 'Queue while busy'], steer: ['繁忙时插话', 'Steer while busy'],
  command: ['打开命令菜单', 'Open command menu'], mention: ['提及文件', 'Mention a file'],
  zoomIn: ['放大界面', 'Zoom in'], zoomOut: ['缩小界面', 'Zoom out'], zoomReset: ['恢复默认缩放', 'Reset zoom'],
  unbound: ['暂无快捷键', 'Unassigned'], listen: ['按下快捷键', 'Press a shortcut'],
  help: ['松开组合键即保存，按 Esc 退出录制。', 'Release to save. Press Esc to cancel.'],
  native: [keys => '应用菜单始终保留 ' + keys, keys => 'The application menu keeps ' + keys],
  edit: [name => '修改“' + name + '”的快捷键', name => 'Edit shortcut for ' + name],
  conflict: [name => '已被“' + name + '”占用', name => 'Already assigned to “' + name + '”'],
  invalid: ['此组合不可用，请换一个快捷键。', 'This shortcut is unavailable. Try another.'],
  remove: ['移除', 'Remove'], reset: ['恢复默认', 'Restore default'],
  resetAll: ['恢复全部默认', 'Restore all defaults'], confirm: ['恢复全部默认快捷键？', 'Restore all default shortcuts?'],
  description: ['这会恢复所有已修改和移除的快捷键，保留当前发送方式。', 'Restore all changed and removed shortcuts. Your send preference will stay the same.'],
  cancel: ['取消', 'Cancel'], count: [n => n + ' 项已自定义', n => n + ' customized'],
}

const modifiers = ['Control', 'Meta', 'Shift', 'Alt', 'AltGraph']
const normalize = text => text.toLowerCase().replaceAll('⌘', 'cmd').replaceAll('⌥', 'alt')
  .replaceAll('⇧', 'shift').replaceAll('⌃', 'ctrl').replace(/[\s+]+/gu, '')

/** @param {object} props Live bindings, composition guard and preference writer. */
export function Shortcuts({ open, onOpenChange, preferences, update, composing }) {
  const { lang, shortcuts: bindings, sendKey, busyAction } = preferences
  const t = key => labels[key][lang === 'en' ? 1 : 0]
  const [query, setQuery] = useState('')
  const [recording, setRecording] = useState('')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const search = useRef(null)
  const pending = useRef(null)
  const mac = navigator.platform.includes('Mac')
  const mod = mac ? '⌘ ' : 'Ctrl+'
  const sends = { enter: 'Enter', modEnter: mod + 'Enter' }
  const actions = Object.keys(shortcuts)
  const changed = actions.filter(key => bindings[key] !== shortcuts[key]).length
  const fixed = {
    zoomIn: mod + '+', zoomOut: mod + '−', zoomReset: mod + '0',
    sendKey: sends[sendKey], newline: mac ? '⇧ Enter' : 'Shift+Enter',
    ...(sendKey === 'enter' && { [busyAction === 'steer' ? 'queue' : 'steer']: sends.modEnter }),
    command: '/', mention: '@', move: '↑ ↓', select: 'Enter', dismiss: 'Esc',
  }
  const groups = {
    app: [...actions, 'zoomIn', 'zoomOut', 'zoomReset'],
    input: ['sendKey', 'newline', 'queue', 'steer', 'command', 'mention'].filter(key => key in fixed),
    menus: ['move', 'select', 'dismiss'],
  }
  function record(key) {
    pending.current = null
    setRecording(key)
    setError('')
  }
  function assign(chord) {
    const owner = chord && actions.find(key => key !== recording && bindings[key] === chord)
    if (owner) return setError(t('conflict')(t(owner)))
    if (chord && !available(chord, recording)) return setError(t('invalid'))
    update({ shortcuts: { ...bindings, [recording]: chord } })
    record('')
    document.getElementById('shortcut-' + recording)?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!open) return
    const focus = requestAnimationFrame(() => {
      if (!document.querySelector('.vora-shortcuts [aria-pressed=true]')) search.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(focus)
  }, [open])
  useEffect(() => {
    if (!open) return
    function escape(event) {
      if (event.key !== 'Escape' || confirm || document.querySelector('[role=listbox]')) return
      const ime = composing.current || event.isComposing || event.keyCode === 229
      if (!recording && !ime) return
      event.stopPropagation()
      if (!ime) { event.preventDefault(); record('') }
    }
    function release() { pending.current = null }
    window.addEventListener('keydown', escape, true)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('blur', release)
    }
  }, [open, composing, recording, confirm])

  function capture(event) {
    if (!recording || event.key === 'Tab') return
    if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229 ||
        event.getModifierState('AltGraph')) {
      pending.current = null
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (modifiers.includes(event.key) || event.repeat) return
    const chord = shortcutOf(event)
    if (pending.current || !chord || !available(chord, recording)) {
      pending.current = null
      setError(t('invalid'))
      return
    }
    setError('')
    pending.current = { chord, code: event.code }
  }
  function release(event) {
    const value = pending.current
    if (!value || event.code !== value.code) return
    pending.current = null
    if (!composing.current && !event.nativeEvent.isComposing && event.keyCode !== 229) assign(value.chord)
  }
  function row(key) {
    const text = t(key)
    const value = fixed[key] ?? shortcutLabel(bindings[key])
    const name = 'shortcut-' + key
    const active = recording === key
    if (key === 'sendKey') return <li className="shortcut-row" key={key}>
      {text}<Select id="general-sendKey" aria-label={text} value={sendKey} onValueChange={sendKey => update({ sendKey })}
        options={options.sendKey.map(value => ({ value, label: sends[value] }))} />
    </li>
    if (key in fixed) return <li className="shortcut-row" key={key}>{text}<kbd>{value}</kbd></li>
    return <li key={key} className="shortcut-edit" onBlur={event => {
      if (active && !event.currentTarget.contains(event.relatedTarget)) record('')
    }}>
      <Button variant="ghost" id={name} className="shortcut-row" aria-pressed={active}
        aria-label={t('edit')(text)} onClick={event => {
          event.currentTarget.focus({ preventScroll: true })
          record(active ? '' : key)
        }} onKeyDown={active ? capture : undefined} onKeyUp={active ? release : undefined}>
        <span>{text}</span><kbd>{active ? t('listen') : value || t('unbound')}</kbd>
      </Button>
      {active && <div className="shortcut-tools" onMouseDown={event => event.preventDefault()}>
        {bindings[key] && <Button id={name + '-clear'} size="sm" variant="ghost" onClick={() => assign('')}>{t('remove')}</Button>}
        {bindings[key] !== shortcuts[key] && <Button id={name + '-reset'} size="sm" variant="ghost" onClick={() => assign(shortcuts[key])}>{t('reset')}</Button>}
        {error ? <small role="alert">{error}</small> : <small>{t('help')}</small>}
        {nativeMenuShortcut(shortcuts[key]) && <small>{t('native')(shortcutLabel(shortcuts[key]))}</small>}
      </div>}
    </li>
  }
  const needle = normalize(query)
  const sections = Object.entries(groups).map(([group, keys]) => {
    const matches = keys.filter(key => [...labels[key], key, fixed[key] ?? shortcutLabel(bindings[key])].some(value => normalize(value).includes(needle)))
    return matches.length > 0 && <section key={group} aria-label={t(group)}>
      {group !== 'app' && <h3>{t(group)}</h3>}
      <ul>{matches.map(row)}</ul>
    </section>
  })
  return <Dialog className="vora-shortcuts" title={t('title')} closeLabel={t('close')} closeButton open={open}
    onOpenChange={next => { record(''); setQuery(''); setConfirm(false); onOpenChange(next) }}
    footer={<>
      <Button id="shortcuts-reset" variant="ghost" disabled={!changed} onClick={() => { record(''); setConfirm(true) }}>
        <Icon name="refresh" size={12} absoluteStrokeWidth={false} />{t('resetAll')}
      </Button>
      {changed > 0 && <small>{t('count')(changed)}</small>}
    </>}>
    <div className="shortcut-search">
      <Icon name="search" size={14} absoluteStrokeWidth={false} />
      <Input type="search" id="shortcuts-search" ref={search} placeholder={t('find')} aria-label={t('find')}
        value={query} onChange={event => setQuery(event.target.value)} />
      {query && <Button variant="ghost" size="icon" aria-label={t('clear')} onClick={() => {
        setQuery(''); search.current.focus()
      }}><Icon name="close" size={12} /></Button>}
    </div>
    <div className="shortcut-list">{sections.some(Boolean) ? sections : <p role="status">{t('empty')}</p>}</div>
    <Dialog className="shortcut-confirm" title={t('confirm')} open={confirm} onOpenChange={setConfirm} description={t('description')} closeLabel={t('close')}
      footer={<>
        <Button onClick={() => setConfirm(false)}>{t('cancel')}</Button>
        <Button id="shortcuts-confirm" variant="primary" onClick={() => {
          update({ shortcuts: { ...shortcuts } })
          setConfirm(false)
          search.current?.focus()
        }}>{t('resetAll')}</Button>
      </>} />
  </Dialog>
}
