/** A list of the Host's, read once and then followed by long polling, for as long as the window lives. */
const RETRY_MS = 1000

/**
 * @param {object} of
 * @param {(op: string, payload?: object) => Promise<any>} of.request
 * @param {string} of.name `<name>/list` answers with `{ cursor }` and what `load` takes, `<name>/events` with what came after a cursor.
 * @param {(answer: object) => void} of.load Everything anew.
 * @param {(events: object[]) => void} of.take What changed, in order.
 * @param {() => void} of.fail It could not be read; it is tried again.
 * @returns {() => void} Stops following.
 */
export function follow({ request, name, load, take, fail }) {
  let generation = 0
  let hostGeneration
  let disposed = false
  let timer = null
  const current = turn => !disposed && turn === generation

  async function read(turn) {
    const answer = await request(name + '/list')
    if (!current(turn)) return null
    load(answer)
    return answer.cursor
  }
  async function wait(turn, cursor) {
    while (cursor && current(turn)) {
      let result
      try { result = await request(name + '/events', { cursor }) }
      catch (error) {
        if (error.code === 'timeout') continue
        throw error
      }
      if (!current(turn)) return
      if (result.reset) cursor = await read(turn)
      else {
        cursor = result.cursor
        if (result.events.length) take(result.events.map(({ event }) => event))
      }
    }
  }
  function open() {
    clearTimeout(timer)
    const turn = ++generation
    void read(turn).then(cursor => wait(turn, cursor)).catch(() => {
      if (!current(turn)) return
      fail()
      timer = setTimeout(open, RETRY_MS)
    })
  }
  function connect({ type, state, generation: of }) {
    if (state !== 'ready') {
      generation++
      clearTimeout(timer)
      hostGeneration = undefined
      return
    }
    if (type === 'host.status' && of === hostGeneration) return
    hostGeneration = of
    open()
  }
  const unsubscribe = window.vora.subscribe(event => { if (event.type === 'host.status') connect(event) })
  window.vora.request('host/status', {}).then(connect, () => { if (!disposed) fail() /* The next `host.status` opens it. */ })
  return () => {
    disposed = true
    clearTimeout(timer)
    unsubscribe()
  }
}
