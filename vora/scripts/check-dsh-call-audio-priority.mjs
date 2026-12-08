import assert from 'node:assert/strict'
import { NativeAudio } from '../packages/dsh-call/dsh/native-audio.js'

const commands = []
const media = new NativeAudio({ onFrame() {}, onLevel() {}, onOutput() {}, onError: error => { throw Error(error) } })
media.send = command => commands.push(command)
const priority = (mode, extra = {}) => ({ mode, supported: true, applied: true, voiceProcessing: mode !== 'idle', advanced: mode === 'listening', duckingLevel: mode === 'idle' ? 0 : 30, ...extra })
const observed = value => media.receive({ type: 'audio-priority', priority: value })
const start = async () => {
  const pending = media.startDevice('fixture')
  assert.equal(media.diagnostics().audioPriority.applied, false, 'recovery must not retain an old configuration confirmation')
  media.receive({ type: 'ready', audioPriority: priority(media.micOff ? 'idle' : media.audioPriorityMode) })
  await pending
}

assert.equal(media.diagnostics().audioPriority.applied, false)
assert.throws(() => media.setAudioPriority('music'), /无效音频优先级/)
media.setAudioPriority('listening')
assert.equal(media.diagnostics().audioPriority.applied, false, 'sending an intent is not proof that native configuration changed')
media.setAudioPriority('listening')
assert.equal(commands.filter(command => command.type === 'audio-priority').length, 1, 'ordinary state publications do not flood the native command pipe')
await start()
assert.equal(commands.find(command => command.type === 'start').audioPriority, 'listening')
assert.equal(media.diagnostics().audioPriority.applied, true)
observed(priority('speaking'))
assert.equal(media.diagnostics().audioPriority.mode, 'speaking', 'actual native playback can override the requested microphone policy')
assert.equal(media.diagnostics().audioPriority.requested, 'listening')
observed(priority('speaking', { duckingLevel: 10 }))
assert.equal(media.diagnostics().audioPriority.applied, false, 'a native success flag cannot hide a mismatched readback')
observed(priority('listening', { advanced: false }))
assert.equal(media.diagnostics().audioPriority.applied, false)
observed({ mode: 'listening', supported: false, applied: true })
assert.equal(media.diagnostics().audioPriority.applied, false, 'unsupported systems cannot report applied priority')
observed(null)
assert.equal(media.diagnostics().audioPriority.supported, false)
observed(priority('idle'))
assert.equal(media.diagnostics().audioPriority.applied, true)
observed(priority('idle', { voiceProcessing: true, duckingLevel: 10 }))
assert.equal(media.diagnostics().audioPriority.applied, false, 'minimum ducking is not restored system audio')
media.receive({ type: 'capture-configured', microphone: 'fixture', deviceId: 'fixture', captureSampleRate: 48000, captureChannels: 2, echoCancellation: false, audioPriority: priority('idle') })
assert.equal(media.diagnostics().echoCancellation, false, 'native reconfiguration updates the actual capture path without a start waiter')
assert.equal(media.diagnostics().captureChannels, 2)
await media.microphone(true)
media.mute(true)
await start()
assert.equal(commands.filter(command => command.type === 'start').at(-1).microphoneOff, true)
assert.equal(commands.filter(command => command.type === 'start').at(-1).outputMuted, true)
assert.equal(commands.filter(command => command.type === 'start').at(-1).audioPriority, 'listening', 'device restart preserves intent independently from mute')
media.setAudioPriority('idle')
await media.close()
const closed = media.diagnostics().audioPriority, sent = commands.length
observed(priority('speaking')); media.setAudioPriority('listening')
assert.deepEqual(media.diagnostics().audioPriority, closed, 'late callbacks cannot revive a closed audio session')
assert.equal(commands.length, sent)
assert.equal(closed.applied, false)
const congested = new NativeAudio({ onFrame() {}, onLevel() {}, onOutput() {}, onError() {} })
congested.setAudioPriority('listening')
congested.sources.set(1, { seconds: 1 }); congested.queuedSeconds = 1
congested.send = () => { throw Error('command pipe congested') }
await congested.close()
assert.equal(congested.closed, true, 'command-pipe failure cannot prevent native cleanup')
assert.equal(congested.diagnostics().audioPriority.requested, 'idle')
assert.equal(congested.sources.size, 0)
console.log('Native audio priority protocol passed: released voice processing, capture changes, intent, readback rejection, restart, mute and disposal')

{
 const sent=[]
 const m=new NativeAudio({onFrame(){},onLevel(){},onOutput(){},onError(){}})
 m.send=event=>sent.push(event)
 m.deviceChanged=true
 const first=m.resume(), second=m.resume()
 assert.equal(first,second,'automatic and explicit recovery join the same restart')
 assert.equal(sent.filter(x=>x.type==='start').length,1)
 m.receive({type:'ready',audioPriority:priority('idle')})
 await Promise.all([first,second]);assert.equal(m.deviceChanged,false)
 const third=m.resume()
 m.receive({type:'error',message:'device temporarily missing'})
 await assert.rejects(third,/device temporarily missing/)
 assert.equal(m.restarting,null,'failed recovery releases the restart slot')
 const recovered=m.resume()
 m.receive({type:'ready',audioPriority:priority('idle')});await recovered
 await m.close()
}
