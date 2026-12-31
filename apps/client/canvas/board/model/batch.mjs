/** What one press for several nodes would send and cost. */

/**
 * @param {{ id: string, priced: object }[]} ready
 * @param {Map<string, { amount: number } | { refusal: { reason: string } } | null> | null} prices Null until read; a price that could not be read is null in it.
 * @returns {{ send: { id: string, price: object }[], refused: { id: string, refusal: object }[], unread: boolean, amount: number | null }} `amount` is null while any price is missing, so that nothing is sent at a total nobody was told.
 */
export function batchTotal(ready, prices) {
  if (!prices) return { send: ready.map(({ id }) => ({ id, price: null })), refused: [], unread: false, amount: null }
  const refused = ready.filter(({ id }) => prices.get(id)?.refusal).map(({ id }) => ({ id, refusal: prices.get(id).refusal }))
  const send = ready.filter(({ id }) => !prices.get(id)?.refusal).map(({ id }) => ({ id, price: prices.get(id) ?? null }))
  const unread = send.some(item => !item.price)
  return { send, refused, unread, amount: unread ? null : send.reduce((sum, item) => sum + item.price.amount, 0) }
}
