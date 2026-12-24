// An agent's questions (ACP `elicitation/create`, form mode) as partner
// questions and the answers back. A choice is `{ const, title }` in `oneOf`,
// several choices are an array of `anyOf` items, and a field beside either,
// named with the agent's own suffix (`<id>_other`, `<id>_custom`), takes the
// user's own words; a plain string takes only words.

const choicesOf = schema => schema.oneOf ?? schema.items?.anyOf ?? schema.anyOf ?? (schema.enum ?? schema.items?.enum)?.map(value => ({ const: value, title: String(value) })) ?? []

/**
 * @param {string} other - the suffix of the field that takes the user's own words.
 * @param {{ mode?: string, requestedSchema?: { properties?: Record<string, any> } }} params
 * @returns {import('../engine/interface.js').InteractionQuestion[] | null} null for a form a partner cannot ask:
 *   a page to open, a secret, or a value that is neither words nor a choice.
 */
export function questionsOf(other, { mode = 'form', requestedSchema }) {
  const properties = requestedSchema?.properties ?? {}
  if (mode !== 'form') return null
  const questions = []
  for (const [id, schema] of Object.entries(properties)) {
    if (id.endsWith(other) && Object.hasOwn(properties, id.slice(0, -other.length))) continue
    const choices = choicesOf(schema)
    if (schema.format === 'password' || (schema.type !== 'string' && !(schema.type === 'array' && choices.length))) return null
    questions.push({
      id, question: schema.title ?? schema.description ?? id,
      options: choices.map(choice => ({ label: choice.title ?? String(choice.const), ...(choice.description ? { description: choice.description } : {}) })),
      multiSelect: schema.type === 'array',
    })
  }
  return questions.length ? questions : null
}

/** The user's answers as the form's content; a question left open is left out. */
export function formContent(other, { requestedSchema }, { answers }) {
  const { properties } = requestedSchema
  const content = {}
  for (const { id, selected = [], custom } of answers) {
    const schema = properties[id]
    if (!schema) continue
    const choices = choicesOf(schema)
    const values = choices.filter(choice => selected.includes(choice.title ?? String(choice.const))).map(choice => choice.const)
    if (schema.type === 'array') {
      if (values.length) content[id] = values
    } else if (values.length) content[id] = values[0]
    const words = custom?.trim()
    if (!words) continue
    if (choices.length) content[`${id}${other}`] = words
    else content[id] = words
  }
  return content
}
