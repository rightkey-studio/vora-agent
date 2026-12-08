import { WakeDetector } from './wake-detector.js'
import { dirname } from 'node:path'
import { WakeSegments } from './wake-speech.js'
import { WakeAcoustics } from './wake-acoustics.js'
import { WakeExampleDetector } from './wake-example-detector.js'

process.once('message', async workerData => {
  let acoustics, speech
  const createDetector = async config => config.calibrationApplied
    ? new WakeExampleDetector(speech ||= new WakeSegments(dirname(workerData.directory)), acoustics ||= await WakeAcoustics.create(dirname(workerData.directory)), config)
    : new WakeDetector(workerData.directory, config)
  let detector = await createDetector(workerData.config)
  let revision = 0, targetRevision = 0, enabled = false, expectedSequence = null, closing = false, queue = Promise.resolve()
  async function handle(message) {
    if (message.type === 'close') { await acoustics?.close(); process.disconnect(); return }
    if (closing) return
    if (message.type === 'configure') {
      try {
        const next = await createDetector(message.config)
        detector = next; expectedSequence = null
        process.send({ type: 'configured', requestId: message.requestId })
      } catch (error) { process.send({ type: 'configured', requestId: message.requestId, error: error.message }) }
      return
    }
    if (message.type === 'mode') { revision = message.revision; enabled = message.enabled; expectedSequence = null; detector.reset(); return }
    if (message.type !== 'frame' || message.revision !== revision || revision !== targetRevision || !enabled) return
    if (expectedSequence !== null && message.sequence !== expectedSequence) detector.reset()
    expectedSequence = message.sequence + 1
    const result = await detector.accept(message.audio, message.sequence)
    if (closing || revision !== targetRevision) return
    process.send({ type: 'processed', revision, sequence: message.sequence })
    for (const item of Array.isArray(result) ? result : result ? [result] : []) {
      if (item.comparison) process.send({ type: 'comparison', revision, comparison: item.comparison })
      if (!item.keyword) continue
      if (!item.belowVolume) enabled = false
      process.send({ type: item.belowVolume ? 'wake-blocked' : 'wake', revision, sequence: message.sequence, ...item })
    }
  }
  process.on('message', message => {
    // Fence in-flight inference immediately; decoder state changes stay serialized.
    if (message.type === 'mode') targetRevision = message.revision
    if (message.type === 'close') closing = true
    queue = queue.then(() => handle(message)).catch(error => { setImmediate(() => { throw error }) })
  })
  process.send({ type: 'ready' })

})
