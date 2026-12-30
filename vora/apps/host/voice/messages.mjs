/**
 * The sound of the partners' voice messages. A message holds its words and who says them (packages/partners/core/engine/voice-message.js);
 * the sound is made from them on this computer, one at a time, and kept beside the partner's other files as long as the chat is. What
 * the product itself has a partner say was recorded before and comes with the app, so it is heard without the model.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SPEAKERS } from '../../../packages/partners/core/engine/spoken.js'
import { createSpeaker, SPEAKER_RATE, speakerProgram } from '../../../packages/speech/index.mjs'
import { renameWithRetry } from '../../desktop/rename.mjs'
import { failure } from '../state.mjs'
import { createModel } from './model.mjs'
import { makeSmall } from './small.mjs'

/** Qwen3-TTS 0.6B CustomVoice, as converted for speech.cpp. ModelScope is quick within China; both hold the same file. */
const VOICES = {
  folder: 'qwen3-tts-0.6b-customvoice-q5k-2026-10-12',
  files: [{ name: 'Qwen3-TTS-12Hz-0.6B-CustomVoice-Q5_K.gguf', size: 873_894_144, sha256: '4bb9ba9e822ab614798c416c7f0187994f349be41221966fa911aca24f237930' }],
  sources: [
    'https://www.modelscope.cn/models/sakasegawa/Qwen3-TTS-12Hz-0.6B-CustomVoice-GGUF/resolve/9cbc6c67c566a6f049444b5d190131a8c9a2798c/',
    'https://huggingface.co/sakasegawa/Qwen3-TTS-12Hz-0.6B-CustomVoice-GGUF/resolve/fd9df9364613a92a86b4137074bc281204823033/',
  ],
}
/** How many steps the loudness of a message is told in. */
export const LEVELS = 36
const DIRECTORY = 'voice'
/** What was recorded, one file for each language, as `wave` writes them. */
const RECORDED = join(import.meta.dirname, 'recorded'), HEAD = 44

/** Whether `createVoiceMessages` answers an operation. */
export const isVoiceMessage = operation => /^voice\/(?:speech|message)(?:\/|$)/u.test(operation)

/** @param {Int16Array} samples @returns {Buffer} The sound as a WAV file. */
export function wave(samples) {
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength), head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + data.length, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(SPEAKER_RATE, 24)
  head.writeUInt32LE(SPEAKER_RATE * 2, 28)
  head.writeUInt16LE(2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(data.length, 40)
  return Buffer.concat([head, data])
}

/** @param {Int16Array} samples @returns {number[]} The loudness from first to last, each between 0 and 1, the loudest being 1. */
export function levelsOf(samples) {
  const loud = Array.from({ length: LEVELS }, (_, step) => {
    const part = samples.subarray(Math.floor(step * samples.length / LEVELS), Math.floor((step + 1) * samples.length / LEVELS))
    return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / (part.length || 1))
  })
  const most = Math.max(...loud) || 1
  return loud.map(value => Math.round(100 * value / most) / 100)
}

/**
 * @param {object} options
 * @param {string} options.home Where the Host keeps the user's data.
 * @param {(event: object) => void} options.emit Tells the pages of the model, as `voice.speech` events, and of a message whose sound stands otherwise now, as `voice.message`.
 * @param {ReturnType<typeof import('./line.mjs').createLine>} [options.line] Where the model waits for the one of voice input.
 * @param {{ message: (chatId: string, id: string) => object | null, folder: (chatId: string) => string }} options.port The messages of the partners' chats,
 *   and the directory of the partner a chat is with.
 * @returns {object} `able` is whether this computer can make the sound at all, `model` how the model for it stands. `saw` takes every new message of the chats, `forget` a chat that was cleared.
 *   `shown` adds to rows of a chat how the sound of each stands, as `voice`, and begins what is missing; `coming` names the messages of a chat
 *   whose sound is being made: until it is there, they are not said yet.
 */
export function createVoiceMessages({ home, emit, line, port, program = speakerProgram(), source = VOICES, model, speaker, small = makeSmall }) {
  model ??= createModel({ home, line, rank: 1, source, emit(view) {
    emit({ type: 'voice.speech', model: view })
    if (view.phase === 'ready') begin()
  } })
  if (program) speaker ??= createSpeaker({ program, model: join(model.directory, source.files[0].name) })
  // By message: those shown while the model is missing, those being made, and those that could not be, until the Host starts again.
  const waiting = new Map(), making = new Map(), failed = new Set(), placing = new Map()
  let last = Promise.resolve(), closed = false, removing = false
  const ready = () => model.ready() && !removing
  // Until the model is there, and again when it is gone.
  function wait(chatId, id) {
    waiting.set(id, { chatId })
    tell(chatId, id, { phase: 'model' })
  }
  const fileOf = (chatId, id, kind) => join(port.folder(chatId), DIRECTORY, `${id}.${kind}`)
  const tell = (chatId, id, view) => emit({ type: 'voice.message', chatId, id, view })

  // What is known of a finished sound; written after it, so one that is there has its sound.
  async function saved(chatId, id) {
    let text
    try { text = await readFile(fileOf(chatId, id, 'json'), 'utf8') } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
    try { return JSON.parse(text) } catch { return null /* Written halfway: it is made again. */ }
  }
  async function write(path, data) {
    await writeFile(path + '.part', data, { mode: 0o600 })
    renameWithRetry(path + '.part', path)
  }
  async function keep(chatId, id, sound, samples) {
    const known = { seconds: samples.length / SPEAKER_RATE, levels: levelsOf(samples), heard: false }
    await mkdir(join(port.folder(chatId), DIRECTORY), { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error })
    await write(fileOf(chatId, id, 'wav'), sound)
    await write(fileOf(chatId, id, 'json'), JSON.stringify(known))
    return known
  }
  // Several windows may ask for the same one at once.
  function place(chatId, id, { recorded, language }) {
    if (!placing.has(id)) placing.set(id, readFile(join(RECORDED, `${recorded}-${language}.wav`))
      .then(sound => keep(chatId, id, sound, new Int16Array(new Uint8Array(sound.subarray(HEAD)).buffer)))
      .finally(() => placing.delete(id)))
    return placing.get(id)
  }
  const spokenOf = (chatId, id) => {
    const row = port.message(chatId, id)
    if (!row?.content.spoken) throw failure('not-found')
    return row.content
  }

  function begin() {
    for (const [id, { chatId }] of waiting) {
      waiting.delete(id)
      make(chatId, id, true)
      tell(chatId, id, made(id))
    }
  }
  const made = id => ({ phase: 'making', ...(making.get(id).offered && { offered: true }) })
  // `offered` is one the user was offered the download for: it has its place in the chat already.
  function make(chatId, id, offered = false) {
    if (making.has(id)) return
    const job = { chatId, offered }
    making.set(id, job)
    const wanted = () => making.get(id) === job
    last = last.then(async () => {
      if (!wanted() || closed) return
      if (!ready()) {
        making.delete(id)
        return wait(chatId, id)
      }
      try {
        const { text, spoken } = spokenOf(chatId, id)
        const samples = await speaker.speak({ text, ...spoken })
        // The chat may have been cleared, or its partner deleted, while it was made.
        if (!wanted() || !port.message(chatId, id)) return
        const known = await keep(chatId, id, wave(samples), samples)
        if (!wanted()) return void await erase(chatId, id)
        making.delete(id)
        tell(chatId, id, { phase: 'ready', ...known })
      } catch (error) {
        if (!wanted()) return
        making.delete(id)
        if (error.code === 'voice-closed') {
          if (!closed) wait(chatId, id)
          return
        }
        console.error('voice: a message was not made:', error.message)
        // A speaker that cannot start may have been given a damaged model; that one can be downloaded again.
        if (error.code === 'voice-engine' && !await model.check()) return wait(chatId, id)
        failed.add(id)
        tell(chatId, id, { phase: 'failed' })
      }
    })
  }
  const erase = (chatId, id) => Promise.all(['wav', 'json'].map(kind => rm(fileOf(chatId, id, kind), { force: true })))

  async function view(chatId, id, { spoken }) {
    if (making.has(id)) return made(id)
    const known = await saved(chatId, id)
    if (known) return { phase: 'ready', ...known }
    // Without its sound the message is read.
    if (spoken.recorded) return place(chatId, id, spoken).then(placed => ({ phase: 'ready', ...placed }), error => {
      console.error('voice: a recording was not there:', error.message)
      return { phase: 'failed' }
    })
    if (failed.has(id) || !program || !SPEAKERS.includes(spoken.speaker)) return { phase: 'failed' }
    if (!ready()) {
      waiting.set(id, { chatId })
      return { phase: 'model' }
    }
    make(chatId, id)
    return made(id)
  }
  const shown = (chatId, rows) => Promise.all(rows.map(async row => row.content.spoken ? { ...row, voice: await view(chatId, row.id, row.content) } : row))
  async function heard(chatId, id) {
    const known = await saved(chatId, id)
    if (known && !known.heard) {
      const now = { ...known, heard: true }
      await write(fileOf(chatId, id, 'json'), JSON.stringify(now))
      tell(chatId, id, { phase: 'ready', ...now })
    }
    return {}
  }

  if (program) model.resume()

  return {
    able: Boolean(program),
    model: () => model.view(),
    shown,
    coming: chatId => [...making].flatMap(([id, job]) => job.chatId === chatId && !job.offered ? [id] : []),
    saw(chatId, { id, content }) { if (content.spoken && !content.spoken.recorded && ready()) make(chatId, id) },
    async forget(chatId) {
      for (const jobs of [waiting, making]) for (const [id, job] of jobs) if (job.chatId === chatId) jobs.delete(id)
      await rm(join(port.folder(chatId), DIRECTORY), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    },
    async request(operation, { chatId, id, first, small: wanted }) {
      switch (operation) {
        case 'voice/speech': return program ? model.view() : { phase: 'unsupported', loaded: 0, total: 0 }
        case 'voice/speech/download':
          if (!program) throw failure('unsupported-operation')
          return model.download({ first })
        case 'voice/speech/remove':
          removing = true
          try {
            await speaker?.close()
            return await model.remove()
          } finally { removing = false }
        case 'voice/message/audio': {
          spokenOf(chatId, id)
          const path = fileOf(chatId, id, 'wav')
          if (wanted && small) try { return await small(path) } catch (error) { console.warn('voice: a sound was not made smaller:', error.message) }
          return { audio: new Uint8Array(await readFile(path)), mediaType: 'audio/wav' }
        }
        case 'voice/message/heard':
          spokenOf(chatId, id)
          return heard(chatId, id)
        default: throw failure('unsupported-operation')
      }
    },
    async close() {
      closed = true
      await Promise.all([speaker?.close(), model.close()])
      await last
    },
  }
}
