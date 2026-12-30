/** What a partner's work asks the user: a small card under the message by which the partner took it on, and a line in its place once answered. */
import React, { useEffect, useState } from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { Question, Replied } from '../conversation/Question.jsx'
import { MarkdownText } from '../conversation/Text.jsx'
import { bareCommand, seen, toolArguments, toolKind } from '../conversation/work-text.mjs'
import { useSettle } from './parts.jsx'
import { asksOf } from './state.mjs'

// What an engine asks to do begins its reason (conductor), and names what it is about.
const WANTS = { 命令: 'command', 网址: 'url', 路径: 'path', 文件: 'files' }

// How DSH says in the reason that a call leaves the sandbox, before why.
const ESCALATES = /^escalate sandbox to [\w-]+: /u
const text = value => typeof value === 'string' ? value.trim() : ''

/** What an approval is for: `want` names the kind of act, `what` is the act itself, `aim` the partner's words for it, `why` its reason and `outside` that it leaves the sandbox. */
export function wantOf({ reason, toolName, call }) {
  const given = seen(text(reason)), why = given.replace(ESCALATES, ''), outside = why !== given
  const [, about, named] = /^(命令|网址|路径|文件)：([\s\S]+)$/u.exec(why) ?? []
  if (about) return { want: WANTS[about], what: named, aim: '', why: '', outside }
  const step = { use: { content: call } }
  const kind = call ? toolKind(step) : 'use'
  const args = call ? toolArguments(step) : {}
  const [want, what] = kind === 'run' ? ['command', bareCommand(args.command)] : kind === 'open' ? ['url', text(args.url)]
    : ['write', 'edit'].includes(kind) ? ['files', text(args.file_path ?? args.path)] : ['read', 'search'].includes(kind) ? ['path', text(args.file_path ?? args.path)] : ['other', '']
  // Nothing says in a word what it is about, so all it was called with is shown.
  if (!what) return { want: 'other', what: [toolName, Object.keys(args).length > 0 && JSON.stringify(args, null, 2)].filter(Boolean).join('\n'), aim: '', why, outside }
  const aim = kind === 'run' ? text(args.description) : ''
  return { want, what, aim, why: why === aim ? '' : why, outside }
}

/** The partner's own words for it, where it has any. */
const gistOf = ({ want, aim, why }) => aim || (want === 'other' ? why : '')

/** What was allowed or refused, on one line: a reason says more of it than a path does. */
const nameOf = row => { const { aim, why, what } = wantOf(row); return aim || why || what.split('\n', 1)[0] }

/** What the work under a message waits for, and what became of what it asked before. */
export function Asked({ work, t, act, request }) {
  const reply = async ({ id, chatId }, answer) => {
    try { await request('partners/respond', { chatId, interactionId: id, answer }) } catch (error) {
      act.report(error)
      throw error
    }
  }
  return <>{work.answered.map(row => row.kind === 'question' ? <Replied key={row.id} {...row} />
    : <div key={row.id} className="pc-decision" data-kind="approval" data-outcome={row.outcome ?? 'allowed'}><Icon name={row.outcome === 'rejected' ? 'close' : 'check'} size={14} />
      <span>{t.decided(row.kind === 'plan' ? 'started' : row.outcome, row.by)}{row.kind === 'plan' ? row.title : nameOf(row)}</span></div>)}
    {asksOf(work).map(ask => ask.kind === 'question' ? <Question key={ask.id} interaction={ask.interaction} onAnswer={answer => reply(ask, answer)} /> : <Permission key={ask.id} {...{ ask, t, act, request }} />)}</>
}

/** A permission or a plan: what it is for and the answers. The rest is one press away. */
function Permission({ ask, t, act, request }) {
  const [open, setOpen] = useState(false)
  const [busy, settle] = useSettle(act.report)
  const { id, kind, chatId, interaction, plan, folder } = ask
  const wanted = kind === 'plan' ? null : wantOf(interaction), gist = wanted && gistOf(wanted)
  const respond = decision => settle(() => request('partners/respond', { chatId, interactionId: id, answer: { decision } }))
  const button = (label, run, variant) => <Button size="sm" variant={variant} aria-disabled={busy || undefined} onClick={busy ? undefined : run}>{label}</Button>
  const fold = kind === 'plan' ? open ? t.foldPlan : t.showPlan : null
  return <section className="pc-card gc-want" data-ask={id} aria-label={t.asksFor[kind]}>
    <header><h3 className="pc-card-title">{kind === 'plan' ? plan.title : gist ? gist === wanted.aim ? t.aimsTo(gist) : gist : t.wantsTo[wanted.want]}</h3>
      <div className="pc-card-actions">{kind === 'plan' ? button(t.start, () => settle(() => request('partners/plan/start', { chatId, planId: id })), 'primary')
        : <>{button(t.reject, () => respond('reject'))}{button(t.allow, () => respond('allow'), 'primary')}</>}</div></header>
    <button type="button" className="gc-fold" aria-expanded={open} onClick={() => setOpen(!open)}>{fold ? <span>{fold}</span> : <code>{wanted.what}</code>}<Icon name="chevronDown" size={14} /></button>
    {open && (kind === 'plan' ? <div className="gc-plan pc-assistant"><MarkdownText text={plan.text} /></div>
      : <div className="gc-more">{folder && <p><b>{t.folder}</b><code>{folder}</code></p>}{wanted.why && wanted.why !== gist && <p><b>{t.why}</b>{wanted.why}</p>}{wanted.outside && <p>{t.outside}</p>}</div>)}
  </section>
}

// Of a card, this much is enough to have seen it.
const SEEN = .6

/**
 * How many of the cards are out of sight, and the way to the nearest.
 * @param {object} options
 * @param {{ current: Element }} options.view What scrolls. @param {{ current: Element }} options.dock What lies over its lower end.
 * @param {object[]} options.asks As `asksOf` gives them. @param {number} options.rows How many messages are loaded: a card may come with them.
 * @param {(messageId: string) => void} options.jump Goes to a message that is not loaded.
 */
export function useUnseen({ view, dock, asks, rows, jump }) {
  const [away, setAway] = useState([]), names = asks.map(ask => ask.id).join()
  useEffect(() => {
    if (!names) return setAway([])
    const nodes = new Map([...view.current.querySelectorAll('[data-ask]')].map(node => [node.dataset.ask, node]))
    // Said longer ago than what is loaded.
    const ways = new Map(asks.map(({ id }) => [id, nodes.has(id) ? null : 'up'])), tell = () => setAway([...ways].filter(([, way]) => way))
    const watch = new IntersectionObserver(entries => {
      // A card taller than the view is in sight when it fills half of it.
      for (const { target, intersectionRatio, intersectionRect: part, boundingClientRect: box, rootBounds: room } of entries) {
        ways.set(target.dataset.ask, intersectionRatio > SEEN || part.height > room.height / 2 ? null : box.top < room.top ? 'up' : 'down')
      }
      tell()
    }, { root: view.current, rootMargin: `0px 0px -${dock.current.offsetHeight}px 0px`, threshold: [0, .2, .3, .4, .5, SEEN, .8, 1] })
    for (const node of nodes.values()) watch.observe(node)
    tell()
    return () => watch.disconnect()
  }, [names, rows])
  // Upwards the nearest is the last one, downwards the first.
  const above = away.findLast(([, way]) => way === 'up'), [next, way] = above ?? away[0] ?? []
  const reach = () => {
    const node = view.current.querySelector(`[data-ask="${CSS.escape(next)}"]`)
    if (!node) return jump(asks.find(ask => ask.id === next).work.messageId)
    node.scrollIntoView({ block: node.offsetHeight > view.current.clientHeight * .7 ? 'start' : 'center', behavior: still() ? 'auto' : 'smooth' })
    node.dataset.found = ''
    setTimeout(() => delete node.dataset.found, 1600)
  }
  return { count: away.length, way, reach }
}
