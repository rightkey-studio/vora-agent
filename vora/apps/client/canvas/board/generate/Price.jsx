/** What a press costs, and how that comes about. */
import React, { useEffect, useState } from 'react'
import { Tooltip } from '../../../../../packages/ui/index.jsx'
import { useBoard, usePart } from '../context.jsx'
import { priceOf, pricesOf } from '../model/price.mjs'
import { Popup } from './Popup.jsx'
import { credits, discountOf, wordOfValue } from './words.mjs'

const WAIT = 250

/**
 * The price of a request, asked once its settings rest. The last one stays until the next is there; null is a price that could not be read.
 * @param {object | null} what As `canvas/board/quote` takes it; null while there is nothing to price.
 */
export function useQuote(what) {
  const { generator } = useBoard()
  const [quote, setQuote] = useState(null)
  const round = usePart(generator, state => state.round)
  const asked = what ? JSON.stringify(what) : ''
  useEffect(() => {
    if (!asked) { setQuote(null); return }
    let live = true
    const timer = setTimeout(() => { generator.quote(JSON.parse(asked)).then(price => { if (live) setQuote(price) }, () => { if (live) setQuote(null) }) }, WAIT)
    return () => { live = false; clearTimeout(timer) }
  }, [asked, round, generator])
  return quote
}

// A price for requests that carry a video says only that.
const specOf = (say, { input_video: video, ...others }) => [...Object.values(others).map(value => wordOfValue(say, value)), video === 'true' && say('withVideo')].filter(Boolean).join(' ')
const Was = ({ children }) => <s>{children}</s>

function Details({ quote, name, edits }) {
  const { say, generator } = useBoard()
  const balance = usePart(generator, state => state.balance)
  const { breakdown } = quote
  const rows = pricesOf(breakdown)
  const most = Math.max(1, ...rows.map(row => row.amount))
  const off = discountOf(say, breakdown.rate)
  const spec = specOf(say, breakdown.conditions)
  const video = breakdown.unit === 'second'
  const each = say(video ? 'perSecond' : 'perImage')
  const charged = !video && breakdown.referenceAmount > 0 && breakdown.references > 0
  return <>
    <header><b>{name}</b>{off && <em>{off}</em>}</header>
    {rows.length > 0 && <ul aria-label={say('prices')} data-wide={video || undefined}>{rows.map(row => <li key={JSON.stringify(row.conditions)} aria-current={row.current || undefined}>
      <span>{specOf(say, row.conditions) || say('otherPrice')}</span><i aria-hidden="true"><i style={{ width: row.amount / most * 100 + '%' }} /></i><span>{credits(row.now)}{row.amount > row.now && <Was>{credits(row.amount)}</Was>}<small>{each}</small></span></li>)}</ul>}
    <dl>
      <dt>{spec ? say('unitPriceOf', { spec }) : say('unitPrice')}</dt><dd>{credits(breakdown.unitAmount)}<small>{each}</small></dd>
      {charged && <><dt>{say('referenceImages')}</dt><dd><small>+</small>{breakdown.references}<small>×</small>{credits(breakdown.referenceAmount)}<small>{each}</small></dd></>}
      {video && <><dt>{say('param.seconds')}</dt><dd><small>×</small>{breakdown.seconds}<small>{say(edits ? 'secondsMade' : 'secondsUnit')}</small>
        {breakdown.referenceSeconds > 0 && <><small>+</small>{breakdown.referenceSeconds}<small>{say(edits ? 'secondsGiven' : 'secondsReference')}</small></>}</dd></>}
      <dt>{say('quantity')}</dt><dd><small>×</small>{breakdown.count}<small>{say(video ? 'videos' : 'images')}</small></dd>
      <dt>{say('total')}</dt><dd><b>{credits(quote.amount)}</b>{quote.list > quote.amount && <Was>{credits(quote.list)}</Was>}<small>{say('credits')}</small></dd>
      {balance !== null && <><dt>{say('balance')}</dt><dd>{credits(balance)}<small>{say('credits')}</small></dd></>}
    </dl>
  </>
}

/** @param {{ quote: object | null, name: string, edits?: boolean, waits?: boolean }} props `name`: the model's. `edits`: a video is edited, `waits`: it is still to be chosen. */
export function Price({ quote, name, edits, waits }) {
  const { say } = useBoard()
  if (!quote || quote.refusal) return <Tooltip label={waits ? say('priceWaits') : undefined}><span className="board-price" role="img" aria-label={say(waits ? 'priceWaits' : 'priceUnknown')}>--</span></Tooltip>
  const { shown, was, each } = priceOf(quote)
  const face = <>{credits(shown)}<small>{say(each ? 'creditsEach' : 'credits')}</small>{was !== null && <Was>{credits(was)}</Was>}</>
  const said = say(each ? 'priceEach' : 'priceTotal', { amount: credits(shown) })
  if (!quote.breakdown) return <span className="board-price" role="img" aria-label={said}>{face}</span>
  return <Popup label={say('pricing')} value={said} chip="board-price" sheet="board-pricing" end face={face}>{() => <Details {...{ quote, name, edits }} />}</Popup>
}
