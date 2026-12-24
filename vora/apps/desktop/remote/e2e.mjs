/**
 * The packaged app, driven through its own page, and a stand-in phone, over the local micro-service.
 *
 *   node vora/apps/desktop/remote/e2e.mjs <Vora Agent.app> [--shots <directory>]
 *
 * Needs idp, remote, user-api, Kong and the vora-frontend dev server (port 5392) running, Go, and openssl. The app gets
 * a data directory of its own and a made-up key store, so neither the user's data nor their keychain is touched. A proxy
 * stands between it and Vora: it signs the app in with tokens of micro-service's dev-token command, because local
 * sign-in emails are real, and it can cut connections. The test user is purged at the end.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { RelayLink, RemoteClient, createIdentity } from '../../../packages/remote-link/src/index.js'
import { sleep, until } from '../../../packages/remote-link/test/fake-relay.mjs'

const { values, positionals: [app] } = parseArgs({ allowPositionals: true, options: { shots: { type: 'string' } } })
if (!app) throw new Error('e2e: name the packaged Vora Agent.app')
const BACKEND = process.env.MICRO_SERVICE_DIR ?? resolve(import.meta.dirname, '../../../../../micro-service')
const WEB = 5392
const go = (dir, ...args) => execFileSync('go', ['run', dir, ...args], {
  cwd: BACKEND, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, APP_ENV: 'local', REMOTE_CONFIG: 'deployments/config/remote.yaml', USER_API_CONFIG: 'deployments/config/user-api.yaml' },
}).trim().split('\n').at(-1)
const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-remote-e2e-')))
mkdirSync(join(root, 'codex'))
// Partners may write below the system's temporary directory without asking.
const build = resolve(import.meta.dirname, '../../../.build')
mkdirSync(build, { recursive: true })
const guarded = mkdtempSync(join(build, 'remote-e2e-'))
const listen = server => new Promise(done => server.listen(0, '127.0.0.1', () => done(server.address().port)))
const stops = []
const results = []
let page
async function check(name, run) {
  const start = performance.now()
  const note = await run().catch(async error => { await page?.shot('failed').catch(() => {}); throw error })
  results.push(name)
  console.log(`ok  ${name} (${Math.round(performance.now() - start)} ms)${note ? `  ${note}` : ''}`)
}

/** Vora as the app reaches it. */
async function createProxy(issued) {
  const sockets = new Set()
  let origin
  const body = async request => Buffer.concat(await request.toArray())
  const server = http.createServer(async (request, response) => {
    const answer = data => response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ code: 0, message: '', data }))
    if (request.url === '/api/v1/auth/email-code/send') return answer({})
    if (request.url === '/api/v1/auth/email-code/client-token') {
      const { with_ui } = JSON.parse(await body(request))
      const { mcp_token, access_token, refresh_token } = issued.desktop
      return answer({ access_token: mcp_token, refresh_token: 'none', expires_in: 3600, scope: '', ...(with_ui && { ui_access_token: access_token, ui_refresh_token: refresh_token }) })
    }
    let sent = await body(request)
    if (request.url === '/oauth/token') sent = Buffer.from(sent.toString().replaceAll(encodeURIComponent(origin), encodeURIComponent(`http://127.0.0.1:${WEB}`)))
    const onward = http.request({ port: WEB, host: '127.0.0.1', method: request.method, path: request.url, headers: { ...request.headers, host: `127.0.0.1:${WEB}`, 'content-length': sent.length } }, reply => {
      response.writeHead(reply.statusCode, reply.headers)
      reply.pipe(response)
    })
    onward.on('error', () => response.destroy()).end(sent)
  })
  server.on('upgrade', (request, socket, head) => {
    if (proxy.down) return socket.destroy()
    const onward = net.connect(WEB, '127.0.0.1', () => {
      onward.write(`${request.method} ${request.url} HTTP/1.1\r\n` + Object.entries({ ...request.headers, host: `127.0.0.1:${WEB}` }).map(([key, value]) => `${key}: ${value}\r\n`).join('') + '\r\n')
      onward.write(head)
      socket.pipe(onward).pipe(socket)
    })
    sockets.add(socket)
    socket.on('error', () => {}).on('close', () => { sockets.delete(socket); onward.destroy() })
    onward.on('error', () => {}).on('close', () => socket.destroy())
  })
  origin = `http://127.0.0.1:${await listen(server)}`
  const proxy = { origin, sockets, down: false, cut() { for (const socket of sockets) socket.destroy() } }
  stops.push(() => { proxy.cut(); server.closeAllConnections(); server.close() })
  return proxy
}

/** An OpenAI-compatible model that writes slowly, and asks to run a command when told `#审批`. */
async function createModel() {
  const [key, cert] = ['key.pem', 'cert.pem'].map(name => join(root, name))
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', key, '-out', cert], { stdio: 'ignore' })
  const model = { cert, asked: [], pause: 40 }
  const server = https.createServer({ key: readFileSync(key), cert: readFileSync(cert) }, async (request, response) => {
    const asked = JSON.parse(Buffer.concat(await request.toArray()).toString() || '{}')
    model.asked.push(asked)
    const last = asked.messages.findLast(message => message.role !== 'system')
    const said = JSON.stringify(last.content)
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const send = (delta, finish_reason = null) => response.write(`data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 1, model: asked.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`)
    const marker = /#审批(\w+)/u.exec(JSON.stringify(asked.messages.findLast(message => message.role === 'user').content))?.[1]
    // The sandbox refuses first; only asking for more brings the confirmation.
    const refused = last.role === 'tool' && said.includes('escalation available')
    if (marker && asked.tools?.length && (last.role === 'user' || refused)) {
      const more = refused ? { sandbox_permissions: 'danger-full-access', justification: '写一个文件' } : {}
      send({ role: 'assistant', tool_calls: [{ index: 0, id: 'call_' + marker + (refused ? '_more' : ''), type: 'function', function: { name: 'write', arguments: JSON.stringify({ file_path: join(guarded, marker + '.txt'), content: marker, ...more }) } }] })
      send({}, 'tool_calls')
    } else {
      const words = Array.from({ length: /#长/u.test(said) ? 80 : 12 }, (_, index) => `第${index + 1}句。`)
      for (const word of words) { if (response.destroyed) return; send({ role: 'assistant', content: word }); await sleep(model.pause) }
      send({}, 'stop')
    }
    response.end(`data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 1, model: asked.model, choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } })}\n\ndata: [DONE]\n\n`)
  })
  model.url = `https://127.0.0.1:${await listen(server)}/v1`
  stops.push(() => { server.closeAllConnections(); server.close() })
  return model
}

/** The app's page over the DevTools protocol. */
async function openApp(proxy, model) {
  const probe = net.createServer()
  const port = await listen(probe)
  await new Promise(done => probe.close(done))
  const output = []
  const child = spawn(join(app, 'Contents/MacOS/Vora Agent'), [`--remote-debugging-port=${port}`, '--use-mock-keychain'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, VORA_INDEPENDENT_HOME: join(root, 'home'), CODEX_HOME: join(root, 'codex'), DSH_VORA_ORIGIN: proxy.origin, NODE_EXTRA_CA_CERTS: model.cert },
  })
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => output.push(data.toString()))
  const gone = new Promise(done => child.once('exit', done))
  const quit = async () => { child.kill('SIGTERM'); const timer = setTimeout(() => child.kill('SIGKILL'), 10_000); await gone; clearTimeout(timer) }
  stops.push(quit)
  let target
  await until(async () => {
    if (child.exitCode !== null) throw new Error('the app ended: ' + output.join('').slice(-1500))
    target = (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1000) }).then(reply => reply.json(), () => [])).find(({ url, type }) => type === 'page' && url.startsWith('vora-ui:'))
    return target
  }, 'the window', 40_000).catch(error => { throw new Error(error.message + ': ' + output.join('').slice(-3000)) })
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise(done => { socket.onopen = done })
  const waiting = new Map()
  let id = 0
  socket.onmessage = ({ data }) => { const message = JSON.parse(data); waiting.get(message.id)?.(message); waiting.delete(message.id) }
  const send = (method, params = {}) => new Promise((done, fail) => {
    waiting.set(++id, ({ result, error }) => error ? fail(new Error(error.message)) : done(result))
    socket.send(JSON.stringify({ id, method, params }))
  })
  const run = async expression => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  const page = {
    output, quit, send, run,
    ask: (operation, payload = {}) => run(`window.vora.request(${JSON.stringify(operation)}, ${JSON.stringify(payload)}).then(value => value ?? null, error => { throw new Error('${operation}: ' + (error.code ?? error.message)) })`),
    text: () => run('document.body.innerText'),
    shows: (words, ms) => until(async () => (await page.text()).includes(words), `「${words}」 on the page`, ms),
    async click(find) {
      const at = await until(async () => run(`(() => { const e = ${find}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`).then(value => (page.at = value)), find).then(() => page.at)
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 })
    },
    button: (words, scope = 'document') => `[...(${scope})?.querySelectorAll('button') ?? []].find(e => e.innerText.trim() === ${JSON.stringify(words)})`,
    async shot(name) {
      if (!values.shots) return
      await sleep(400)
      const { data } = await send('Page.captureScreenshot', { format: 'png' })
      writeFileSync(join(values.shots, name + '.png'), Buffer.from(data, 'base64'))
    },
  }
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await until(() => run('Boolean(window.vora) && document.body?.innerText.length > 0'), 'the page')
  return page
}

function openPhone(pair, name) {
  let token = pair.access_token
  const link = new RelayLink({ url: `ws://127.0.0.1:${WEB}/api/v1/vora/remote/ws`, identity: createIdentity(), app: '0.0.1', platform: 'e2e', async getToken({ rejected }) {
    if (rejected === token) throw Object.assign(new Error('refused'), { code: 'SIGNED_OUT' })
    return token
  } })
  stops.push(() => link.stop('quit'))
  link.start()
  return { name, link, client: new RemoteClient({ link }) }
}

function watch(desk, topic, params) {
  const seen = { snapshots: [], events: [] }
  desk.subscribe(topic, params, { onSnapshot: data => data !== undefined && seen.snapshots.push(data), onEvent: data => seen.events.push(data), onEnd: error => { seen.ended = error } })
  seen.text = () => seen.events.flatMap(event => event.events ?? []).filter(event => event.type === 'delta' && event.block !== 'reasoning').map(event => event.text).join('')
  seen.rows = role => seen.events.flatMap(event => event.events ?? []).filter(event => event.type === 'message' && event.message.role === role).map(event => event.message)
  seen.state = () => seen.events.findLast(event => event.state)?.state ?? seen.snapshots.at(-1)
  return seen
}

const { id: user, issued } = (() => {
  const id = go('./services/user-api/cmd/account-purge-e2e', 'register', `remote-desktop-e2e-${Date.now()}@example.com`)
  return { id, issued: JSON.parse(go('./services/remote/cmd/dev-token', id)) }
})()
if (values.shots) mkdirSync(values.shots, { recursive: true })

try {
  const proxy = await createProxy(issued)
  const model = await createModel()
  page = await openApp(proxy, model)
  const phone = openPhone(issued.phone, 'e2e phone')
  const other = openPhone(issued.phone2, 'e2e phone2')
  const toggle = key => `document.getElementById('remote-${key}')`
  const checked = key => page.run(`${toggle(key)}?.getAttribute('aria-checked')`)
  const openSettings = async () => {
    // The sign-in stage still covers a page that has just loaded.
    await until(async () => {
      await page.click(`document.getElementById('settings')`)
      await sleep(400)
      return page.run(`Boolean(document.getElementById('remote-tab') ?? [...document.querySelectorAll('[role=menuitem]')].find(e => e.innerText.includes('设置')))`)
    }, 'the settings')
    if (!await page.run(`Boolean(document.getElementById('remote-tab'))`)) await page.click(`[...document.querySelectorAll('[role=menuitem]')].find(e => e.innerText.includes('设置'))`)
    await page.click(`document.getElementById('remote-tab')`)
  }

  await check('signing in brings the interface token, and nothing connects yet', async () => {
    const reply = await page.ask('account/session/sign-in', { method: 'email', email: 'e2e@example.com', code: '123456' })
    assert.notEqual(reply.ok, false, JSON.stringify(reply))
    await page.send('Page.reload')
    await until(() => page.run('Boolean(window.vora) && document.readyState === "complete"').catch(() => false), 'the page')
    const view = await page.ask('desktop/remote/get')
    assert.equal(view.signedIn, true)
    assert.equal(view.state, 'off')
    await sleep(1000)
    assert.equal(proxy.sockets.size, 0)
    const { models = [], revision } = await page.ask('preferences/models')
    await page.ask('preferences/provider/add', { name: 'e2e', url: model.url, api: 'openai-completions', key: 'sample', models: ['e2e-model'], revision })
    return `${models.length} models before`
  })
  await check('the switch on the settings page connects the computer', async () => {
    await openSettings()
    await page.shows('允许手机控制')
    await page.shot('1-off')
    await page.click(toggle('enabled'))
    await until(async () => (await page.ask('desktop/remote/get')).state === 'online', 'online', 15_000)
    assert.equal(await checked('awakeOnPower'), 'true')
    await page.shows('e2e phone')
    await page.shot('2-on')
    if (values.shots) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 400, height: 760, deviceScaleFactor: 2, mobile: false })
      await page.shot('2-on-narrow')
      await page.send('Emulation.clearDeviceMetricsOverride')
      const theme = await page.run(`document.documentElement.dataset.theme`)
      await page.run(`document.documentElement.dataset.theme = 'light'`)
      await sleep(400)
      await page.shot('2-on-light')
      await page.run(`document.documentElement.dataset.theme = ${JSON.stringify(theme)}`)
    }
  })

  await until(() => [...phone.link.peers.values()].some(peer => peer.role === 'desktop' && peer.online), 'the computer on the phone')
  const computerId = [...phone.link.peers.values()].find(peer => peer.role === 'desktop').id
  const desk = phone.client.computer(computerId)
  const second = other.client.computer(computerId)
  let partner, chat
  await check('1 the phone lists the partners', async () => {
    const { partners } = await desk.call('partners/list')
    assert(partners.length > 0)
    partner = partners[0]
    chat = watch(desk, 'chat', { chatId: partner.id })
    await until(() => chat.snapshots.length === 1, 'the conversation')
    return partners.map(row => row.name).join('、')
  })
  const send = (text, clientId = crypto.randomUUID()) => desk.call('partners/send', { chatId: partner.id, clientId, text })
  const settled = () => until(() => !chat.state().replying && chat.state().queue?.inputs?.length !== 1, 'the end of the turn', 20_000)
  await check('2, 3 a message sent from the phone is answered piece by piece, on both ends', async () => {
    await desk.call('partners/model/set', { chatId: partner.id, engine: 'dsh', provider: 'e2e', model: 'e2e-model' })
    const pieces = chat.events.length
    await send('你好，来自手机')
    await until(() => chat.rows('assistant').length === 1, 'the reply', 30_000)
    assert.match(JSON.stringify(chat.rows('assistant')[0].content), /第1句。.*第12句。/)
    const { messages } = await page.ask('partners/chat', { chatId: partner.id })
    assert(messages.some(row => row.role === 'user' && JSON.stringify(row.content).includes('你好，来自手机')))
    const arrived = chat.events.slice(pieces).filter(event => event.events?.some(({ type }) => type === 'delta')).length
    assert(arrived > 3, `${arrived} pieces`)
    await settled()
    return `${arrived} pieces`
  })
  await check('4 a confirmation answered on the phone and one on the computer; the other end is told', async () => {
    await desk.call('partners/permission/set', { chatId: partner.id, mode: 'ask' })
    const open = async marker => {
      await send(`#审批${marker} 写一个文件`)
      await until(() => chat.state()?.interactions?.length === 1, 'the confirmation', 20_000).catch(error => { throw new Error(error.message + ': ' + JSON.stringify(model.asked.at(-1).messages.slice(-3)).slice(0, 2000)) })
      return chat.state().interactions[0].id
    }
    const first = await open('phone')
    assert.equal((await page.ask('partners/chat', { chatId: partner.id })).interactions[0].id, first)
    await desk.call('partners/respond', { chatId: partner.id, interactionId: first, answer: { decision: 'allow' } })
    await assert.rejects(page.ask('partners/respond', { chatId: partner.id, interactionId: first, answer: { decision: 'reject' } }), /not-found/)
    await until(() => chat.state().interactions.length === 0, 'the settlement')
    await until(() => chat.rows('assistant').length >= 2, 'the reply', 20_000)
    await settled()
    assert.equal(readFileSync(join(guarded, 'phone.txt'), 'utf8'), 'phone')
    const next = await open('desk')
    await page.ask('partners/respond', { chatId: partner.id, interactionId: next, answer: { decision: 'reject' } })
    await assert.rejects(desk.call('partners/respond', { chatId: partner.id, interactionId: next, answer: { decision: 'allow' } }), { code: 'not-found' })
    await until(() => chat.rows('approval').length === 2, 'both on record')
    assert.throws(() => readFileSync(join(guarded, 'desk.txt')), { code: 'ENOENT' })
    const record = chat.rows('approval').map(({ content }) => [content.outcome, content.by ?? '本机'])
    assert.deepEqual(record, [['allowed', 'e2e phone'], ['rejected', '本机']])
    await settled()
    return JSON.stringify(record)
  })
  await check('5 connections cut on both sides in the middle of a reply: nothing missed or repeated', async () => {
    const before = chat.text().length
    const replies = chat.rows('assistant').length
    await send('#长 数到八十')
    await until(() => chat.text().length > before + 20, 'the first words', 20_000)
    const gaps = []
    for (const cut of [() => proxy.cut(), () => { phone.link.socket.close(); phone.link.retry() }, () => proxy.cut()]) {
      const at = performance.now()
      cut()
      await until(() => desk.state !== 'ready', 'the cut')
      await until(() => desk.state === 'ready', 'the return', 20_000)
      gaps.push(Math.round(performance.now() - at))
    }
    await until(() => chat.rows('assistant').length === replies + 1, 'the reply', 30_000)
    const expected = Array.from({ length: 80 }, (_, index) => `第${index + 1}句。`).join('')
    assert.equal(chat.text().slice(before), expected)
    assert.equal(chat.snapshots.length, 1)
    await settled()
    return `back after ${gaps.join(', ')} ms`
  })
  await check('the conversation on the computer names the phone that answered', async () => {
    await page.send('Page.reload')
    await until(() => page.run('document.readyState === "complete" && document.body?.innerText.length > 50').catch(() => false), 'the page')
    const row = `[...document.querySelectorAll('nav *, aside *')].find(e => e.children.length === 0 && e.textContent.trim() === ${JSON.stringify(partner.name)})`
    // The sign-in stage still covers a page that has just loaded.
    await until(async () => { await page.click(row); await sleep(300); return page.run(`Boolean(document.querySelector('[data-seq]'))`) }, 'the conversation')
    await page.run(`(async () => { for (let depth = 0; depth < 3; depth++) { for (const e of document.querySelectorAll('[data-seq] [aria-expanded=false], [data-seq][aria-expanded=false]')) e.click(); await new Promise(done => setTimeout(done, 200)) } })()`)
    await until(() => page.run(`document.body.textContent.includes('（e2e phone）：')`), 'the phone’s name')
    await page.run(`[...document.querySelectorAll('.pc-decision')].find(e => e.textContent.includes('e2e phone')).scrollIntoView({ block: 'center' })`)
    await page.shot('3-conversation')
  })
  await check('7 a phone removed on the settings page is out, and may not come back', async () => {
    await openSettings()
    await until(() => second.state === 'ready', 'the second phone')
    const { id } = other.link.options.identity
    await page.click(page.button('移除', `document.querySelector('[data-phone="${id}"]')`))
    const at = performance.now()
    await until(() => second.state !== 'ready' && other.link.state === 'stopped', 'the removal', 5000)
    const took = Math.round(performance.now() - at)
    await until(() => page.run(`!document.querySelector('[data-phone="${id}"]')`), 'one phone less')
    assert.equal(other.link.stopReason, 'removed')
    assert.equal(desk.state, 'ready')
    await page.shot('4-removed')
    return `${took} ms`
  })
  await check('6 the switch off cuts the phone within five seconds', async () => {
    await page.click(toggle('enabled'))
    const at = performance.now()
    await until(() => desk.state === 'offline' && desk.peer.reason === 'disabled', 'offline', 5000)
    const took = Math.round(performance.now() - at)
    await until(() => proxy.sockets.size === 0, 'no connection')
    return `${took} ms`
  })
  await check('after the app starts again the phone finds the same computer and goes on', async () => {
    await page.click(toggle('enabled'))
    await until(() => desk.state === 'ready', 'ready', 15_000)
    await page.quit()
    await until(() => desk.state === 'offline', 'offline')
    page = await openApp(proxy, model)
    await until(() => desk.state === 'ready', 'ready again', 30_000)
    const replies = chat.rows('assistant').length
    const events = chat.events.length
    await until(() => chat.events.slice(events - 1).some(event => event.chat) || chat.snapshots.length > 1, 'the conversation anew', 15_000)
    await send('重新打开以后')
    await until(() => chat.rows('assistant').length === replies + 1, 'the reply', 30_000)
  })
  await check('without the network the page says it keeps trying, and it comes back by itself', async () => {
    await openSettings()
    proxy.down = true
    proxy.cut()
    await page.shows('连不上 Vora，正在自动重试', 15_000)
    await page.shot('5-offline')
    proxy.down = false
    await until(() => desk.state === 'ready', 'ready', 40_000)
  })
  await check('no interface token in what the app printed or kept', async () => {
    const { status, stdout } = spawnSync('grep', ['-rlaE', 'vui_[ar]t_', join(root, 'home')], { encoding: 'utf8' })
    assert.deepEqual([status, stdout], [1, ''])
    assert(!/vui_|Bearer /.test(page.output.join('')))
  })
  console.log(`\n${results.length} checks passed`)
} finally {
  for (const stop of stops.reverse()) await stop()
  go('./services/user-api/cmd/account-purge-e2e', 'request', user)
  await sleep(2000)
  go('./services/user-api/cmd/account-purge-e2e', 'purge', user)
  rmSync(guarded, { recursive: true, force: true })
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
}
