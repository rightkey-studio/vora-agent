// Drive the emulator microphone, leaving Android's production capture path intact.
import { connect } from 'node:http2'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

const [discoveryFile, pcmFile, stateFile] = process.argv.slice(2)
if (!discoveryFile || !pcmFile || !stateFile) throw Error('Usage: inject-emulator-speech.mjs discovery.ini pcm16-16khz.raw voice-test.json')
const discovery = Object.fromEntries((await readFile(discoveryFile, 'utf8')).split('\n').filter(line => line.includes('=')).map(line => { const offset = line.indexOf('='); return [line.slice(0, offset).trim(), line.slice(offset + 1).trim()] }))
if (!discovery['grpc.token'] || !/^\d+$/.test(discovery['grpc.port'])) throw Error('Token-protected emulator gRPC endpoint required')
const pcm = await readFile(pcmFile)
if (!pcm.length || pcm.length % 2 || pcm.length > 16000 * 2 * 60) throw Error('Expected at most 60 seconds of 16 kHz mono PCM16')
const until = Date.now() + 180000
while (true) {
  const state = JSON.parse(await readFile(stateFile, 'utf8'))
  if (state.live && state.active && state.inputFrames > 100) break
  if (Date.now() > until) throw Error('Real Call did not become ready')
  await delay(200)
}
function uint(value) { const bytes = []; do { const low = value & 127; value = Math.floor(value / 128); bytes.push(low | (value ? 128 : 0)) } while (value); return Buffer.from(bytes) }
const field = (id, bytes) => Buffer.concat([uint(id * 8 + 2), uint(bytes.length), bytes])
const format = Buffer.concat([uint(8), uint(16000), uint(24), uint(1)])
const session = connect('http://127.0.0.1:' + discovery['grpc.port'])
const call = session.request({ ':method': 'POST', ':path': '/android.emulation.control.EmulatorController/injectAudio', 'content-type': 'application/grpc', te: 'trailers', authorization: 'Bearer ' + discovery['grpc.token'] })
let completed = false, failure
const done = new Promise((resolve, reject) => {
  let status = null
  call.on('response', headers => { if (headers['grpc-status'] !== undefined) status = headers['grpc-status'] })
  call.on('trailers', headers => { status = headers['grpc-status'] })
  call.on('data', () => {})
  call.on('end', () => { completed = true; status === '0' ? resolve() : reject(Error('Emulator audio injection failed: ' + status)) })
  call.on('error', reject); session.on('error', reject)
}).catch(error => { completed = true; failure = error })
const timer = setTimeout(() => call.close(), 90000)
try {
  const audio = Buffer.concat([Buffer.alloc(32000), pcm, Buffer.alloc(64000)])
  for (let offset = 0; offset < audio.length && !call.destroyed && !completed; offset += 640) {
    const packet = Buffer.concat([field(1, format), field(3, audio.subarray(offset, offset + 640))])
    const header = Buffer.alloc(5); header.writeUInt32BE(packet.length, 1)
    call.write(Buffer.concat([header, packet])); await delay(20)
  }
  call.end(); await done
  if (failure) throw failure
  console.log('Emulator microphone speech delivered:', pcm.length / 32000, 'seconds')
} finally { clearTimeout(timer); session.close() }
