/** The built-in voices of voice messages as the user reads and hears them. The samples are `samples/<speaker>-<language>.mp3`. */
export const LANGUAGES = [['zh', '中文'], ['en', '英语'], ['ja', '日语'], ['ko', '韩语']]
export const VOICES = [
  { id: 'serena', name: '轻熟女声', tags: { zh: '温柔、含笑、舒缓', en: '柔和、轻快、气声', ja: '温柔、含笑、耐听', ko: '温柔、舒缓、气声' } },
  { id: 'vivian', name: '清亮女声', tags: { zh: '干练、咬字有力', en: '饱满、重音突出', ja: '中性、松弛、起伏大', ko: '浑厚、沉稳、干练' } },
  { id: 'ryan', name: '低沉男声', tags: { zh: '沉稳、舒缓', en: '沉稳、干练、连贯', ja: '清爽、轻快、连贯', ko: '沉稳、干练、重音突出' } },
  { id: 'dylan', name: '阳光男声', tags: { zh: '青年、清亮、北京口音', en: '清亮、舒缓、停顿分明', ja: '成熟、浑厚、松弛', ko: '舒缓、起伏大、停顿分明' } },
]
/** @returns {string} The address of a sample (independent/client.mjs puts them there). */
export const sampleOf = (speaker, language) => `voices/${speaker}-${language}.mp3`
