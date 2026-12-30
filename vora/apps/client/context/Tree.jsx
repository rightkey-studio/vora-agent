/** A tree whose order is the order things are sent or stored in. What a row holds is read under it, or beside the tree where there is room. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ClippedText, Input, ScrollArea, Select } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { OWNER, writable } from './parts.mjs'
import { Help, Rows, Shipped, Small, useShared } from './shared.jsx'
import { Words } from './Words.jsx'
import { count, share } from './words.mjs'

const ROOM = 720
/** What the list can be narrowed to. */
const SHOW = {
  all: () => true, can: row => (writable(row) || Boolean(row.choices)) && !OWNER[row.change].system,
  system: row => Boolean(OWNER[row.change]?.system), edited: row => Boolean(row.edited),
}
/** The rows that pass, each with the branches that lead to it. */
function kept(rows, pass) {
  return rows.flatMap(row => {
    const children = row.children && kept(row.children, pass)
    return children?.length ? [{ ...row, children, found: true }] : pass(row) ? [row] : []
  })
}
const flat = (rows, open, forced, depth = 0, parent = '', kind) => rows.flatMap(row => {
  const key = parent + '/' + row.id, own = row.kind ?? kind, shown = open.has(key) || Boolean(forced && row.found)
  return [{ row, key, depth, parent, kind: own, shown }, ...(row.children && shown ? flat(row.children, open, forced, depth + 1, key, own) : [])]
})
function locate(rows, key, parent = '') {
  for (const row of rows) {
    const at = parent + '/' + row.id
    if (at === key) return row
    const found = key.startsWith(at + '/') && row.children && locate(row.children, key, at)
    if (found) return found
  }
  return null
}

/**
 * @param {object} props
 * @param {import('./parts.mjs').Part[]} props.rows - the roots; one with a `kind` carries that kind's colour down its branch.
 * @param {number} [props.total] - sizes the shares.
 * @param {boolean} [props.past] - as it was sent with an earlier message: nothing can be changed.
 * @param {{ path: string[] } | null} [props.go] - ids to open and stand on.
 * @param {string | null} [props.lit] - the kind pointed at elsewhere.
 * @param {string[]} [props.start] - roots open from the first.
 * @param {{ tokens: number, name: string, note: string, unseen: boolean }} [props.tail] - what is not in the tree.
 */
export function Tree({ rows, total, past, go, lit, onLit, label, start = [], tail }) {
  const { t } = useShared()
  const box = useRef(null), list = useRef(null)
  const [wide, setWide] = useState(null), [open, setOpen] = useState(() => new Set(start.map(id => '/' + id))), [at, setAt] = useState(null)
  const [only, setOnly] = useState('all'), [query, setQuery] = useState('')
  useLayoutEffect(() => {
    // Hidden behind another tab it has no size, and stays as it was.
    const watch = new ResizeObserver(([entry]) => { if (entry.contentRect.width) setWide(entry.contentRect.width >= ROOM) })
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    if (!go) return
    const keys = go.path.map((_, index) => '/' + go.path.slice(0, index + 1).join('/')), key = keys.at(-1)
    setOnly('all'); setQuery(''); setAt(key); setOpen(old => new Set([...old, ...keys]))
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => list.current?.querySelector(`[data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'center' })))
    return () => cancelAnimationFrame(frame)
  }, [go])
  const firstLeaf = () => {
    const root = rows.find(row => start.includes(row.id) && row.children?.length)
    return root ? `/${root.id}/${root.children[0].id}` : rows[0] ? '/' + rows[0].id : null
  }
  const words = query.trim().toLowerCase(), narrowed = only !== 'all' || Boolean(words)
  const shown = useMemo(() => narrowed ? kept(rows, row => SHOW[only](row) && (!words || `${row.name} ${row.text ?? ''} ${row.path ?? ''}`.toLowerCase().includes(words))) : rows, [rows, only, words])
  const lines = flat(shown, open, narrowed)
  // Beside the tree there is always something to read.
  const standing = at && locate(rows, at) ? at : wide ? firstLeaf() : null, chosen = wide && standing ? locate(rows, standing) : null
  const fold = (key, want) => setOpen(old => { const next = new Set(old); if (want ?? !next.has(key)) next.add(key); else next.delete(key); return next })
  function press({ row, key, shown }) {
    setAt(key)
    if (row.children ? !wide || standing === key || !shown : !wide) fold(key)
  }
  function onKeyDown(event) {
    if (!event.target.classList.contains('ci-row') || event.metaKey || event.ctrlKey || event.altKey) return
    const items = [...list.current.querySelectorAll('.ci-row[data-key]')], index = items.indexOf(event.target), line = lines[index]
    if (!line) return
    const to = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key]
    if (to !== undefined) items[to]?.focus()
    else if (event.key === 'Enter' || event.key === ' ') press(line)
    else if (event.key === 'ArrowRight' && !line.shown && (line.row.children || !wide)) fold(line.key, true)
    else if (event.key === 'ArrowLeft' && line.shown) fold(line.key, false)
    else if (event.key === 'ArrowLeft') items[lines.findIndex(row => row.key === line.parent)]?.focus()
    else return
    event.preventDefault()
  }
  const reached = lines.some(line => line.key === standing)
  return <div ref={box} className="ci-tree" data-wide={wide || undefined}>
    <div className="ci-tree-side">
      <div className="ci-tools">
        <div className="ci-find"><Icon name="search" size={14} /><Input value={query} onChange={event => setQuery(event.target.value)} aria-label={t.searchLabel} placeholder={t.search} />{query && <Small icon="close" size={12} label={t.clear} onClick={() => setQuery('')} />}</div>
        <Select className="ci-only" aria-label={t.only} align="end" value={only} onValueChange={setOnly} options={Object.keys(SHOW).map(value => ({ value, label: t.show[value] }))} />
      </div>
      <ScrollArea className="ci-scroll"><Rows className="ci-rows-box"><ul ref={list} className="ci-rows" role="tree" aria-label={label} onKeyDown={onKeyDown} onPointerLeave={() => onLit?.(null)}>
        {lines.map((line, index) => {
          const { row, key, depth, kind, shown: unfolded } = line, system = OWNER[row.change]?.system, folds = Boolean(row.children) || !wide
          return <li key={key} role="none" data-kind={kind} data-root={depth ? undefined : ''} data-lit={kind && lit === kind ? '' : undefined} style={{ '--depth': depth }}>
            <div role="treeitem" data-menu-row="" className="ci-row" data-key={key} aria-level={depth + 1} aria-expanded={folds ? unfolded : undefined} aria-selected={standing === key} tabIndex={standing === key || !reached && !index ? 0 : -1}
              onClick={() => press(line)} onPointerEnter={() => onLit?.(kind)}>
              <span className="ci-turn">{folds && <Icon name="chevronRight" size={12} />}</span>
              {row.face ?? (row.icon && <Icon name={row.icon} size={16} />)}
              <ClippedText text={row.name} /><Help name={row.name} text={row.about ?? t.help[row.help]} />
              {!row.children && system && <Shipped />}{!past && row.next ? <em>{t.next}</em> : row.edited && !past && <em>{t.edited}</em>}{row.warn && <em data-warn="">{row.warn}</em>}
              {!past && writable(row) && !system && <Icon className="ci-mark" name="edit" size={12} aria-hidden={undefined} role="img" aria-label={t.canEdit} />}
              <small>{row.off ?? row.value ?? (row.tokens !== undefined ? count(row.tokens) : '')}</small>{total && <i>{depth ? '' : share(row.tokens, total)}</i>}
            </div>
            {!wide && unfolded && !row.children && <Words {...{ row, past }} inline />}
          </li>
        })}
        {tail && !narrowed && <li role="none" className="ci-tail" data-unseen={tail.unseen ? '' : undefined}><div className="ci-row"><span className="ci-turn" /><span>{tail.name}</span><small>{count(tail.tokens)}</small><i>{share(tail.tokens, total)}</i></div><p>{tail.note}</p></li>}
        {!lines.length && <li role="none" className="ci-none">{words ? t.nothing : t.empty[only] ?? t.nothing}</li>}
      </ul></Rows></ScrollArea>
    </div>
    {wide && <ScrollArea className="ci-detail">{chosen ? <Words key={standing} row={chosen} past={past} pick={child => { fold(standing, true); setAt(standing + '/' + child.id) }} /> : <p className="ci-none">{t.pick}</p>}</ScrollArea>}
  </div>
}
