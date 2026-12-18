// The Client's only way to the Host: Connection RPC on the workbench channel.
const CHANNEL = '/dsh-organizer'

class WorkbenchRequestError extends Error {
  constructor(message, code, details) {
    super(message)
    this.name = 'WorkbenchRequestError'
    this.code = code
    this.details = details
  }
}

export function createCall(rpc) {
  return async function call(endpoint, payload, signal) {
    const result = await rpc.call(CHANNEL, endpoint, payload, signal)
    if (result?.ok === true) return result.value
    if (result?.ok === false) {
      const details = result.error?.details ?? {}
      throw new WorkbenchRequestError(result.error?.message || `${endpoint} 失败`, details.domainCode ?? result.error?.code, details)
    }
    throw new WorkbenchRequestError(`${endpoint} 返回了无效结果`, 'invalid-response', {})
  }
}

export function isAbort(error) {
  return error?.name === 'AbortError' || error?.name === 'TimeoutError' || error?.code === 'aborted'
}

const VIEW_KEY = 'dsh-workbench:view'
const PAGES = ['today', 'space', 'review']

// A per-viewer convenience only; storage may be unavailable.
export function readStoredView() {
  try {
    const value = JSON.parse(window.localStorage.getItem(VIEW_KEY) ?? 'null')
    return {
      page: PAGES.includes(value?.page) ? value.page : 'today',
      spaceId: typeof value?.spaceId === 'string' ? value.spaceId : null,
    }
  } catch {
    return { page: 'today', spaceId: null }
  }
}

export function storeView({ page, spaceId }) {
  try {
    window.localStorage.setItem(VIEW_KEY, JSON.stringify({ page, spaceId }))
  } catch {
    // The view is still correct for this session.
  }
}

// Responses can arrive out of order (watch ticks, reloads after writes,
// page switches); only the newest request for a slot may update it.
export function createSequencer() {
  const slots = new Map()
  return {
    begin(slot) {
      const state = slots.get(slot) ?? { started: 0, applied: 0 }
      state.started += 1
      slots.set(slot, state)
      return state.started
    },
    accept(slot, sequence) {
      const state = slots.get(slot)
      if (state === undefined || sequence < state.applied) return false
      state.applied = sequence
      return true
    },
  }
}
