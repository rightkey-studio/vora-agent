/** Generating every chosen node in one press: how many, what it costs together, and which cannot. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Button, Tooltip } from '../../../../packages/ui/index.jsx'
import { useBoard, usePart } from './context.jsx'
import { Popup } from './generate/Popup.jsx'
import { noticeOf } from './generate/Notice.jsx'
import { credits } from './generate/words.mjs'
import { keysOf } from './keys.mjs'
import { batchTotal } from './model/batch.mjs'

const WAIT = 250

/** The price of each node, asked together once the nodes rest. `prices` is null until all have answered; one that could not be read is null in it. */
function usePrices(ready) {
  const { generator } = useBoard()
  const round = usePart(generator, state => state.round)
  const [again, setAgain] = useState(0)
  const [told, setTold] = useState({ sign: '', prices: null })
  const sign = JSON.stringify(ready.map(({ id, priced }) => [id, priced]))
  useEffect(() => {
    let live = true
    const timer = setTimeout(async () => {
      const prices = await Promise.all(JSON.parse(sign).map(async ([id, priced]) => { try { return [id, await generator.quote(priced)] } catch { return [id, null] } }))
      if (live) setTold({ sign, prices: new Map(prices) })
    }, WAIT)
    return () => { live = false; clearTimeout(timer) }
  }, [sign, round, again, generator])
  return { prices: told.sign === sign ? told.prices : null, retry: () => { setTold({ sign: '', prices: null }); setAgain(old => old + 1) } }
}

/** @param {{ ids: string[], content: object[] }} props `content` changes with what is in the nodes, not with where they are. */
export function Batch({ ids, content }) {
  const board = useBoard()
  const { document, generator, view, account, nameOf, say } = board
  const edges = usePart(document, state => state.edges)
  const settings = usePart(document, state => state.settings)
  const { facts, balance, batching, notices, sending } = usePart(generator, state => state)
  const list = ids.join()
  const { ready, held, running } = useMemo(() => generator.batchOf(ids), [generator, content, edges, settings, facts, list])
  useEffect(() => { void document.readModels(); void generator.credits() }, [document, generator])
  useEffect(() => { generator.learn(ready.flatMap(item => item.sent)) }, [generator, ready])
  const { prices, retry } = usePrices(ready)
  const sum = batchTotal(ready, prices)
  const short = sum.amount !== null && balance !== null && sum.amount > balance
  // Nodes leave the list as they are sent; the button goes on saying what was pressed.
  const last = useRef(sum)
  if (!batching) last.current = sum
  const { send, amount } = last.current
  const blocked = !batching && (!send.length || amount === null || short)

  const press = () => { if (!blocked && !batching) void generator.generateAll(send) }
  const latest = useRef(press)
  latest.current = press
  useLayoutEffect(() => {
    view.set({ press: () => latest.current() })
    return () => view.set({ press: null })
  }, [view])

  if (ready.length + held.length + running < 2) return null
  const failed = ready.filter(({ id }) => notices[id] && !sending[id]).map(({ id }) => ({ id, refusal: notices[id] }))
  const wrong = [...held, ...sum.refused, ...failed.filter(({ id }) => !sum.refused.some(item => item.id === id))]
  const label = !send.length && running ? say('batchRunning', { count: running }) : say('batch', { count: send.length })
  const unread = !batching && sum.unread
  return <>
    {(send.length > 0 || running > 0) && <Tooltip label={amount !== null && send.length ? say('batchTotal', { count: send.length, amount: credits(amount) }) : undefined} keys={keysOf('generate')}>
      <Button variant="primary" className="board-batch" busy={batching || (send.length > 0 && !unread && amount === null)} disabled={blocked && (amount !== null || !send.length || unread)} onClick={press}>{label}{send.length > 0 && amount !== null && <small>{credits(amount)} {say('credits')}</small>}</Button></Tooltip>}
    {unread && <Button variant="ghost" onClick={retry}><Icon name="alert" size={14} />{say('batchNoPrice')}<b>{say('retry')}</b></Button>}
    {short && !batching && <Button variant="ghost" onClick={() => account('credits')}>{say('creditsOut')}<b>{say('topUp')}</b></Button>}
    {wrong.length > 0 && !batching && <Popup label={say('batchHeldTitle')} rows sheet="board-held" face={<><Icon name="alert" size={14} /><span>{say('batchHeld', { count: wrong.length })}</span></>}>
      {close => wrong.map(({ id, refusal }) => { const node = document.node(id); return node && <button key={id} type="button" className="board-model" data-menu-row="" onClick={() => { close(); document.select([id]); view.get().ready.reveal([id]) }}>
        <span><b>{nameOf(node)}</b><small>{noticeOf(refusal, { ...board, id }).words}</small></span></button> })}</Popup>}
  </>
}
