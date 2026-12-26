// What a group's picture may be besides an upload: `icon:<name>:<hue>` or
// `text:<hue>:<words>`. The Host checks it and the client draws and offers it.

/** The colours on offer, as the hues of a pale ground with a deeper glyph on it. */
export const HUES = [255, 302, 350, 22, 58, 90, 152, 205]
// New groups take them in this order, so the first few are far apart.
const TURN = [255, 58, 302, 152, 350, 205, 90, 22]
export const WORDS_MAX = 4
const HUE = '(?:[0-9]|[1-9][0-9]|[12][0-9]{2}|3[0-5][0-9]|360)'
const ICON = new RegExp(`^icon:([a-zA-Z0-9-]{1,32}):(${HUE})$`)
const TEXT = new RegExp(`^text:(${HUE}):(.{1,64})$`, 'su')
const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** The letters a picture shows of what was typed: the first few, without spaces. */
export const faceWords = text => [...letters.segment(text.replace(/[\s\p{Cc}]/gu, ''))].slice(0, WORDS_MAX).map(part => part.segment)

export const iconAvatar = (icon, hue) => `icon:${icon}:${hue}`
export const textAvatar = (words, hue) => `text:${hue}:${faceWords(words).join('')}`

/** @returns {{ kind: 'icon', icon: string, hue: number } | { kind: 'text', words: string[], hue: number } | null} null for an upload and for anything else. */
export function readAvatar(avatar) {
  const [, icon, hue] = ICON.exec(avatar) ?? []
  if (icon) return { kind: 'icon', icon, hue: Number(hue) }
  const [, tone, text] = TEXT.exec(avatar) ?? []
  if (!text) return null
  const words = faceWords(text)
  return words.length && words.join('') === text ? { kind: 'text', words, hue: Number(tone) } : null
}

/** What a new group wears: the group glyph in the colour that `avatars`, those of the other groups, use least. */
export function freshAvatar(avatars) {
  const used = avatars.map(avatar => readAvatar(avatar)?.hue)
  const times = TURN.map(hue => used.filter(other => other === hue).length)
  return iconAvatar('group', TURN[times.indexOf(Math.min(...times))])
}

/** What a group shows that was made before every group got a picture; always the same one. */
export const lastingAvatar = id => iconAvatar('group', TURN[[...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % TURN.length])
