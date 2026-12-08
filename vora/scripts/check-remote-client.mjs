import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { JSDOM } from 'jsdom'
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
globalThis.ResizeObserver = ResizeObserverStub
const dom = new JSDOM('<div id="app"></div>', { url: 'http://localhost/', pretendToBeVisual: true })
for (const key of ['window','document','HTMLElement','Element','Node','NodeFilter','DocumentFragment','Event','MouseEvent','KeyboardEvent','CustomEvent','MutationObserver','getComputedStyle','HTMLInputElement']) globalThis[key] = dom.window[key]
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const require = createRequire(import.meta.url), React = require('react'), { createRoot } = require('react-dom/client')
let registration, Entry, navEntry, slotName
window.__ModuleLoader__ = { load(value) { registration = value } }
runInNewContext(await readFile(new URL('../packages/dsh-remote/dsh/client.js', import.meta.url), 'utf8'), { window, document, console, setTimeout, clearTimeout, setInterval, clearInterval, AbortSignal, Date, ResizeObserver: ResizeObserverStub, ...Object.fromEntries(['HTMLElement','Element','Node','NodeFilter','DocumentFragment','Event','MouseEvent','KeyboardEvent','CustomEvent','MutationObserver','getComputedStyle','HTMLInputElement'].map(k=>[k,globalThis[k]])) })
const client = registration.factory(require), cleanup = [], requests = []
let state = { configured: true, state: 'online', devices: [] }, releaseInvite, hold = false, sequence = 0
const root = createRoot(document.getElementById('app'))
const settle = () => React.act(async () => { await new Promise(resolve => setTimeout(resolve, 20)) })
const button = name => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === name || x.getAttribute('aria-label') === name); assert.ok(b, name); return b }
const click = async name => { await React.act(async () => button(name).click()); await settle() }
// 连接手机 is a navigation action: the Assistant's 更多 calls its select.
const openPanel = async () => { await React.act(async () => navEntry.select({ trigger: null })); await settle() }
client.apply({
 connection: { rpc: { async call(channel, endpoint, payload) {
  assert.equal(channel, '/dsh-remote'); requests.push({ endpoint, payload })
  if (endpoint === 'invite') {
   const invitationId = String(++sequence)
   if (hold) await new Promise(resolve => { releaseInvite = resolve })
   return { ok: true, value: { invitationId, url: 'https://example.test/pair#invite='+invitationId, expiresAt: Date.now()+300000 } }
  }
  if (endpoint === 'revoke') state = { ...state, devices: state.devices.map(d => ({ ...d, state:'revoked' })) }
  if (endpoint === 'pair-code') {
   assert.equal(payload.code, 'ABCD2345')
   state = { ...state, invitation: { id:'board-invitation', state:'pending' } }
   return { ok:true, value:{ invitationId:'board-invitation', check:'9ABCD234', hostName:'Test Mac', expiresAt:Date.now()+300000 } }
  }
  return { ok:true, value:state }
 } } },
 slots: { inject(_slot, run) { run() }, register(value, component) { slotName = value.name; Entry = component } },
 inject(names, run) {
  assert.equal(names.join(), 'assistantApps')
  run({ assistantApps: { register(descriptor) { navEntry = descriptor; return () => { navEntry = null } } }, effect(register) { cleanup.push(register()) } })
 },
 effect(run) { cleanup.push(run()) },
})
try {
 assert.equal(slotName, 'shell.overlay', 'the dialog lives in the shell overlay, not the sidebar foot')
 assert.equal(navEntry.id, 'dsh-remote'); assert.equal(navEntry.label, '连接手机')
 assert.equal(navEntry.component, undefined, 'an action entry, not a product page')
 await React.act(async () => root.render(React.createElement(Entry)))
 assert.equal(document.querySelector('[role="dialog"]'), null, 'nothing shows until the entry is chosen')
 await openPanel()
 assert.ok(document.querySelector('[role="dialog"] .dshr-qr-frame svg'), 'generated client renders a QR code in the official Dialog')
 await click('重新生成');assert.equal(requests.filter(x=>x.endpoint==='invite').length,2)
 await click('连接 AI Passport');assert.equal(button('连接板子').disabled,true)
 await React.act(async()=>{
  const input=document.querySelector('input')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'ABCD-2345')
  input.dispatchEvent(new Event('input',{bubbles:true}))
 })
 await click('连接板子')
 assert.ok(document.body.textContent.includes('9ABC-D234'))
 assert.ok(document.body.textContent.includes('Test Mac'))
 assert.equal(document.querySelector('[role="dialog"] .dshr-qr-frame svg'),null)
 state={...state,invitation:{id:'board-invitation',state:'canceled'}}
 await React.act(async()=>{await new Promise(resolve=>setTimeout(resolve,1100))})
 assert.ok(document.body.textContent.includes('配对已取消'))
 await click('重新生成')
 assert.ok(!document.body.textContent.includes('9ABC-D234'))
 await click('关闭');assert.equal(document.querySelector('[role="dialog"]'),null)
 assert.equal(requests.filter(x=>x.endpoint==='cancel').length,1)
 hold=true;await openPanel();await click('关闭');await React.act(async()=>releaseInvite());await settle()
 assert.equal(document.querySelector('[role="dialog"]'),null,'late invitation cannot reopen a closed panel')
 assert.equal(requests.filter(x=>x.endpoint==='cancel').length,2)
 hold=false;state={...state,devices:[{id:'phone-device',state:'active',online:true}]}
 await openPanel();await click('取消配对');await click('确认取消')
 assert.ok(document.body.textContent.includes('还没有已连接设备'))
 assert.equal(requests.find(x=>x.endpoint==='revoke').payload.grantId,'phone-device')
 await click('关闭');state={configured:false,devices:[],state:'offline'}
 const count=requests.filter(x=>x.endpoint==='invite').length
 await openPanel();assert.ok(document.body.textContent.includes('还没有配置连接服务'))
 assert.equal(requests.filter(x=>x.endpoint==='invite').length,count)
 await click('关闭')
 await openPanel()
 assert.ok(document.activeElement===document.querySelector('.dshr-dialog'),'opening focuses the panel, not its first control')
 await React.act(async()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})));await settle()
 assert.equal(document.querySelector('[role="dialog"]'),null,'Escape closes the panel')
 assert.match([...document.querySelectorAll('style')].map(x=>x.textContent).join(''),/\.dshr-dialog:focus-visible\{outline:none\}/,'the panel never draws a ring')
 const icon=document.createElement('div');document.body.append(icon)
 const iconRoot=createRoot(icon)
 await React.act(async()=>iconRoot.render(navEntry.icon(React.createElement)));await settle()
 assert.ok(icon.querySelector('.dshr-nav-icon svg'),'the entry carries the phone icon')
 assert.ok(icon.querySelector('.dshr-entry-dot.dshr-dot-muted'),'its dot follows the connection status')
 await React.act(async()=>iconRoot.unmount())
 console.log('Remote generated client: QR, code pairing, physical check, cancellation, refresh, late response, revocation, unconfigured state and the navigation action passed')
} finally { await React.act(async()=>root.unmount());cleanup.forEach(fn=>fn?.());dom.window.close() }
