/** The small parts the context view and the developer tools are both made of. */
import React, { createContext, useContext, useMemo } from 'react'
import { Button, HelpTip, MenuHighlight, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { ReplyContext } from '../conversation/ReplyFile.jsx'
import { copies } from './words.mjs'
import './context.css'

const Shared = createContext(null)
/** @returns {{ t: object, lang: string, notify: (text: string) => void }} */
export const useShared = () => useContext(Shared)

/** Gives everything inside the words, the toasts, and what Markdown needs outside a conversation: its files are only named. */
export function SharedProvider({ lang, notify, children }) {
  const t = copies[lang]
  const value = useMemo(() => ({ t, lang, notify }), [t, lang, notify])
  const reply = useMemo(() => ({ t: t.reply, notify, fileOf: () => null }), [t, notify])
  return <Shared.Provider value={value}><ReplyContext.Provider value={reply}>{children}</ReplyContext.Provider></Shared.Provider>
}

/** Rows that are pressed, over the one hover ground they share. Rows carry `data-menu-row`; 4px stay free between any two. */
export const Rows = ({ className = '', children }) => <div className={'ci-hover ' + className}><MenuHighlight />{children}</div>

export const Small = ({ icon, label, size = 16, ...props }) => <Tooltip label={label} side="bottom"><Button size="icon" variant="ghost" aria-label={label} {...props}><Icon name={icon} size={size} /></Button></Tooltip>

/** The question mark after a name. It never presses what it stands in. */
export function Help({ name, text }) {
  const { t } = useShared()
  return text ? <span className="ci-help" onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}><HelpTip label={t.helpOf(name)}>{text}</HelpTip></span> : null
}

/** The red mark of what came with the app. */
export const Shipped = () => <em className="ci-tag"><Icon name="alert" size={12} />{useShared().t.shipped}</em>

/** Somewhere else in the app. */
export const Jump = ({ children, ...props }) => <Button size="sm" variant="ghost" className="ci-jump" {...props}>{children}<Icon name="chevronRight" size={12} /></Button>
