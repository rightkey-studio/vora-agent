import { PartnerError } from '../partners/errors.js'

// What a partner can say in a voice message: who says it, in which language, and which words can be read out.

/** The built-in voices, by the model's own names for them. */
export const SPEAKERS = Object.freeze(['serena', 'vivian', 'ryan', 'dylan'])
/** What each voice is like, in words for a model that chooses one. */
export const SPEAKER_LOOKS = Object.freeze({ serena: '女声，温柔舒缓', vivian: '女声，清亮干练', ryan: '男声，低沉沉稳', dylan: '男声，年轻清亮，带北京口音' })
/** Who speaks for a partner whose voice nobody chose and whose looks say nothing. */
export const DEFAULT_SPEAKER = 'serena'

export function assertSpeaker(speaker) {
  if (!SPEAKERS.includes(speaker)) throw new PartnerError('invalid-speaker', '没有这个音色')
  return speaker
}

/** The languages the built-in voices speak, and what a prompt calls them. */
export const SPOKEN_LANGUAGES = Object.freeze(['zh', 'en', 'ja', 'ko'])
export const LANGUAGE_NAMES = Object.freeze({ zh: '中文', en: '英语', ja: '日语', ko: '韩语' })

export function assertSpokenLanguage(language) {
  if (!SPOKEN_LANGUAGES.includes(language)) throw new PartnerError('invalid-language', '不能说这种语言')
  return language
}

// About as long as a voice message may last, and how many characters of a script are said in one second.
const MOST_SECONDS = 60
const PACE = { han: 4.5, kana: 7.5, hangul: 5.5, latin: 14 }
const SCRIPTS = { han: /\p{Script=Han}/gu, kana: /[\p{Script=Hiragana}\p{Script=Katakana}]/gu, hangul: /\p{Script=Hangul}/gu, latin: /\p{Script=Latin}/gu }
// An English word has about as many letters as four Chinese characters have syllables to say, so names in a Chinese sentence do not make it English.
const LETTERS_PER_CHARACTER = 4
// Below this share of kana, Chinese that names something Japanese is still Chinese.
const LEAST_KANA = 0.15
// A few borrowed words have accents; a text of another language has many.
const MOST_ACCENTED = 0.03
const MOST_FOREIGN = 0.1

const PICTURES = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}\u{20E3}]/gu
const MARKS = /[*_`~#>|]+/gu
const refuse = message => { throw new PartnerError('invalid-input', message) }

function languageOf(text) {
  const count = Object.fromEntries(Object.entries(SCRIPTS).map(([script, letters]) => [script, text.match(letters)?.length ?? 0]))
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  const known = Object.values(count).reduce((sum, value) => sum + value, 0)
  if (!letters) refuse('这段话里没有能念的字')
  const accented = text.match(/(?![a-z])\p{Script=Latin}/giu)?.length ?? 0
  if (letters - known > letters * MOST_FOREIGN || accented > letters * MOST_ACCENTED) refuse('语音只会说中文、英语、日语和韩语。这段话直接用文字发给用户')
  const seconds = Object.entries(PACE).reduce((sum, [script, pace]) => sum + count[script] / pace, 0)
  if (seconds > MOST_SECONDS) refuse(`这段话念出来大约 ${Math.round(seconds)} 秒，一条语音最长一分钟。说短一点，或者改用文字`)
  const characters = count.han + count.kana + count.hangul
  if (characters * LETTERS_PER_CHARACTER < count.latin) return 'en'
  if (count.hangul > count.han + count.kana) return 'ko'
  return count.kana > (count.han + count.kana) * LEAST_KANA ? 'ja' : 'zh'
}

/**
 * The words of a voice message as they are said, and their language. What cannot be read out is refused with what the model should do instead.
 * @param {string} given
 * @returns {{ text: string, language: 'zh' | 'en' | 'ja' | 'ko' }}
 */
export function spokenWords(given) {
  if (/https?:\/\//iu.test(given)) refuse('链接念不出来，用文字发给用户')
  const text = given.replace(PICTURES, '').replace(MARKS, '').replace(/\s+/gu, ' ').trim()
  if (/\p{Nd}/u.test(text)) refuse('把数字写成念法再发，比如「二十三」「下午三点半」「一百二十块」')
  return { text, language: languageOf(text) }
}
