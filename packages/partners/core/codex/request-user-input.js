// Codex `item/tool/requestUserInput` questions in the partner system's own
// question shape, and the partner's answers back in Codex's. Modified from
// Cindy's request-user-input (Apache-2.0, Copyright 2026 XD Inc.; see NOTICE):
// ported from TypeScript to JavaScript; the limits and the normalization are
// Cindy's, the mapping targets the partner InteractionQuestion and
// InteractionAnswer instead of Cindy's AskUserQuestion, and the dynamic-tool
// fallback is not ported. The questions a model asks without waiting are Vora's own part.

export const MAX_REQUEST_USER_INPUT_QUESTIONS = 3
export const MAX_REQUEST_USER_INPUT_OPTIONS = 10
const MAX_REQUEST_USER_INPUT_TEXT_CHARS = 1_000
const MAX_REQUEST_USER_INPUT_ANSWER_CHARS = 2_000

const clip = (value, max) => (value.length > max ? value.slice(0, max) : value)

/** @param {readonly { id?: string }[]} questions */
export function emptyUserInputResponse(questions) {
  const answers = {}
  for (const question of questions) if (question.id) answers[question.id] = { answers: [] }
  return { answers }
}

/**
 * @param {readonly import('./app-server/protocol.js').ToolRequestUserInputQuestion[]} questions
 * @returns {import('./app-server/protocol.js').ToolRequestUserInputQuestion[]}
 */
export function normalizeRequestUserInputQuestions(questions) {
  return questions.slice(0, MAX_REQUEST_USER_INPUT_QUESTIONS).map((question, index) => ({
    id: question.id || `question-${index + 1}`,
    header: clip(question.header || '', MAX_REQUEST_USER_INPUT_TEXT_CHARS),
    question: clip(question.question || question.header || `Question ${index + 1}`, MAX_REQUEST_USER_INPUT_TEXT_CHARS),
    isOther: question.isOther === true,
    isSecret: question.isSecret === true,
    options: Array.isArray(question.options)
      ? question.options.slice(0, MAX_REQUEST_USER_INPUT_OPTIONS)
        .map(option => ({ label: clip(option.label || '', MAX_REQUEST_USER_INPUT_TEXT_CHARS), description: clip(option.description || '', MAX_REQUEST_USER_INPUT_TEXT_CHARS) }))
        .filter(option => option.label.trim().length > 0)
      : null,
  }))
}

/**
 * Codex asks one choice per question.
 * @returns {import('../engine/interface.js').InteractionQuestion[]}
 */
export function toPartnerQuestions(questions) {
  return questions.map(question => ({
    id: question.id,
    question: question.question,
    ...(question.header ? { header: question.header } : {}),
    options: (question.options ?? []).map(option => ({ label: option.label, ...(option.description ? { description: option.description } : {}) })),
    multiSelect: false,
  }))
}

/**
 * The chosen labels and the user's own words, per question; a question the
 * answer leaves out is answered with nothing.
 * @param {readonly { id: string }[]} questions
 * @param {{ answers: { id: string, selected: string[], custom?: string }[] }} answer
 * @returns {import('./app-server/protocol.js').ToolRequestUserInputResponse}
 */
export function responseFromPartnerAnswer(questions, answer) {
  const answers = {}
  for (const question of questions) answers[question.id] = { answers: valuesOf(question, answer) }
  return { answers }
}

/** The chosen labels as Codex wrote them, then the user's own words; none for a question that was skipped. */
function valuesOf(question, answer) {
  const given = answer.answers.find(row => row.id === question.id)
  const values = [...(given?.selected ?? []), ...(given?.custom?.trim() ? [given.custom] : [])]
  return values.filter(value => typeof value === 'string' && value).map(value => clip(value, MAX_REQUEST_USER_INPUT_ANSWER_CHARS))
}

// ── questions the model does not wait for ────────────────────────────────────
// Some models are given `request_user_input_async` instead: the call returns
// at once, the questions arrive as an `agentMessage` item that carries them
// beside their words, and no server request follows (KB-408). The answer goes
// back as a user message in the form Codex's own app writes, which the model
// is told to read.

const REPLY_TAG = 'send_user_message_question_reply'
const SKIPPED = '（用户跳过了这个问题，没有给出答案。这不代表同意，不要再问同一个问题。）'

/** Whether an item of the thread asks the user something. */
export const asksAlong = item => item?.type === 'agentMessage' && Array.isArray(item.questions) && item.questions.some(question => question?.title)

/**
 * @param {readonly import('./app-server/protocol.js').AsyncQuestion[]} questions
 * @returns {import('../engine/interface.js').InteractionQuestion[]}
 */
export function alongQuestions(questions) {
  return questions.flatMap(({ title, options }, index) => title ? [{
    id: `question-${index + 1}`,
    question: clip(title, MAX_REQUEST_USER_INPUT_TEXT_CHARS),
    options: (options ?? []).filter(label => typeof label === 'string' && label.trim()).slice(0, MAX_REQUEST_USER_INPUT_OPTIONS).map(label => ({ label })),
    multiSelect: false,
  }] : [])
}

/**
 * @param {string} itemId - the item that asked.
 * @param {readonly import('../engine/interface.js').InteractionQuestion[]} questions - of `alongQuestions`.
 * @param {import('../engine/interface.js').InteractionAnswer} answer
 * @returns {string} The user message that answers them.
 */
export function alongReply(itemId, questions, answer) {
  const rows = questions.map(question => ({
    questionItemId: JSON.stringify(['request_user_input_async', itemId, Number(question.id.slice('question-'.length)) - 1]),
    question: question.question,
    answer: valuesOf(question, answer).join('\n') || SKIPPED,
  }))
  return `<${REPLY_TAG}>\n${JSON.stringify(rows)}\n</${REPLY_TAG}>`
}
