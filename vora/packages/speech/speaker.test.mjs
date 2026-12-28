import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import test from 'node:test'
import { createSpeaker } from './speaker.mjs'

// A stand-in for speech.cpp's worker: it answers as the script tells it to, on the device it was started on.
const PROGRAM = `
const [device, script] = process.argv.slice(1)
const put = event => console.log(JSON.stringify(event))
const { gpu, answer = 'end' } = JSON.parse(script)
if (device !== 'cpu' && gpu === 'fatal') { put({ type: 'fatal', error: { message: 'no device' } }); process.exitCode = 1 } else {
  put({ type: 'ready', protocol: 4, model: { sample_rate: 24000 } })
  require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
    const { id, text, voice, language } = JSON.parse(line)
    if (answer === 'silence') return
    if (answer === 'crash') process.exit(3)
    const pcm = Buffer.from(new Int16Array([text.length, device === 'cpu' ? 1 : 0, voice.length]).buffer)
    put({ type: 'chunk', id, seq: 0, pcm: pcm.subarray(0, 2).toString('base64') })
    put({ type: 'chunk', id, seq: 1, pcm: pcm.subarray(2).toString('base64') })
    put(answer === 'end' ? { type: 'end', id, samples: 3, stop: 'complete' } : answer === 'cut' ? { type: 'end', id, samples: 3, stop: 'max_seconds' } : { type: 'error', id, error: { message: 'no' } })
  })
}`
function setUp(t, script = {}, options = {}) {
  const started = []
  const speaker = createSpeaker({ program: 'speech', model: 'm.gguf', start: (program, model, device) => {
    started.push(device)
    return spawn(process.execPath, ['-e', PROGRAM, device, JSON.stringify(script)], { stdio: 'pipe' })
  }, ...options })
  t.after(() => speaker.close())
  return { started, say: text => speaker.speak({ text, speaker: 'serena', language: 'zh' }), speaker }
}

test('several texts are said by one process, each with its own sound', async t => {
  const { say, started } = setUp(t)
  assert.deepEqual((await Promise.all([say('一'), say('一二')])).map(sound => [...sound]), [[1, 0, 6], [2, 0, 6]])
  assert.deepEqual(started, ['auto'])
})

test('what the graphics processor cannot do is done by the main one from then on', async t => {
  const { say, started } = setUp(t, { gpu: 'fatal' })
  assert.deepEqual([...await say('一')], [1, 1, 6])
  await say('二')
  assert.deepEqual(started, ['auto', 'cpu'])
})

test('a text that cannot be said, or not to its end, is told from a process that does not run', async t => {
  await assert.rejects(setUp(t, { answer: 'error' }).say('一'), { code: 'voice-refused' })
  await assert.rejects(setUp(t, { answer: 'cut' }).say('一'), { code: 'voice-refused' })
  await assert.rejects(setUp(t, { answer: 'crash' }).say('一'), { code: 'voice-engine' })
  await assert.rejects(setUp(t, { answer: 'silence' }, { silentMs: 300 }).say('一'), { code: 'voice-engine' })
})

test('it goes after a while without work, and closing it ends what it was at', async t => {
  const { say, started, speaker } = setUp(t, {}, { idleMs: 20 })
  await say('一')
  await new Promise(resolve => setTimeout(resolve, 120))
  await say('二')
  assert.deepEqual(started, ['auto', 'auto'])
  const going = say('三')
  await Promise.all([assert.rejects(going, { code: 'voice-closed' }), speaker.close()])
})
