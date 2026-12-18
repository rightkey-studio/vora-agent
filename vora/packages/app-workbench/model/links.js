import { authorize } from './actor.js'
import { findItem, itemDetail, lockItem, resolveItemId, updateItemState } from './items.js'
import { boolean, closedObject, fail, id, integer, text, version } from './validate.js'

const MAX_CHECKLIST = 50

function checklist(wb, itemId) {
  return wb.store.all('SELECT * FROM checklist_items WHERE item_id = ? ORDER BY position, created_at, id', itemId)
    .map((row) => ({ id: row.id, text: row.text, done: row.done === 1, position: row.position }))
}

function renumber(wb, ids) {
  ids.forEach((checklistItemId, position) => wb.store.run('UPDATE checklist_items SET position = ? WHERE id = ?', position, checklistItemId))
}

// Re-reads the item: a plan commit adds several children to one item in a row.
export function addChecklistItemInTransaction(wb, itemId, value, actor, now) {
  const item = findItem(wb, itemId)
  const entry = text(value, 'text', { required: true, max: 500 })
  const before = checklist(wb, item.id)
  if (before.length >= MAX_CHECKLIST) fail('capacity', `子步骤最多 ${MAX_CHECKLIST} 个`)
  wb.store.run('INSERT INTO checklist_items (id, item_id, position, text, created_at) VALUES (?, ?, ?, ?, ?)', wb.id(), item.id, before.length, entry, now)
  updateItemState(wb, item, {}, actor, 'checklist', now, { extra: { before: { checklist: before }, after: { checklist: checklist(wb, item.id) } } })
}

export function addChecklistItem(wb, input, actorValue) {
  closedObject(input, ['itemId', 'expectedVersion', 'text'], 'addChecklistItem')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '添加子步骤')
  const expectedVersion = version(input.expectedVersion)
  const now = wb.now()
  return wb.store.transaction(() => {
    const item = lockItem(wb, input.itemId, expectedVersion)
    addChecklistItemInTransaction(wb, item.id, input.text, actor, now)
    return { item: itemDetail(wb, item.id), cursor: wb.latestCursor() }
  })
}

export function updateChecklistItem(wb, input, actorValue) {
  closedObject(input, ['itemId', 'expectedVersion', 'checklistItemId', 'text', 'done', 'position', 'remove'], 'updateChecklistItem')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '修改子步骤')
  const expectedVersion = version(input.expectedVersion)
  const checklistItemId = id(input.checklistItemId, 'checklistItemId')
  const remove = input.remove === undefined ? false : boolean(input.remove, 'remove')
  if (remove && ['text', 'done', 'position'].some((key) => input[key] !== undefined)) fail('bad-request', '删除子步骤时不能同时修改它')
  const now = wb.now()
  return wb.store.transaction(() => {
    const item = lockItem(wb, input.itemId, expectedVersion)
    const before = checklist(wb, item.id)
    const current = before.find((entry) => entry.id === checklistItemId)
    if (current === undefined) fail('not-found', `找不到子步骤 ${checklistItemId}`)
    if (remove) {
      wb.store.run('DELETE FROM checklist_items WHERE id = ?', checklistItemId)
      renumber(wb, before.filter((entry) => entry.id !== checklistItemId).map((entry) => entry.id))
    } else {
      if (input.text !== undefined) wb.store.run('UPDATE checklist_items SET text = ? WHERE id = ?', text(input.text, 'text', { required: true, max: 500 }), checklistItemId)
      if (input.done !== undefined) {
        const done = boolean(input.done, 'done')
        if (done !== current.done) wb.store.run('UPDATE checklist_items SET done = ?, done_at = ? WHERE id = ?', done ? 1 : 0, done ? now : null, checklistItemId)
      }
      if (input.position !== undefined) {
        const position = integer(input.position, 'position', { min: 0, max: before.length - 1 })
        const order = before.map((entry) => entry.id).filter((entryId) => entryId !== checklistItemId)
        order.splice(position, 0, checklistItemId)
        renumber(wb, order)
      }
    }
    updateItemState(wb, item, {}, actor, 'checklist', now, { extra: { before: { checklist: before }, after: { checklist: checklist(wb, item.id) } } })
    return { item: itemDetail(wb, item.id), cursor: wb.latestCursor() }
  })
}

function reaches(wb, from, to) {
  const stack = [from]
  const seen = new Set()
  while (stack.length > 0) {
    const current = stack.pop()
    if (current === to) return true
    if (seen.has(current)) continue
    seen.add(current)
    for (const row of wb.store.all('SELECT depends_on_id FROM dependencies WHERE item_id = ?', current)) stack.push(row.depends_on_id)
  }
  return false
}

function dependencies(wb, itemId) {
  return wb.store.all('SELECT depends_on_id FROM dependencies WHERE item_id = ? ORDER BY created_at, depends_on_id', itemId).map((row) => row.depends_on_id)
}

export function addDependencyInTransaction(wb, itemId, dependsOnRef, actor, now) {
  const item = findItem(wb, itemId)
  const targetId = resolveItemId(wb, dependsOnRef)
  if (targetId === item.id) fail('bad-request', '工作项不能依赖自己')
  const target = findItem(wb, targetId, { includeDeleted: true })
  if (target.deletedAt !== null) fail('conflict', `依赖的工作项 ${target.key} 已删除`)
  if (wb.store.one('SELECT 1 FROM dependencies WHERE item_id = ? AND depends_on_id = ?', item.id, targetId)) fail('conflict', '依赖已存在')
  if (reaches(wb, targetId, item.id)) fail('dependency-cycle', `依赖会成环：${target.key} 已经直接或间接依赖 ${item.key}`)
  const before = dependencies(wb, item.id)
  wb.store.run('INSERT INTO dependencies (item_id, depends_on_id, created_by, created_at) VALUES (?, ?, ?, ?)', item.id, targetId, actor.label, now)
  updateItemState(wb, item, {}, actor, 'dependency', now, { extra: { before: { dependsOn: before }, after: { dependsOn: dependencies(wb, item.id) } } })
  wb.commit('item', targetId, 'dependents', now)
}

export function addDependency(wb, input, actorValue) {
  closedObject(input, ['itemId', 'expectedVersion', 'dependsOnId'], 'addDependency')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '设置依赖')
  const expectedVersion = version(input.expectedVersion)
  const now = wb.now()
  return wb.store.transaction(() => {
    const item = lockItem(wb, input.itemId, expectedVersion)
    addDependencyInTransaction(wb, item.id, input.dependsOnId, actor, now)
    return { item: itemDetail(wb, item.id), cursor: wb.latestCursor() }
  })
}

export function removeDependency(wb, input, actorValue) {
  closedObject(input, ['itemId', 'expectedVersion', 'dependsOnId'], 'removeDependency')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '移除依赖')
  const expectedVersion = version(input.expectedVersion)
  const now = wb.now()
  return wb.store.transaction(() => {
    const item = lockItem(wb, input.itemId, expectedVersion)
    const targetId = resolveItemId(wb, input.dependsOnId)
    const before = dependencies(wb, item.id)
    if (!before.includes(targetId)) fail('not-found', '依赖不存在')
    wb.store.run('DELETE FROM dependencies WHERE item_id = ? AND depends_on_id = ?', item.id, targetId)
    updateItemState(wb, item, {}, actor, 'dependency', now, { extra: { before: { dependsOn: before }, after: { dependsOn: dependencies(wb, item.id) } } })
    wb.commit('item', targetId, 'dependents', now)
    return { item: itemDetail(wb, item.id), cursor: wb.latestCursor() }
  })
}
