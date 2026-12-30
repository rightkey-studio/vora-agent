/** The built-in voices of voice messages as the user reads and hears them. The samples are `samples/<speaker>-<language>.mp3`. */
export const LANGUAGES = ['zh', 'en', 'ja', 'ko']
/** `name` by the language of the app; `tags` tell how a voice sounds in each language it speaks. */
export const VOICES = [
  { id: 'serena', name: { zh: '轻熟女声', en: 'Warm woman' }, tags: {
    zh: { zh: '温柔、含笑、舒缓', en: '柔和、轻快、气声', ja: '温柔、含笑、耐听', ko: '温柔、舒缓、气声' },
    en: { zh: 'Gentle, smiling, unhurried', en: 'Soft, light, breathy', ja: 'Gentle, smiling, easy to listen to', ko: 'Gentle, unhurried, breathy' } } },
  { id: 'vivian', name: { zh: '清亮女声', en: 'Clear woman' }, tags: {
    zh: { zh: '干练、咬字有力', en: '饱满、重音突出', ja: '中性、松弛、起伏大', ko: '浑厚、沉稳、干练' },
    en: { zh: 'Crisp, firm', en: 'Full, strong accents', ja: 'Neutral, relaxed, lively', ko: 'Deep, steady, crisp' } } },
  { id: 'ryan', name: { zh: '低沉男声', en: 'Deep man' }, tags: {
    zh: { zh: '沉稳、舒缓', en: '沉稳、干练、连贯', ja: '清爽、轻快、连贯', ko: '沉稳、干练、重音突出' },
    en: { zh: 'Steady, unhurried', en: 'Steady, crisp, flowing', ja: 'Fresh, light, flowing', ko: 'Steady, crisp, strong accents' } } },
  { id: 'dylan', name: { zh: '阳光男声', en: 'Sunny man' }, tags: {
    zh: { zh: '青年、清亮、北京口音', en: '清亮、舒缓、停顿分明', ja: '成熟、浑厚、松弛', ko: '舒缓、起伏大、停顿分明' },
    en: { zh: 'Young, clear, Beijing accent', en: 'Clear, unhurried, clear pauses', ja: 'Mature, full, relaxed', ko: 'Unhurried, lively, clear pauses' } } },
]
/** @returns {string} The address of a sample (independent/client.mjs puts them there). */
export const sampleOf = (speaker, language) => `voices/${speaker}-${language}.mp3`
