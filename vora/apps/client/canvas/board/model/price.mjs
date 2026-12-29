/** How a price is shown: what one picture costs, the model's price list and this request's sum. */

/** One unit at a discount, rounded up to a whole credit as it is charged. */
export const discounted = (amount, rate) => rate === null ? amount : Math.ceil(Math.round(amount * rate * 10000) / 10000)

/**
 * The number on the button: one picture's price, or the whole sum when references are charged too.
 * @param {{ amount: number, list: number, breakdown: object | null }} quote
 * @returns {{ shown: number, was: number | null, each: boolean }} `was`: the price before the discount, where there is one.
 */
export function priceOf({ amount, list, breakdown }) {
  const each = breakdown?.unit === 'image' && breakdown.unitAmount > 0 && !breakdown.referenceAmount
  const shown = each ? breakdown.unitAmount : amount
  const full = each ? breakdown.unitList : list
  return { shown, was: full > shown ? full : null, each }
}

const same = (a, b) => { const keys = Object.keys(a); return keys.length === Object.keys(b).length && keys.every(key => a[key] === b[key]) }
/** The price list, cheapest first and the price without conditions last; `current` is the one this request is charged at. */
export const pricesOf = ({ prices, conditions }) => prices.map(price => ({ ...price, now: discounted(price.amount, price.rate), current: same(price.conditions, conditions) }))
  .sort((a, b) => !Object.keys(a.conditions).length - !Object.keys(b.conditions).length || a.amount - b.amount
    || Object.values(a.conditions).join(' ').localeCompare(Object.values(b.conditions).join(' '), undefined, { numeric: true }))
