import { PartnerError } from './core/partners/errors.js'
import { fields, flag, text } from './rpc-fields.js'

// The scheduled tasks' Connection RPC endpoints: what the user sees of them, and what the user does to them without
// asking a partner. A client reads them with `schedules/list` and follows them by long polling `schedules/events`.
export const SCHEDULE_ENDPOINTS = ['schedules/list', 'schedules/events', 'schedules/update', 'schedules/delete', 'schedules/restore', 'schedules/run']

/**
 * @param {{ schedules: import('./core/schedules/schedules.js').Schedules }} partners
 * @returns {Record<string, (payload: object, signal?: AbortSignal) => unknown>} by endpoint.
 */
export function scheduleHandlers({ schedules }) {
  const idOf = (endpoint, payload) => text(fields(endpoint, payload, ['taskId']).taskId, 'taskId ')
  return {
    // The cursor is read with the tasks, in the same tick, so no event falls between the two.
    'schedules/list': payload => {
      fields('schedules/list', payload, [])
      const tasks = schedules.list()
      return { tasks, cursor: schedules.watch().cursor }
    },
    'schedules/events': (payload, signal) => schedules.wait(fields('schedules/events', payload, ['cursor']).cursor, signal),
    'schedules/update': payload => {
      const { taskId, on, rule } = fields('schedules/update', payload, ['taskId'], ['on', 'rule'])
      if (on === undefined && rule === undefined) throw new PartnerError('bad-request', '没有写要改什么')
      return schedules.update(text(taskId, 'taskId '), { ...(on !== undefined && { on: flag(on, 'on ') }), ...(rule !== undefined && { rule }) })
    },
    'schedules/delete': payload => {
      schedules.delete(idOf('schedules/delete', payload))
      return {}
    },
    'schedules/restore': payload => schedules.restore(idOf('schedules/restore', payload)),
    'schedules/run': payload => schedules.run(idOf('schedules/run', payload)),
  }
}
