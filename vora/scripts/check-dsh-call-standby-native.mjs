import assert from 'node:assert/strict'
import { NativeAudio } from '../packages/dsh-call/dsh/native-audio.js'
import { prepareWakeConfig } from '../packages/dsh-call/dsh/wake-keywords.js'

// Native capture + the real offline keyword worker. No provider or network client
// exists in this fixture; a wake is counted and returns to local standby.
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const until=async predicate=>{for(let i=0;i<400;i++){if(predicate())return;await wait(25)}throw Error('native standby timeout')}
const errors=[]
const media=new NativeAudio({wakeConfig:prepareWakeConfig(),onFrame(){},onLevel(){},onOutput(){},onError:e=>errors.push(e),onWake(){media.standby(true)}})
const checks=[]
try {
 await media.start();media.standby(true)
 for(const mode of ['idle','listening','idle']) {
  media.setAudioPriority(mode)
  await until(()=>media.audioPriority.mode===mode&&media.audioPriority.applied)
  const before=media.wakeProcessedFrames
  await until(()=>media.wakeProcessedFrames>before+120)
  assert.equal(media.echoCancellation,mode==='listening')
  assert.equal(media.inputWarning(),'')
  checks.push({mode,voiceProcessing:media.audioPriority.voiceProcessing,capturedFrames:media.capturedFrames,wakeFramesAdded:media.wakeProcessedFrames-before,device:media.microphoneName})
 }
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({test:'native offline standby transitions',checks,cloudConnections:0}))
}finally{await media.close()}
