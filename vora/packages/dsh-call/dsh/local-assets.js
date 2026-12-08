import { join } from 'node:path'
import { ROOT } from './config.js'

export const LOCAL_RUNTIME = join(ROOT, 'runtime')
export const KWS_MODEL = 'sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20'
export const ACOUSTIC_MODEL = `${KWS_MODEL}:encoder-fbank80-dtw:1`
export const KWS_ARCHIVE_SHA256 = '68447f4fbc67e70eee3a93961f36e81e98f47aef73ce7e7ca00885c6cd3616a6'
export const KWS_FILES = ['encoder-epoch-13-avg-2-chunk-8-left-64.int8.onnx', 'decoder-epoch-13-avg-2-chunk-8-left-64.onnx', 'joiner-epoch-13-avg-2-chunk-8-left-64.int8.onnx', 'tokens.txt']
export const NATIVE_SOURCE = new URL('../native/audio.swift', import.meta.url)
export const NATIVE_PLIST = new URL('../native/Info.plist', import.meta.url)
export const WAKE_ASR_DIRECTORY = 'wake-transcription-sensevoice-2024-07-17'
export const WAKE_ASR_ARCHIVE = 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17'
export const WAKE_ASR_ARCHIVE_SHA256 = '7d1efa2138a65b0b488df37f8b89e3d91a60676e416f515b952358d83dfd347e'
export const WAKE_ASR_HASHES = {
  'model.int8.onnx': 'c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51',
  'tokens.txt': 'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc',
  'silero_vad.onnx': '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6',
}
