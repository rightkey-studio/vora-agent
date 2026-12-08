import { WakeSpeech, speechLevel } from './wake-speech.js'
import { enrolledEntry } from './wake-calibration-config.js'
import { WakeAcoustics } from './wake-acoustics.js'
import { encodeExample } from './wake-example.js'

const emit = event => process.send(event)
const update = state => emit({ type: 'state', state })
process.once('message', async initialization => {
  try {
    const speech = new WakeSpeech(initialization.directory)
    const acoustics = await WakeAcoustics.create(initialization.directory)
    let phase = 'ready', frames = 0, step = 0
    const summaries = [], entries = [], examples = []
    const ready = error => { phase = 'ready'; frames = 0; speech.reset(); update({ phase, step, samples: summaries, entries: entries.map(entry => ({ phrase: entry.phrase })), error: error || '', progress: 0 }) }
    const finishCapture = async () => {
      speech.finish()
      const segments = speech.segments()
      if (segments.length !== 1) { ready(segments.length ? '请只说一次叫法，停顿后再录下一遍。' : '没有检测到说话声，请重录这一遍。'); return }
      const segment = segments[0], quality = speechLevel(segment.samples)
      if (quality.clipped > .01) { ready('这次录音出现破音，请用正常声量重录。'); return }
      phase = 'extracting'; update({ phase, step, error: '' })
      let features
      try { features = encodeExample(await acoustics.extract(segment.samples)) }
      catch (error) { ready(error.message); return }
      let text = ''
      try { text = speech.transcribe(segment.samples).slice(0, 100) } catch {}
      examples.push(features)
      summaries.push({ text, take: step % 3 + 1, group: Math.floor(step / 3), seconds: segment.samples.length / 16000, peakDbfs: Math.round(quality.peakDbfs) })
      step++
      speech.reset()
      if (step % 3 === 0) {
        entries.push(enrolledEntry(summaries.slice(-3).map(sample => sample.text), examples.splice(0), entries.length))
        phase = 'saving'
        emit({ type: 'profile', entries, step, samples: summaries })
      } else ready()
    }
    process.on('message', async message => {
      try {
        if (message.type === 'saved' && phase === 'saving') {
          if (step === 9) { await acoustics.close(); process.disconnect(); return }
          ready(); return
        }
        if (message.type === 'record') {
          if (phase !== 'ready' || message.step !== step) throw Error('录入步骤已改变，请重新开始')
          phase = 'recording'; frames = 0; speech.reset(); return
        }
        if (message.type !== 'frame' || phase !== 'recording') return
        speech.accept(message.audio); frames++
        if (frames >= 350 || !speech.vad.isEmpty()) await finishCapture()
      } catch (error) { emit({ type: 'error', message: error.message }); process.disconnect() }
    })
    update({ phase, step, progress: 0 })
  } catch (error) { emit({ type: 'error', message: error.code === 'ENOENT' ? '本地语音模型尚未安装，请运行 npm run setup:call-diagnostics。' : error.message }); process.disconnect() }
})
