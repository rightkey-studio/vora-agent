function visualSnapshot(state, playbackReceivedAt) {
  return Object.freeze({
    ...state,
    playbackReceivedAt,
    tasks: Object.freeze((state.tasks || []).map(task => Object.freeze({ ...task }))),
    taskCounts: Object.freeze({ ...state.taskCounts }),
  })
}

export function createCallVisualService(client, openMain, reportError = error => console.error('[dsh-call visual]', error)) {
  let disposed = false, lastPlaybackAt = 0, playbackReceivedAt = 0
  const observe = state => {
    const sampledAt = state.playbackMeterSupported === true && Number.isFinite(state.playbackLevelAt) && state.playbackLevelAt > 0 ? state.playbackLevelAt : 0
    // Host timestamps identify samples; freshness uses this browser's own clock.
    if (sampledAt !== lastPlaybackAt) {
      lastPlaybackAt = sampledAt
      playbackReceivedAt = sampledAt ? Date.now() : 0
    }
    return visualSnapshot(state, playbackReceivedAt)
  }
  let snapshot = observe(client.snapshot())
  const listeners = new Set()
  const unsubscribe = client.subscribe(() => {
    snapshot = observe(client.snapshot())
    for (const listener of listeners) {
      // A visual subscriber must never interrupt the existing voice observer path.
      try { listener() } catch (error) { reportError(error) }
    }
  })
  const invoke = (name, args) => {
    if (disposed) return Promise.reject(new Error('通话视觉接口已关闭'))
    return client[name](...args)
  }
  const service = Object.freeze({
    version: 3,
    getSnapshot: () => snapshot,
    subscribe: listener => {
      if (disposed) return () => {}
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    start: (attention = 'conversation') => invoke('start', [attention]),
    stop: () => invoke('stop', []),
    mic: () => invoke('mic', []),
    mute: () => invoke('mute', []),
    setAttention: attention => invoke('setAttention', [attention]),
    control: (action, payload = {}) => invoke('control', [action, payload]),
    openMain: () => { if (!disposed) openMain() },
  })
  return { service, dispose() { if (disposed) return; disposed = true; unsubscribe(); listeners.clear() } }
}
