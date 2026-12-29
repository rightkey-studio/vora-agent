/** Follows Vora's own chat on the Host for the companion. */
const SETTLE_MS = 120
const RETRY_MS = 3000
/** Rows that hold the newest turns; her bubble needs no more of the chat. */
const ROWS = 60

/**
 * @param {object} options
 * @param {{ request: (operation: string, payload: object) => Promise<object> }} options.host
 * @param {(chat: object | null, chatId?: string) => void} options.onChat Answer of `partners/chat` and which chat it is; null while the Host is away.
 */
export function createWatch({ host, onChat }) {
  let chatId = null
  let timer = null
  let reading = false
  let again = false
  let running = false

  function schedule(ms = SETTLE_MS) {
    if (!running || timer) return
    timer = setTimeout(() => { timer = null; void read() }, ms)
  }
  async function read() {
    if (reading) return void (again = true)
    reading = true
    again = false
    let failed = false
    try {
      if (!chatId) {
        const { partners, hidden } = await host.request('partners/list', {})
        chatId = [...partners, ...hidden].find(partner => partner.kind === 'default')?.id ?? null
      }
      // Asking for the chat is also what makes the Host tell of its changes.
      const chat = chatId && await host.request('partners/chat', { chatId, limit: ROWS })
      if (running && chat) onChat(chat, chatId)
      failed = !chat
    } catch (error) {
      failed = true
      chatId = null
      if (running) console.warn('companion: the chat could not be read', error?.code ?? error?.name)
    }
    reading = false
    if (failed || again) schedule(failed ? RETRY_MS : SETTLE_MS)
  }

  return {
    start() {
      if (running) return
      running = true
      void read()
    },
    stop() {
      running = false
      clearTimeout(timer)
      timer = null
    },
    /** Takes every event of the Host. */
    hostEvent(event) {
      if (!running) return
      if (event.chatId === chatId && (event.type === 'chat-changed' && event.kind !== 'delta' || event.type === 'voice.message')) schedule()
      else if (event.type === 'host.status' && event.state === 'ready') {
        chatId = null
        schedule()
      } else if (event.type === 'host.status') onChat(null)
    },
  }
}
