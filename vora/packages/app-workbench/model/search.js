import { itemSummaries, resolveItemId } from './items.js'
import { mapProject } from './projects.js'
import { boolean, closedObject, id, integer, text, WorkbenchError } from './validate.js'

function exactKey(wb, query) {
  try {
    return resolveItemId(wb, query)
  } catch (error) {
    if (error instanceof WorkbenchError && error.code === 'not-found') return null
    throw error
  }
}

// unicode61 keeps continuous Chinese as one token, so substrings are matched
// literally besides FTS ranking (KB-081).
export function search(wb, input) {
  closedObject(input, ['query', 'spaceId', 'includeDone', 'limit'], 'search')
  const query = text(input.query, 'query', { required: true, max: 200 })
  const includeDone = input.includeDone === undefined ? false : boolean(input.includeDone, 'includeDone')
  const limit = input.limit === undefined ? 20 : integer(input.limit, 'limit', { min: 1, max: 100 })
  const spaceId = input.spaceId === undefined ? null : id(input.spaceId, 'spaceId')
  const parts = query.split(/\s+/).filter(Boolean)
  const match = parts.map((part) => `"${part.replaceAll('"', '""')}"`).join(' AND ')
  const ranked = wb.store.all('SELECT item_id FROM work_item_search WHERE work_item_search MATCH ? ORDER BY bm25(work_item_search) LIMIT 500', match)
  const literal = wb.store.all(`SELECT item_id FROM work_item_search WHERE ${parts.map(() => "instr(lower(keys || char(10) || title || char(10) || body || char(10) || tags), lower(?)) > 0").join(' AND ')} LIMIT 500`, ...parts)
  const exact = exactKey(wb, query)
  const order = [...new Set([...(exact === null ? [] : [exact]), ...ranked.map((row) => row.item_id), ...literal.map((row) => row.item_id)])]
  const clauses = ['w.deleted_at IS NULL', `w.id IN (${order.map(() => '?').join(', ') || 'NULL'})`]
  const params = [...order]
  if (!includeDone) clauses.push("w.status <> 'done'")
  if (spaceId !== null) {
    clauses.push('w.space_id = ?')
    params.push(spaceId)
  }
  const position = new Map(order.map((itemId, index) => [itemId, index]))
  const items = itemSummaries(wb, clauses.join(' AND '), params, { limit: 500 }).toSorted((left, right) => position.get(left.id) - position.get(right.id)).slice(0, limit)
  const projectClauses = [`${parts.map(() => "instr(lower(title || char(10) || outcome), lower(?)) > 0").join(' AND ')}`]
  const projectParams = [...parts]
  if (!includeDone) projectClauses.push("status NOT IN ('done', 'dropped')")
  if (spaceId !== null) {
    projectClauses.push('space_id = ?')
    projectParams.push(spaceId)
  }
  const projects = wb.store.all(`SELECT * FROM projects WHERE ${projectClauses.join(' AND ')} ORDER BY updated_at DESC LIMIT ?`, ...projectParams, limit).map(mapProject)
  return { items, projects, cursor: wb.latestCursor() }
}
