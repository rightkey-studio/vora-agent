/** The first questions of a new installation and what follows from the answers. Every word and score is in survey.json. */
import survey from './survey.json' with { type: 'json' }

export const { questions: QUESTIONS, privacy: PRIVACY, version: VERSION } = survey
export const MODES = survey.choose.modes
export const START = survey.welcome.startLabel

/**
 * Each question adds the highest score among its chosen options, so choosing more gives no advantage.
 * @param {Record<string, string[]>} answers Chosen option ids by question id.
 * @returns {{ canvas: number, work: number, mode: 'canvas' | 'work' | null }} `mode` is null when neither side leads by enough.
 */
export function recommend(answers) {
  const side = name => QUESTIONS.reduce((sum, question) => sum + Math.max(0, ...question.options
    .filter(option => answers[question.id]?.includes(option.id)).map(option => option.score?.[name] ?? 0)), 0)
  const canvas = side('canvas'), work = side('work'), lead = survey.recommendLead
  return { canvas, work, mode: canvas - work >= lead ? 'canvas' : work - canvas >= lead ? 'work' : null }
}

/**
 * What Vora says on a page: a question picks up the answer before it.
 * @param {'welcome' | 'choose' | number} page A question by its place.
 */
export function lineOf(page, answers, lang) {
  if (page === 'welcome') return survey.welcome.bubble[lang]
  if (page === 'choose') return survey.choose.bubbles[recommend(answers).mode ?? 'tie'][lang]
  return QUESTIONS[page].prompts.find(({ fromQuestion, atLeast = 0, hasAny, andAny }) => {
    const chosen = answers[fromQuestion] ?? [], meets = ids => !ids || ids.some(id => chosen.includes(id))
    return chosen.length >= atLeast && meets(hasAny) && meets(andAny)
  }).text[lang]
}

/** What she does once she has spoken. */
export const moodsOf = page => (page === 'welcome' ? survey.welcome : page === 'choose' ? survey.choose : QUESTIONS[page]).moods

/** The answers after a click on an option: an `exclusive` one stands alone. */
export function pick(question, chosen, id) {
  if (!question.multiple) return [id]
  if (chosen.includes(id)) return chosen.filter(item => item !== id)
  const alone = question.options.filter(option => option.exclusive).map(option => option.id)
  return alone.includes(id) ? [id] : [...chosen.filter(item => !alone.includes(item)), id]
}
