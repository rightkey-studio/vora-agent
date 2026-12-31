// When a partner that is working reads the group: as long after a message as
// the group lets it wait, or as soon as its work is over. What piled up is read
// at once. Nothing here is made up for show: until then it has not read it.

/**
 * Who reads a new message at once. With everybody at work, the one whose turn it is does, so that nobody is left without an answer.
 * @param {{ readers: string[], busy: (partnerId: string) => boolean, waitMinutes: number, order: string[] }} state - `order`: whose turn comes first.
 * @returns {{ now: string[], later: string[] }}
 */
export function whoReadsNow({ readers, busy, waitMinutes, order }) {
  const later = waitMinutes === 0 ? [] : readers.filter(busy)
  if (later.length && later.length === readers.length) later.splice(later.indexOf(order.find(id => later.includes(id)) ?? later[0]), 1)
  return { now: readers.filter(id => !later.includes(id)), later }
}

/**
 * Which partners read what they have not read yet, at `now`.
 * @param {{ partnerId: string, late: boolean, message: { createdAt: number } }[]} unread
 * @param {{ busy: (partnerId: string) => boolean, waitMinutes: number, now: number }} state
 * @returns {{ ready: Map<string, object[]>, nextAt: number | null }} the reads of each, and when the next partner has waited long enough.
 */
export function readable(unread, { busy, waitMinutes, now }) {
  const ready = new Map()
  let nextAt = null
  for (const [partnerId, reads] of Map.groupBy(unread, read => read.partnerId)) {
    const at = Math.min(...reads.map(read => read.message.createdAt)) + waitMinutes * 60_000
    if (at <= now || reads.some(read => !read.late) || !busy(partnerId)) ready.set(partnerId, reads)
    else nextAt = Math.min(nextAt ?? at, at)
  }
  return { ready, nextAt }
}
