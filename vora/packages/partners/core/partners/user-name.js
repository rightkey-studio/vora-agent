import { PartnerError } from './errors.js'

/**
 * How the user is called goes to every partner, so only what they said themself in this turn is taken for it.
 * @param {string} name
 * @param {{ turn: () => { inputs: { text: string, grants: { userTask: boolean } }[] } }} call - of the tool that takes it.
 * @returns {string}
 */
export function nameInWords(name, call) {
  const known = text => text.replace(/\s+/gu, '').toLowerCase()
  const said = call.turn().inputs.filter(input => input.grants.userTask).some(input => known(input.text).includes(known(name)))
  if (!said) throw new PartnerError('user-only', '称呼要用用户这次说的原话')
  return name
}
