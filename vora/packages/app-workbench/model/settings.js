import { authorize } from './actor.js'
import { boolean, closedObject, fail, integer, json, patchObject, text, version } from './validate.js'

export const DEFAULT_SETTINGS = Object.freeze({
  dayStartsAt: '04:00',
  cycleWeeks: 1,
  carryUnfinished: true,
  cycleStartsOn: 1,
  carryAlertThreshold: 2,
  reviewReminder: true,
  activeProjectLimit: 5,
  requirePlannedDate: false,
  requireProjectTargetDate: false,
})

const VALIDATORS = {
  dayStartsAt(value) {
    const clock = text(value, 'dayStartsAt', { required: true, max: 5 })
    const match = /^(\d{2}):(\d{2})$/.exec(clock)
    if (match === null || Number(match[2]) > 59 || Number(match[1]) * 60 + Number(match[2]) > 12 * 60) {
      fail('bad-request', 'dayStartsAt 必须是 00:00 到 12:00 之间的 HH:MM')
    }
    return clock
  },
  cycleWeeks: (value) => integer(value, 'cycleWeeks', { min: 1, max: 4 }),
  carryUnfinished: (value) => boolean(value, 'carryUnfinished'),
  cycleStartsOn: (value) => integer(value, 'cycleStartsOn', { min: 1, max: 7 }),
  carryAlertThreshold: (value) => integer(value, 'carryAlertThreshold', { min: 1, max: 20 }),
  reviewReminder: (value) => boolean(value, 'reviewReminder'),
  activeProjectLimit: (value) => integer(value, 'activeProjectLimit', { min: 1, max: 20 }),
  requirePlannedDate: (value) => boolean(value, 'requirePlannedDate'),
  requireProjectTargetDate: (value) => boolean(value, 'requireProjectTargetDate'),
}

export function validateSetting(key, value) {
  if (!Object.hasOwn(VALIDATORS, key)) fail('bad-request', `未知设置 ${key}`)
  return VALIDATORS[key](value)
}

export function readSettings(wb) {
  const stored = Object.fromEntries(wb.store.all('SELECT key, value_json FROM settings').map((row) => [row.key, JSON.parse(row.value_json)]))
  return { ...DEFAULT_SETTINGS, ...stored }
}

// Every update bumps at least one row, so the sum is a monotonic revision.
function settingsVersion(wb) {
  return Number(wb.store.one('SELECT COALESCE(SUM(version), 0) AS version FROM settings').version)
}

export function getSettings(wb) {
  return { settings: readSettings(wb), version: settingsVersion(wb) }
}

export function updateSettings(wb, input, actorValue) {
  closedObject(input, ['expectedVersion', 'patch'], 'updateSettings')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '修改「任务看板」的设置')
  const patch = Object.fromEntries(Object.entries(patchObject(input.patch, Object.keys(DEFAULT_SETTINGS))).map(([key, value]) => [key, validateSetting(key, value)]))
  const expectedVersion = version(input.expectedVersion)
  const now = wb.now()
  return wb.store.transaction(() => {
    const actualVersion = settingsVersion(wb)
    if (actualVersion !== expectedVersion) fail('conflict', '设置已被其他操作修改', { expectedVersion, actualVersion })
    const before = readSettings(wb)
    for (const [key, value] of Object.entries(patch)) {
      wb.store.run('INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, version = version + 1, updated_at = excluded.updated_at', key, json(value), now)
    }
    const after = readSettings(wb)
    wb.audit('settings', 'settings', 'update', actor, before, after, now)
    const cursor = wb.commit('settings', 'settings', 'update', now)
    return { settings: after, version: settingsVersion(wb), cursor }
  })
}
