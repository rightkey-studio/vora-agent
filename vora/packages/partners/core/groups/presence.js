// Who has their hands full (GroupPresence): a partner whose primary model is on
// something, in its own chat or in a project conversation, or has something in
// line that will go by itself. Its quick replies do not count: they take a moment.

/** @implements {import('./interface.js').GroupPresence} */
export class PartnerPresence {
  /** @param {{ conductor: import('../engine/conductor.js').PartnerConductor }} options */
  constructor({ conductor }) {
    this.conductor = conductor
    this.listeners = new Set()
    // Partners seen at work whose end nobody was told yet.
    this.working = new Set()
    this.checking = false
    this.stopObserving = conductor.observe(chatId => this.look(chatId))
  }

  busy(partnerId) {
    const { conductor } = this
    const { registry } = conductor
    const inLine = sessionId => { const { paused, inputs } = registry.queue(sessionId); return !paused && inputs.length > 0 }
    if (conductor.statesOf(partnerId).some(state => conductor.turnUnderWay(state) || !conductor.isPaused(state) && inLine(state.sessionId))) return true
    return [...conductor.opening.keys()].some(chatId => (registry.isTask(chatId) ? registry.task(chatId).partnerId : chatId) === partnerId && conductor.departing(chatId))
  }

  onIdle(listener) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  look(chatId) {
    const { registry } = this.conductor
    const partnerId = registry.isTask(chatId) ? registry.task(chatId).partnerId : chatId
    if (partnerId && registry.db.one('SELECT 1 FROM partner_profiles WHERE id = ?', partnerId) && this.busy(partnerId)) this.working.add(partnerId)
    if (this.checking || !this.working.size) return
    this.checking = true
    // Between two inputs the partner looks free for a moment.
    queueMicrotask(() => {
      this.checking = false
      if (this.conductor.closed) return
      for (const id of this.working) if (!this.busy(id)) {
        this.working.delete(id)
        for (const listener of this.listeners) listener(id)
      }
    })
  }

  close() { this.stopObserving() }
}
