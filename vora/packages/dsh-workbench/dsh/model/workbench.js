import { randomUUID } from 'node:crypto'
import { actorContext } from './actor.js'
import * as cycles from './cycles.js'
import * as definitions from './definitions.js'
import { recordHistory } from './history.js'
import * as items from './items.js'
import * as links from './links.js'
import * as overviews from './overviews.js'
import * as plans from './plans.js'
import * as projects from './projects.js'
import { search } from './search.js'
import * as settings from './settings.js'
import * as transfer from './transfer.js'
import { integer, json } from './validate.js'
import * as workflow from './workflow.js'
import { systemTimeZone, workDate } from './work-date.js'

export class Workbench {
  constructor(store, { now = Date.now, id = randomUUID, onChange = () => {}, timeZone = systemTimeZone() } = {}) {
    this.store = store
    this.now = now
    this.id = id
    this.onChange = onChange
    this.timeZone = timeZone
  }

  actor(value) {
    return actorContext(value)
  }

  workDate(now = this.now()) {
    return workDate(now, { dayStartsAt: settings.readSettings(this).dayStartsAt, timeZone: this.timeZone })
  }

  audit(recordKind, recordId, operation, actor, before, after, now) {
    this.store.run(
      'INSERT INTO audit_events (id, record_kind, record_id, operation, actor_kind, actor_ref, quote, source_json, before_json, after_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      this.id(), recordKind, recordId, operation, actor.kind, actor.ref, actor.quote, json(actor.source),
      before === undefined ? null : json(before), after === undefined ? null : json(after), now,
    )
  }

  commit(recordKind, recordId, operation, now) {
    const cursor = Number(this.store.run('INSERT INTO change_events (record_kind, record_id, operation, created_at) VALUES (?, ?, ?, ?)', recordKind, recordId, operation, now).lastInsertRowid)
    this.store.afterCommit(() => this.onChange({ cursor, recordKind, recordId, operation, createdAt: now }))
    return cursor
  }

  latestCursor() {
    return Number(this.store.one('SELECT COALESCE(MAX(cursor), 0) AS cursor FROM change_events').cursor)
  }

  changesAfter(cursor, limit = 200) {
    return this.store.all('SELECT * FROM change_events WHERE cursor > ? ORDER BY cursor LIMIT ?', integer(cursor, 'cursor', { min: 0 }), integer(limit, 'limit', { min: 1, max: 1_000 }))
  }

  auditLog({ recordKind, recordId, limit = 100 } = {}) {
    return this.store.all('SELECT * FROM audit_events WHERE (? IS NULL OR record_kind = ?) AND (? IS NULL OR record_id = ?) ORDER BY created_at DESC, rowid DESC LIMIT ?', recordKind ?? null, recordKind ?? null, recordId ?? null, recordId ?? null, integer(limit, 'limit', { min: 1, max: 1_000 }))
  }

  recordHistory(input) {
    return recordHistory(this, input)
  }

  reindexItem(itemId) {
    items.reindexItem(this, itemId)
  }

  itemSummaries(where, params) {
    return items.itemSummaries(this, where, params)
  }

  getSettings() { return settings.getSettings(this) }
  updateSettings(input, actor) { return settings.updateSettings(this, input, actor) }

  listDefinitions() { return definitions.listDefinitions(this) }
  tagUsage() { return definitions.tagUsage(this) }
  executorUsage() { return definitions.executorUsage(this) }
  spaceSummaries() { return definitions.spaceSummaries(this) }
  createSpace(input, actor) { return definitions.createSpace(this, input, actor) }
  updateSpace(input, actor) { return definitions.updateSpace(this, input, actor) }
  setSpaceArchived(input, actor) { return definitions.setSpaceArchived(this, input, actor) }
  createType(input, actor) { return definitions.createType(this, input, actor) }
  updateType(input, actor) { return definitions.updateType(this, input, actor) }
  createResolution(input, actor) { return definitions.createResolution(this, input, actor) }
  updateResolution(input, actor) { return definitions.updateResolution(this, input, actor) }
  createTag(input, actor) { return definitions.createTag(this, input, actor) }
  updateTag(input, actor) { return definitions.updateTag(this, input, actor) }
  createExecutor(input, actor) { return definitions.createExecutor(this, input, actor) }
  updateExecutor(input, actor) { return definitions.updateExecutor(this, input, actor) }

  createProject(input, actor) { return projects.createProject(this, input, actor) }
  updateProject(input, actor) { return projects.updateProject(this, input, actor) }
  setProjectStatus(input, actor) { return projects.setProjectStatus(this, input, actor) }
  listProjects(input) { return projects.listProjects(this, input) }
  getProject(input) { return projects.getProject(this, input) }

  createItem(input, actor) { return items.createItem(this, input, actor) }
  updateItem(input, actor) { return items.updateItem(this, input, actor) }
  setItemDeleted(input, actor) { return items.setItemDeleted(this, input, actor) }
  getItem(input) { return items.getItem(this, input) }
  listItems(input) { return items.listItems(this, input) }
  planDay(input, actor) { return items.planDay(this, input, actor) }

  setStatus(input, actor) { return workflow.setStatus(this, input, actor) }
  addVerification(input, actor) { return workflow.addVerification(this, input, actor) }
  addOccurrence(input, actor) { return workflow.addOccurrence(this, input, actor) }
  reviewItem(input, actor) { return workflow.reviewItem(this, input, actor) }

  addChecklistItem(input, actor) { return links.addChecklistItem(this, input, actor) }
  updateChecklistItem(input, actor) { return links.updateChecklistItem(this, input, actor) }
  addDependency(input, actor) { return links.addDependency(this, input, actor) }
  removeDependency(input, actor) { return links.removeDependency(this, input, actor) }

  ensureCurrentCycle() { return cycles.ensureCurrentCycle(this) }
  getCycle(input) { return cycles.getCycle(this, input) }
  saveCycleDraft(input, actor) { return cycles.saveCycleDraft(this, input, actor) }
  confirmCyclePlan(input, actor) { return cycles.confirmCyclePlan(this, input, actor) }
  today() { return cycles.today(this) }

  proposePlan(input, actor) { return plans.proposePlan(this, input, actor) }
  commitPlan(input, actor) { return plans.commitPlan(this, input, actor) }
  cancelPlan(input, actor) { return plans.cancelPlan(this, input, actor) }
  getPlan(input) { return plans.getPlan(this, input) }

  search(input) { return search(this, input) }

  getOverview(input) { return overviews.getOverview(this, input) }
  claimOverview(input) { return overviews.claimOverview(this, input) }
  finishOverview(input) { return overviews.finishOverview(this, input) }
  failOverview(input) { return overviews.failOverview(this, input) }
  mottoSource() { return overviews.mottoSource(this) }
  adviceSource() { return overviews.adviceSource(this) }

  exportData() { return transfer.exportData(this) }
  importData(snapshot, actor) { return transfer.importData(this, snapshot, actor) }
}
