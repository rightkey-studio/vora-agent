/** Single active task for desktop transport acceptance. */
const byId = id => document.getElementById(id)
const input = byId('draft')
const log = byId('messages')
const status = byId('status')
const request = window.vora.request
let chatId = localStorage.getItem('activeChat')
let revision = 0
let interaction
let ready = false
let saving = Promise.resolve()
let serial = 0
let sending = false
let unknown = false

function controls() {
  input.disabled = !ready || sending
  byId('send').disabled = input.disabled || unknown || !input.value.trim()
  byId('stop').disabled = !ready
  byId('new').disabled = !ready || sending || unknown
  byId('query').hidden = !localStorage.getItem('lastSend:' + chatId)
}
function run(action) {
  return async () => {
    try { await action() }
    catch { status.textContent = '操作未完成，请刷新任务并检查连接。' }
  }
}
async function refresh() {
  const turn = ++serial
  const chat = await request('partners/chat', { chatId })
  if (turn !== serial) return
  const bottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80
  log.replaceChildren(...chat.messages.map(message => {
    const item = document.createElement('article')
    item.dataset.role = message.role
    item.textContent = message.content?.text || message.text || ''
    return item
  }))
  if (bottom) log.scrollTop = log.scrollHeight
  interaction = chat.interactions[0]
  byId('approval').hidden = !interaction
  byId('reason').textContent = interaction?.reason || '任务请求执行工具，请确认。'
}
function save() {
  const id = chatId
  const text = input.value
  localStorage.setItem('unsaved:' + id, text)
  byId('saved').textContent = '正在保存'
  saving = saving.catch(() => {}).then(async () => {
    const result = await request('draft/save', { chatId: id, text, revision })
    if (chatId !== id) return
    revision = result.revision
    if (input.value === text) {
      localStorage.removeItem('unsaved:' + id)
      byId('saved').textContent = '草稿已保存'
    }
  })
  return saving
}
async function query() {
  const clientId = localStorage.getItem('lastSend:' + chatId)
  const result = await request('partners/status', { chatId, clientId })
  unknown = result.status === 'unknown'
  status.textContent = unknown ? '发送结果未知，请稍后再次查询。' : result.status === 'queued' ? '消息已排队' : '消息已收到'
  if (!unknown) localStorage.removeItem('pending:' + chatId)
  controls()
  await refresh()
}
async function open(fresh = false) {
  ready = false
  controls()
  if (!chatId || fresh) chatId = (await request('tasks/draft', {})).id
  localStorage.setItem('activeChat', chatId)
  const draft = await request('draft/get', { chatId })
  revision = draft.revision
  input.value = localStorage.getItem('unsaved:' + chatId) ?? draft.text
  unknown = Boolean(localStorage.getItem('pending:' + chatId))
  status.textContent = ''
  await refresh()
  ready = true
  controls()
  if (unknown) await query()
  document.body.dataset.ready = 'yes'
  input.focus()
}
async function send() {
  if (byId('send').disabled) return
  sending = true
  controls()
  const clientId = crypto.randomUUID()
  try {
    await save()
    localStorage.setItem('lastSend:' + chatId, clientId)
    localStorage.setItem('pending:' + chatId, clientId)
    const result = await request('partners/send', { chatId, clientId, text: input.value })
    localStorage.removeItem('pending:' + chatId)
    input.value = ''
    status.textContent = result.duplicate ? '消息已收到' : ''
    await save()
    await refresh()
  } catch {
    unknown = Boolean(localStorage.getItem('pending:' + chatId))
    status.textContent = unknown ? '发送结果未知，请查询发送结果。' : '操作未完成，请刷新任务。'
  } finally {
    sending = false
    controls()
  }
}
async function connect(state) {
  byId('connection').textContent = state.state === 'ready' ? '已连接' : '连接中断，正在恢复'
  ready = false
  controls()
  if (state.state === 'ready') await open()
}
const newTask = run(async () => {
  if (!byId('new').disabled) { await saving; await open(true) }
})
byId('new').onclick = newTask
byId('refresh').onclick = run(async () => connect(await request('host/status', {})))
byId('query').onclick = run(query)
byId('stop').onclick = run(async () => {
  await request('partners/interrupt', { chatId })
  await refresh()
})
for (const decision of ['allow', 'reject']) byId(decision).onclick = run(async () => {
  await request('partners/respond', { chatId, interactionId: interaction.id, answer: { decision } })
  await refresh()
})
input.oninput = run(async () => { controls(); await save() })
document.querySelector('form').onsubmit = event => { event.preventDefault(); void send() }
window.vora.subscribe(event => {
  if (event.type === 'chat-changed' && event.chatId === chatId && ready) void run(refresh)()
  if (event.type === 'host.status') void run(() => connect(event))()
  if (event.type === 'desktop.command' && event.command === 'newChat') void newTask()
})
controls()
void run(async () => connect(await request('host/status', {})))()
