/** Vora Assistant change watcher, disposed by the mounted news page. */
export function watchChanges({ readVersion, refresh, onError }) {
  var stopped = false, running = false, pending = false, version, loaded = false, needsRefresh = false, timer, controller
  async function check() {
    if (stopped || document.visibilityState === 'hidden') return
    if (running) { pending = true; return }
    running = true
    window.clearTimeout(timer)
    controller = new AbortController()
    var signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
    try {
      var next = await readVersion(signal)
      signal.throwIfAborted()
      if (!Number.isSafeInteger(next) || next < 0) throw new Error('invalid app change cursor')
      if (!loaded || needsRefresh || next !== version) {
        await refresh(signal, { initial: !loaded })
        signal.throwIfAborted()
        // A watermark acknowledges rendered data, never just a successful version probe.
        version = next
        loaded = true
        needsRefresh = false
      }
    } catch (error) {
      if (!stopped && !controller.signal.aborted) { needsRefresh = true; onError?.(error) }
    } finally {
      running = false
      if (!stopped) {
        var delay = pending ? 0 : 1000
        pending = false
        timer = window.setTimeout(check, delay)
      }
    }
  }
  function visibilityChanged() {
    if (document.visibilityState === 'hidden') { controller?.abort(); window.clearTimeout(timer) }
    else check()
  }
  function stop() {
    stopped = true
    controller?.abort()
    window.clearTimeout(timer)
    window.removeEventListener('focus', check)
    document.removeEventListener('visibilitychange', visibilityChanged)
  }
  window.addEventListener('focus', check)
  document.addEventListener('visibilitychange', visibilityChanged)
  check()
  return stop
}
