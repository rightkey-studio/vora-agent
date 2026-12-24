/** Navigation identifiers in the desktop client have no panel namespace. */
const record = value => value && typeof value === 'object' && !Array.isArray(value)
const keys = (value, allowed) => record(value) && Object.keys(value).every(key => allowed.includes(key))
const groups = ['partners', 'projects', 'dialogues']
const valid = id => typeof id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(id)

/**
 * @param {object} value Untrusted renderer or database input.
 * @returns {boolean} Whether all entries have a bounded ID and known placement.
 */
export function navigation(value) {
  if (!keys(value, ['collapsed', 'apps']) || !keys(value.collapsed, groups) ||
      !groups.every(key => typeof value.collapsed[key] === 'boolean') ||
      !keys(value.apps, ['order', 'placement'])) return false
  const { order, placement } = value.apps
  return Array.isArray(order) && order.length <= 100 && order.every(valid) && new Set(order).size === order.length &&
    record(placement) && Object.keys(placement).length <= 100 && Object.entries(placement).every(([id, location]) =>
      valid(id) && ['top', 'more', 'hidden'].includes(location))
}

// Where pages were by default while the editor still saved every page, whether the user had moved it or not. `plugins`
// tells such a record: it is always there in one, and never in a record that keeps only what differs.
const FORMER = { 'dsh-workbench': 'more', schedules: 'top', plugins: 'top', 'dsh-content': 'more', 'win-aigc': 'more', 'dsh-skill-map': 'more' }

/**
 * @param {object} prefs Valid desktop preferences.
 * @returns {object} The same without the places nobody chose, so those pages follow today's defaults.
 */
export function dropFormerDefaults(prefs) {
  const { placement } = prefs.apps
  if (placement.plugins !== FORMER.plugins) return prefs
  return { ...prefs, apps: { ...prefs.apps, placement: Object.fromEntries(Object.entries(placement).filter(([id, location]) => FORMER[id] !== location)) } }
}

/**
 * @param {object} value Assistant navigation file from the selected data profile.
 * @returns {object} Desktop preferences retaining entries for disabled plugins.
 */
export function migrateNavigation(value) {
  if (![2, 3].includes(value?.version) || !record(value.collapsed) || !Array.isArray(value.apps?.order) ||
      !record(value.apps.placement)) throw Error('Invalid navigation file')
  const canonical = id => id.replace(/^panel:/, '')
  const entries = Object.entries(value.apps.placement)
  const placement = Object.fromEntries(entries.map(([id, location]) => [canonical(id), location]))
  const collapsed = Object.fromEntries(groups.map(key => [key,
    value.version === 2 && key !== 'partners' ? false : value.collapsed[key] ?? false]))
  const prefs = { collapsed, apps: { order: value.apps.order.map(canonical), placement } }
  if (entries.length !== Object.keys(placement).length || !navigation(prefs)) throw Error('Ambiguous or invalid navigation file')
  return prefs
}
