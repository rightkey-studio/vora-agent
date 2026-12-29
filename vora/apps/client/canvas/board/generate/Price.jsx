/** What a press costs, and how that comes about. */
import React, { useEffect, useState } from 'react'
import { useBoard, usePart } from '../context.jsx'
import { priceOf, pricesOf } from '../model/price.mjs'
import { Popup } from './Popup.jsx'
import { credits, discountOf, wordOfValue } from './words.mjs'

const WAIT = 250

/** The price of a request, asked once its settings rest. The last one stays until the next is there; null is a price that could not be read. */
export function useQuote(model, parameters, references) {
  const { generator } = useBoard()
  const [quote, setQuote] = useState(null)
  const round = usePart(generator, state => state.round)
  const asked = model && parameters ? JSON.stringify({ model, parameters, references }) : ''
  useEffect(() => {
    if (!asked) { setQuote(null); return }
    let live = true
    const timer = setTimeout(() => { generator.quote(JSON.parse(asked)).then(price => { if (live) setQuote(price) }, () => { if (live) setQuote(null) }) }, WAIT)
    return () => { live = false; clearTimeout(timer) }
  }, [asked, round, generator])
  return quote
}

const specOf = (say, conditions) => Object.values(conditions).map(value => wordOfValue(say, value)).filter(Boolean).join(' ')
const Was = ({ children }) => <s>{children}</s>

function Details({ quote, name }) {
  const { say, generator } = useBoard()
  const balance = usePart(generator, state => state.balance)
  const { breakdown } = quote
  const rows = pricesOf(breakdown)
  const most = Math.max(1, ...rows.map(row => row.amount))
  const off = discountOf(say, breakdown.rate)
  const spec = specOf(say, breakdown.conditions)
  const charged = breakdown.referenceAmount > 0 && breakdown.references > 0
  return <>
    <header><b>{name}</b>{off && <em>{off}</em>}</header>
    {rows.length > 0 && <ul aria-label={say('prices')}>{rows.map(row => <li key={JSON.stringify(row.conditions)} aria-current={row.current || undefined}>
      <span>{specOf(say, row.conditions) || say('otherPrice')}</span><i aria-hidden="true"><i style={{ width: row.amount / most * 100 + '%' }} /></i><span>{credits(row.now)}{row.amount > row.now && <Was>{credits(row.amount)}</Was>}<small>{say('perImage')}</small></span></li>)}</ul>}
    <dl>
      <dt>{spec ? say('unitPriceOf', { spec }) : say('unitPrice')}</dt><dd>{credits(breakdown.unitAmount)}<small>{say('perImage')}</small></dd>
      {charged && <><dt>{say('referenceImages')}</dt><dd><small>+</small>{breakdown.references}<small>×</small>{credits(breakdown.referenceAmount)}<small>{say('perImage')}</small></dd></>}
      <dt>{say('quantity')}</dt><dd><small>×</small>{breakdown.count}<small>{say('images')}</small></dd>
      <dt>{say('total')}</dt><dd><b>{credits(quote.amount)}</b>{quote.list > quote.amount && <Was>{credits(quote.list)}</Was>}<small>{say('credits')}</small></dd>
      {balance !== null && <><dt>{say('balance')}</dt><dd>{credits(balance)}<small>{say('credits')}</small></dd></>}
    </dl>
  </>
}

/** @param {{ quote: object | null, name: string }} props `name`: the model's. */
export function Price({ quote, name }) {
  const { say } = useBoard()
  if (!quote) return <span className="board-price" role="img" aria-label={say('priceUnknown')}>--</span>
  const { shown, was, each } = priceOf(quote)
  const face = <>{credits(shown)}<small>{say(each ? 'creditsEach' : 'credits')}</small>{was !== null && <Was>{credits(was)}</Was>}</>
  const said = say(each ? 'priceEach' : 'priceTotal', { amount: credits(shown) })
  if (!quote.breakdown) return <span className="board-price" role="img" aria-label={said}>{face}</span>
  return <Popup label={say('pricing')} value={said} chip="board-price" sheet="board-pricing" end face={face}>{() => <Details {...{ quote, name }} />}</Popup>
}
