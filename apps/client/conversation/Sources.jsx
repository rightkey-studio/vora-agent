/** Where an answer comes from, under it. The marks lie on each other; opened, each goes to the row it stands for. After SourceStack of React Bits. */
import React, { useContext, useEffect, useId, useMemo, useState } from 'react'
import { LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { useGeneral } from '../general/index.jsx'
import { openLinked } from './references.jsx'
import { ReplyContext, useOpenFile } from './ReplyFile.jsx'
import { sourcesOf } from './sources.mjs'
import './sources.css'

const words = {
  zh: { title: '来源', count: number => `${number} 个来源`, web: '网页', file: '本地文件', talk: '其他对话', rest: number => `其余 ${number} 个`, gone: '对话已不存在', atRoot: '项目根目录' },
  en: { title: 'Sources', count: number => `${number} ${number === 1 ? 'source' : 'sources'}`, web: 'Web pages', file: 'Local files', talk: 'Other chats', rest: number => `${number} more`, gone: 'This chat no longer exists', atRoot: 'Project root' },
}
const KINDS = ['web', 'file', 'talk']
/** So many of a kind are listed before the rest is folded. */
const LISTED = 3
const PILED = 4

const Mark = ({ row, about }) => <span className="pc-source-mark" data-kind={row.kind}>{row.kind === 'web' ? row.note[0].toUpperCase()
  : row.kind === 'talk' ? about?.partner ? <PartnerAvatar partner={about.partner} /> : <Icon name="message" size={13} /> : <Icon name="note" size={13} />}</span>

/** What the conversations among them are called now; null for one that is gone. */
function useConversations(rows) {
  const [known, setKnown] = useState({}), ids = rows.filter(row => row.kind === 'talk').map(row => row.id).join()
  useEffect(() => {
    let live = true
    for (const id of ids.split(',').filter(Boolean)) window.vora.request('conversations/get', { chatId: id }).then(({ conversation }) => conversation, () => null)
      .then(conversation => { if (live) setKnown(old => ({ ...old, [id]: conversation })) })
    return () => { live = false }
  }, [ids])
  return known
}

/** @param {object} props `work` are the steps the answer goes back to, `sent` and `folder` as `sourcesOf` takes them; nothing is shown without a source. */
export function Sources({ work, sent, folder, lang }) {
  const t = words[lang], { chatId, notify } = useContext(ReplyContext), rows = useMemo(() => sourcesOf(work, { chatId, folder, sent }), [work, chatId, folder, sent])
  const { openLink } = useGeneral(), openFile = useOpenFile()
  const [open, setOpen] = useState(false), [all, setAll] = useState(() => new Set()), known = useConversations(rows), id = useId(), still = useReducedMotion()
  if (!rows.length) return null
  // One of each kind first, so that the pile already tells what it is made of.
  const pile = [...new Set([...KINDS.map(kind => rows.find(row => row.kind === kind)).filter(Boolean), ...rows])].slice(0, PILED)
  const move = still ? { duration: 0 } : { type: 'spring', duration: .34, bounce: 0 }
  // It is measured only as it opens and closes: the conversation around it moves all the time.
  const moving = { layoutDependency: open, transition: move }
  const mark = row => <motion.span key={row.kind + row.id} layoutId={id + row.kind + row.id} {...moving}><Mark row={row} about={known[row.id]} /></motion.span>
  function look(row) {
    if (row.kind === 'web') openLink(row.href)
    else if (row.kind === 'file') void openFile(row)
    else if (known[row.id] === null) notify(t.gone)
    else openLinked(row.id)
  }
  const titleOf = row => row.kind === 'talk' ? known[row.id]?.title || row.title || t.talk : row.title
  const noteOf = row => row.kind === 'talk' ? known[row.id] === null ? t.gone : [known[row.id]?.partner?.name, known[row.id]?.project].filter(name => name && name !== known[row.id].title).join(lang === 'zh' ? '，' : ', ')
    : row.note || (row.kind === 'file' ? t.atRoot : '')
  return <LayoutGroup id={id}><motion.section layout {...moving} className="pc-sources" data-open={open || undefined} aria-label={t.title} style={{ borderRadius: open ? 16 : 18 }}>
    <motion.button layout="position" {...moving} type="button" className="pc-sources-head" aria-expanded={open} onClick={() => setOpen(!open)}>{!open && <span className="pc-sources-pile">{pile.map(mark)}</span>}<b>{t.count(rows.length)}</b><Icon name="chevronDown" size={14} /></motion.button>
    {open && <div className="pc-sources-body">{KINDS.map(kind => {
      const mine = rows.filter(row => row.kind === kind), folded = mine.length > LISTED + 1 && !all.has(kind)
      return mine.length > 0 && <section key={kind} aria-label={t[kind]}><h4>{t[kind]}</h4>{(folded ? mine.slice(0, LISTED) : mine).map(row => <Tooltip key={row.id} label={row.href ?? null}>
        <button type="button" onClick={() => look(row)}>{mark(row)}<span><b>{titleOf(row)}</b>{noteOf(row) && <small>{noteOf(row)}</small>}</span><Icon name={kind === 'web' ? 'openOutside' : 'chevronRight'} size={14} /></button></Tooltip>)}
        {folded && <button type="button" className="pc-sources-rest" onClick={() => setAll(old => new Set(old).add(kind))}>{t.rest(mine.length - LISTED)}<Icon name="chevronDown" size={12} /></button>}</section>
    })}</div>}
  </motion.section></LayoutGroup>
}
