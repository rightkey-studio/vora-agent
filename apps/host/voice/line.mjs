/**
 * One download at a time. The lowest rank goes first, also before one under way: that one gives its turn up and waits for the next.
 * @returns {(rank: number, first?: boolean) => { readonly first: boolean, turn: () => Promise<AbortSignal>, leave: () => void }} Lines up, with `first`
 *   before all who are there. `turn` resolves when it is this one's turn, with a signal that aborts when the turn is lost; then `turn` is asked
 *   again. Whoever lined up leaves in the end.
 */
export function createLine() {
  const places = []
  let now = null, front = 0
  function settle() {
    const next = places.toSorted((a, b) => a.rank - b.rank)[0] ?? null
    if (next === now) return
    now?.wait()
    now = next
    now?.begin()
  }
  return (rank, first = false) => {
    let turn = Promise.withResolvers(), lost
    const place = {
      rank: first ? --front : rank,
      begin() { lost = new AbortController(); turn.resolve(lost.signal) },
      wait() { turn = Promise.withResolvers(); lost.abort() },
    }
    places.push(place)
    settle()
    return {
      get first() { return now === place },
      turn: () => turn.promise,
      leave() {
        places.splice(places.indexOf(place), 1)
        if (now === place) now = null
        settle()
      },
    }
  }
}
