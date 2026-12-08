import { canonical, closedObject, fail, isObject, oneOf, text } from './validate.js'

// Permissions are enforced here, not only in tools: the tool layer proves
// `humanTurn` with requireHuman and passes the user's words as `quote`.
export function actorContext(value) {
  closedObject(value, ['kind', 'ref', 'source', 'humanTurn', 'turnId', 'quote'], 'actor')
  const kind = oneOf(value.kind, ['human', 'assistant'], 'actor.kind')
  const ref = text(value.ref, 'actor.ref', { required: true, max: 200 })
  if (value.source !== undefined && !isObject(value.source)) fail('bad-request', 'actor.source 必须是对象')
  const source = value.source === undefined ? {} : canonical(value.source)
  if (kind === 'human') {
    if (value.humanTurn !== undefined || value.turnId !== undefined || value.quote !== undefined) fail('bad-request', '人类操作不带 humanTurn、turnId 或 quote')
    return { kind, ref, source, humanTurn: true, turnId: null, quote: null, label: `human:${ref}` }
  }
  if (value.humanTurn !== undefined && typeof value.humanTurn !== 'boolean') fail('bad-request', 'actor.humanTurn 必须是布尔值')
  return {
    kind,
    ref,
    source,
    humanTurn: value.humanTurn === true,
    turnId: value.turnId === undefined ? null : text(value.turnId, 'actor.turnId', { required: true, max: 200 }),
    quote: value.quote === undefined ? null : text(value.quote, 'actor.quote', { required: true, max: 2_000 }),
    label: `assistant:${ref}`,
  }
}

export const SYSTEM_ACTOR = Object.freeze({ kind: 'system', ref: 'workbench', source: {}, humanTurn: false, turnId: null, quote: null, label: 'system:workbench' })

export function authorize(actor, level, action) {
  if (actor.kind === 'human') return
  if (!actor.humanTurn) fail('forbidden', `${action}需要本轮人类写入授权`)
  if (level === 'quoted' && actor.quote === null) fail('forbidden', `${action}需要用户本轮明确要求，请在 quote 中附上用户原话`)
}
