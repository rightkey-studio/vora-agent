/** Taking the events of an open canvas in revision order. */

// Each event is one of three cases for the page:
//   - the next ops event (an agent's batch, or a person's ops elsewhere): its changes go onto the board;
//   - a write this page sent itself: handed back (onOwn), its changes being the server's word;
//   - anything else (a gap in the revisions, a whole save from another window): reread the canvas.
// A write comes back on the stream while its request may still be on the wire, so events are held until
// every write of this page has answered; only then is it known whether one was this page's own.
export function createCanvasFollower({ onOps, onOwn = () => {}, onReload }) {
  let applied = null
  let wire = 0
  const own = new Set(), queue = []
  const pump = () => {
    while (queue.length && applied !== null) {
      const event = queue[0]
      if (event.revision <= applied) { queue.shift(); continue }
      if (event.revision !== applied + 1) { queue.length = 0; onReload('gap'); return }
      // This page's own write come back: its changes are the server's word on what the page sent.
      if (own.delete(event.revision)) {
        queue.shift(); applied = event.revision
        if (event.kind !== 'save') onOwn(event)
        continue
      }
      // Until every write of this page has answered, it is not known whether an event is its own; and
      // an event from elsewhere must be taken in before the page's later write is.
      if (wire > 0) return
      if (event.kind === 'save') { queue.length = 0; onReload('save'); return }
      queue.shift()
      applied = event.revision
      onOps(event)
    }
  }
  return {
    // The revision the canvas was read at (a load or a reload): events at or below it are already shown.
    loaded(revision) { applied = revision; own.clear(); pump() },
    get applied() { return applied },
    receive(event) {
      if (!event || !Number.isInteger(event.revision)) return
      queue.push(event)
      pump()
    },
    // A write of this page goes out, and answers with the revision it made (null: it failed).
    sending() { wire++ },
    answered(revision) {
      wire = Math.max(0, wire - 1)
      if (Number.isInteger(revision) && !(applied !== null && revision <= applied)) own.add(revision)
      pump()
    },
  }
}
