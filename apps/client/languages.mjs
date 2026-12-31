/** The languages of the app, each by its own name. */
export const LANGUAGES = [{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }]

/**
 * The language the app opens in: the one that was chosen, and in a new installation that of the system, English for any but Chinese.
 * @param {{ lang?: string } | null} kept The preferences of this installation; null when it has none yet.
 * @param {string} system The system's language tag.
 * @returns {'zh' | 'en'}
 */
export function openingLanguage(kept, system) {
  if (kept) return kept.lang === 'en' ? 'en' : 'zh'
  return /^zh\b/iu.test(system) ? 'zh' : 'en'
}
