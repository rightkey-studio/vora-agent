/** @returns {object[]} The messages with those of a page, each once, in the order they were said. */
export function mergePage(messages, page) {
  const byId = new Map(messages.map(row => [row.id, row]))
  for (const row of page) byId.set(row.id, row)
  return [...byId.values()].sort((a, b) => a.seq - b.seq)
}
