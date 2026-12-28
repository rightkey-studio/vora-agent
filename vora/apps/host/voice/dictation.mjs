/** Voice input recognized on this computer: the model it needs, and the one dictation under way. */
import { DICTATION_SECONDS } from '../../../packages/client-api/voice.mjs'
import { createDictation, createEngine } from '../../../packages/speech/index.mjs'
import { failure } from '../state.mjs'
import { createModel, roomFor } from './model.mjs'

/** SenseVoice Small. ModelScope is quick within China; Hugging Face is where the author keeps it. */
const RECOGNIZER = {
  folder: 'sense-voice-small-int8-2024-07-17',
  files: [
    { name: 'model.int8.onnx', size: 239_233_841, sha256: 'c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51' },
    { name: 'tokens.txt', size: 315_894, sha256: 'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc' },
  ],
  sources: [
    'https://www.modelscope.cn/models/pengzhendong/sherpa-onnx-sense-voice-zh-en-ja-ko-yue/resolve/73eca47697f980daa3d16112404174b6b950b514/',
    'https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/2365baeacb507f821a0c8120fcee3d484dba7a07/',
  ],
}

/** Whether `createDictations` answers an operation. */
export const isDictation = operation => /^voice\/(?:model|dictation)(?:\/|$)/u.test(operation)

/**
 * @param {{ home: string, emit: (event: object) => void, line?: ReturnType<typeof import('./line.mjs').createLine> }} options The model goes first in `line`: it is small, and used the most. `emit` tells the pages of the model, as `voice.model` events, and of the words so far, as `voice.dictation`.
 * @returns {{ request: (operation: string, payload: object) => Promise<object>, close: () => Promise<void> }}
 */
export function createDictations({ home, emit, line, model = createModel({ home, line, source: RECOGNIZER, emit: view => emit({ type: 'voice.model', model: view }) }), engine = createEngine({ directory: model.directory }) }) {
  model.resume()
  let now = null
  const current = id => {
    if (now?.id !== id) throw failure('not-found')
    return now.dictation
  }
  function drop() {
    now?.dictation.cancel()
    now = null
  }
  // A recognizer that cannot start may have been given a damaged model; that one can be downloaded again.
  async function codeOf(error) {
    if (error.code !== 'voice-engine') return 'request-failed'
    console.error(error.message)
    return await model.check() ? 'voice-engine' : 'voice-model-missing'
  }
  function open(id) {
    if (!model.ready()) throw failure('voice-model-missing')
    drop()
    engine.warm()
    now = { id, dictation: createDictation({
      transcribe: engine.transcribe, limit: DICTATION_SECONDS,
      tell: text => emit({ type: 'voice.dictation', id, text }),
      async fail(error) { emit({ type: 'voice.dictation', id, code: await codeOf(error) }) },
    }) }
    return {}
  }
  async function finish(id) {
    const dictation = current(id)
    try { return { text: await dictation.finish() } }
    catch (error) { throw failure(await codeOf(error)) }
    finally { if (now?.id === id) now = null }
  }
  return {
    async request(operation, payload) {
      switch (operation) {
        case 'voice/model': return model.view()
        case 'voice/model/download': return model.download(payload)
        case 'voice/model/room': return { bytes: await roomFor(home) }
        case 'voice/model/remove':
          drop()
          await engine.close()
          return model.remove()
        case 'voice/dictation/open': return open(payload.id)
        case 'voice/dictation/audio':
          // Copied: what arrives may be part of a larger buffer and start at an odd byte. `slice` of a `Buffer` copies nothing.
          current(payload.id).add(new Int16Array(new Uint8Array(payload.audio).buffer))
          return {}
        case 'voice/dictation/finish': return finish(payload.id)
        case 'voice/dictation/cancel':
          if (now?.id === payload.id) drop()
          return {}
        default: throw failure('unsupported-operation')
      }
    },
    async close() {
      drop()
      await Promise.all([engine.close(), model.close()])
    },
  }
}
