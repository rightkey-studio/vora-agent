// What Vora itself lets a partner do besides talking and working: the system abilities (伙伴设置「能力 · 系统」).
//
// To add one: name it here, provide what it does to SystemRequests (core/system/requests.js), and give it a row in the client's
// `SYSTEM` (apps/client/partners/parts.jsx) and a card (apps/client/groups/Requests.jsx).
import { PartnerError } from './errors.js'

/** By id. `name` is what the user and the partners call it. */
export const ABILITIES = Object.freeze({
  groups: Object.freeze({ name: '拉群' }),
  conversations: Object.freeze({ name: '新建对话' }),
  projects: Object.freeze({ name: '新建项目' }),
  partners: Object.freeze({ name: '新建伙伴' }),
  schedules: Object.freeze({ name: '设定时任务' }),
})

/** How far the user lets a partner go with one: `off`, it does not have it; `ask`, the user is asked each time; `always`, it goes ahead. */
export const LEAVES = Object.freeze(['off', 'ask', 'always'])
export const DEFAULT_LEAVE = 'ask'
/** As the settings call them. */
export const LEAVE_NAMES = Object.freeze({ off: '关闭', ask: '先问我', always: '总是允许' })

/**
 * The leave for every ability, with the default where the user chose nothing.
 * @param {Record<string, unknown>} [chosen]
 * @returns {Record<string, 'off' | 'ask' | 'always'>}
 */
export const leavesOf = (chosen = {}) => Object.fromEntries(Object.keys(ABILITIES).map(id => [id, LEAVES.includes(chosen[id]) ? chosen[id] : DEFAULT_LEAVE]))

/**
 * What a client asks to change, as it is.
 * @param {unknown} changes
 * @returns {Record<string, 'off' | 'ask' | 'always'>}
 */
export function assertLeaves(changes) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new PartnerError('bad-request', '系统能力的设置无效')
  for (const [id, leave] of Object.entries(changes)) {
    if (!Object.hasOwn(ABILITIES, id)) throw new PartnerError('bad-request', `没有这项系统能力：${id}`)
    if (!LEAVES.includes(leave)) throw new PartnerError('bad-request', `「${ABILITIES[id].name}」只能选关闭、先问我或总是允许`)
  }
  return changes
}
