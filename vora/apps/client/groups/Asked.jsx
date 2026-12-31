/** What a partner's work asks the user: a card under the message by which the partner took it on, and a line in its place once answered. */
import React, { useEffect, useMemo, useState } from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { Replied } from '../conversation/Question.jsx'
import { MarkdownText } from '../conversation/Text.jsx'
import { Approval, Settled } from '../conversation/Approval.jsx'
import { AskQuestion, Asks, Frame, useAskWords } from '../conversation/Ask.jsx'
import { useAsks } from '../conversation/asks.mjs'
import { asksOf } from './state.mjs'

/** What the work under a message waits for, and what became of what it asked before. */
export function Asked({ work, t, act, request }) {
  const { asks, settling, settle } = useAsks(asksOf(work), work.id), given = useMemo(() => ({ allowed: [], settling }), [settling])
  const respond = ({ id, chatId }, answer) => request('partners/respond', { chatId, interactionId: id, answer })
  const reply = async (ask, answer) => {
    try { await respond(ask, answer) } catch (error) {
      act.report(error)
      throw error
    }
  }
  const decide = (ask, outcome, send) => void settle(ask, outcome, send).catch(act.report)
  return <Asks.Provider value={given}>{work.answered.map(row => row.kind === 'question' ? <Replied key={row.id} {...row} />
    : row.kind === 'plan' ? !settling.has(row.id) && <Frame key={row.id} kind="plan" state="started" title={row.title} onLine={() => act.openWork(work)} /> : <Settled key={row.id} row={row} />)}
    {asks.map(({ row: ask, busy, outcome }) => ask.kind === 'question' ? !outcome && <AskQuestion key={ask.id} interaction={ask.interaction} onAnswer={answer => reply(ask, answer)} />
      : ask.kind === 'plan' ? <Plan key={ask.id} {...{ ask, busy, outcome }} onStart={() => decide(ask, 'started', () => request('partners/plan/start', { chatId: ask.chatId, planId: ask.id }))} />
      : <Approval key={ask.id} interaction={{ folder: ask.folder, ...ask.interaction }} outcome={outcome} disabled={busy} onAnswer={decision => decide(ask, decision === 'reject' ? 'rejected' : 'allowed', () => respond(ask, { decision }))} />)}</Asks.Provider>
}

/** A plan of the work. The group has no page for it, so all of it opens in the card. */
function Plan({ ask: { id, plan }, busy, outcome, onStart }) {
  const t = useAskWords(), [open, setOpen] = useState(false)
  return <Frame ask={id} kind="plan" name={t.kinds.plan} title={plan.title} state={outcome ?? 'asking'} stays={false}
    look={<Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.foldPlan : t.viewPlan}</Button>}
    choices={<Button size="sm" variant="primary" aria-disabled={busy || undefined} onClick={busy ? undefined : onStart}>{t.start}</Button>}>
    {open && <div className="gc-plan pc-assistant"><MarkdownText text={plan.text} /></div>}</Frame>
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
