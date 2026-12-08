import { ACOUSTIC_MODEL } from './local-assets.js'
import { validExample } from './wake-example.js'

export const ENROLLMENT_MODEL = ACOUSTIC_MODEL
export const normalizeWakeText = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

export function calibrationMatches(profile, deviceId) {
  return Boolean(profile && profile.version === 3 && profile.model === ENROLLMENT_MODEL && deviceId && profile.deviceId === deviceId &&
    Array.isArray(profile.entries) && profile.entries.length >= 1 && profile.entries.length <= 3 &&
    profile.entries.every(entry => entry && typeof entry.phrase === 'string' && entry.phrase.length <= 100 && normalizeWakeText(entry.phrase) &&
      Array.isArray(entry.transcripts) && entry.transcripts.length === 3 && entry.transcripts.every(text => typeof text === 'string' && text.length <= 100) &&
      Array.isArray(entry.examples) && entry.examples.length === 3 && entry.examples.every(validExample)))
}

export function calibrationKey(config) {
  return JSON.stringify([config.names, config.phrases, config.wakeMinDbfs])
}

export function enrolledEntry(texts, examples, group = 0) {
  const aliases = texts.map(normalizeWakeText)
  const counts = new Map(aliases.map(alias => [alias, aliases.filter(value => value === alias).length]))
  const best = aliases.reduce((a, b) => counts.get(b) > counts.get(a) ? b : a)
  return { phrase: texts[aliases.indexOf(best)] || `叫法 ${group + 1}`, transcripts: texts, examples }
}
