/** What the recognizer writes, made fit to read. */
// What SenseVoice writes for a sound without speech when it picks the language itself.
const NOTHING = '그.'
const UNSPACED = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u

/** @returns {string} The words of one stretch of sound; empty when nobody spoke in it. */
export function clean(written) {
  const words = written.replace(/<\|[^|>]*\|>/gu, '').replace(/\s+/gu, ' ').trim()
  return words === NOTHING || !/[\p{L}\p{N}]/u.test(words) ? '' : words
}

/** @returns {string} Stretches in the order they were spoken, spaced where the writing has spaces. */
export function join(pieces) {
  return pieces.filter(Boolean).reduce((said, piece) => said + (said && !UNSPACED.test(said.at(-1)) && !UNSPACED.test(piece[0]) ? ' ' : '') + piece, '')
}

/** @returns {string} Words of a sentence still being spoken: the recognizer ends every stretch with a full stop. */
export const unfinished = words => words.replace(/[。.]$/u, '')
