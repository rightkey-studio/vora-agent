import { current } from '../runtime.js'
import { sha256, stableJson } from '../lib/ids.js'
import { json, parse } from '../store.js'
import { safeError } from '../config.js'

export class BudgetExceededError extends Error {
  constructor(service, window, seconds) {
    super(`${service} 调用预算已耗尽（${window}）`)
    this.retryAfterSeconds = seconds
    this.code = 'BUDGET'
  }
}
export class ReceiptBusyError extends Error {}
export class ReceiptUnknownError extends Error {
  constructor(id) {
    super(`回执 ${id} 结果未知；重试可能重复计费`)
    this.receiptId = id
    this.code = 'UNKNOWN_RECEIPT'
  }
}
export class ProviderRejectedError extends Error {
  constructor(message, status, retryable) {
    super(message)
    this.status = status
    this.retryable = retryable
  }
}
export const logicalKeyFor = (req) =>
  sha256(stableJson([req.service, req.purpose, req.subject, req.model, req.identity, req.attemptTag ?? '0']))
export function completeReceipt(id) {
  current().store.completeReceipt(id)
}
export function rejectReceivedResponse(id, error) {
  const { store, settings } = current()
  store.run(
    "UPDATE receipts SET status='invalid',error=?,updated_at=? WHERE id=?",
    safeError(error, settings),
    store.now(),
    id,
  )
}
function budget(store, settings, service) {
  const limits = { jina: [5, 50, 300], socialdata: [10, 100, 1000], dajiala: [5, 60, 500] }[service] ?? [
    settings.perMinute,
    settings.perHour,
    settings.perDay,
  ]
  for (const [i, window] of [60000, 3600000, 86400000].entries()) {
    const count = store.one(
      'SELECT count(*) n FROM attempts WHERE service=? AND started_at>?',
      service,
      store.now() - window,
    ).n
    if (limits[i] <= 0 || count >= limits[i])
      throw new BudgetExceededError(service, ['分钟', '小时', '日'][i], [60, 600, 3600][i])
  }
}
export async function paidRequest(req, call) {
  const { store, settings, signal } = current()
  signal.throwIfAborted()
  const key = logicalKeyFor(req),
    now = store.now()
  const claim = store.transaction(() => {
    let existing = store.one('SELECT * FROM receipts WHERE logical_key=?', key)
    if (existing && ['received', 'completed'].includes(existing.status)) return { reuse: existing }
    if (existing?.status === 'invalid') throw new ProviderRejectedError(existing.error, 422, false)
    if (existing?.status === 'pending') {
      if (now - existing.updated_at < 600000) throw new ReceiptBusyError('相同调用仍在执行')
      store.run("UPDATE receipts SET status='unknown',updated_at=? WHERE id=?", now, existing.id)
      existing = { ...existing, status: 'unknown', updated_at: now }
    }
    if (existing?.status === 'unknown') throw new ReceiptUnknownError(existing.id)
    budget(store, settings, req.service)
    let id = existing?.id
    if (id)
      store.run(
        "UPDATE receipts SET status='pending',attempts=attempts+1,error=NULL,updated_at=? WHERE id=?",
        now,
        id,
      )
    else
      id = Number(
        store.run(
          'INSERT INTO receipts(logical_key,service,purpose,subject,model,status,request,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
          key,
          req.service,
          req.purpose,
          req.subject ?? null,
          req.model ?? null,
          'pending',
          json(req.requestSummary ?? {}),
          now,
          now,
        ).lastInsertRowid,
      )
    const attempt = Number(
      store.run(
        "INSERT INTO attempts(receipt_id,service,status,started_at) VALUES (?,?,'pending',?)",
        id,
        req.service,
        now,
      ).lastInsertRowid,
    )
    return { id, attempt }
  })
  if (claim.reuse) return { receiptId: claim.reuse.id, response: parse(claim.reuse.response), reused: true }
  try {
    const result = await call()
    // The response commit precedes parsing and every business mutation, including during shutdown.
    store.transaction(() => {
      store.run(
        "UPDATE receipts SET status='received',response=?,updated_at=? WHERE id=?",
        json(result.response),
        store.now(),
        claim.id,
      )
      store.run(
        "UPDATE attempts SET status='received',usage=?,cost=?,finished_at=? WHERE id=?",
        json(result.usage),
        json(result.cost),
        store.now(),
        claim.attempt,
      )
    })
    return { receiptId: claim.id, response: result.response, reused: false }
  } catch (error) {
    const status = error instanceof ProviderRejectedError ? 'rejected' : 'unknown'
    store.transaction(() => {
      if (error.receivedResponse)
        store.run('UPDATE receipts SET response=? WHERE id=?', json(error.receivedResponse), claim.id)
      store.run(
        'UPDATE receipts SET status=?,error=?,updated_at=? WHERE id=?',
        status,
        safeError(error, settings),
        store.now(),
        claim.id,
      )
      store.run(
        'UPDATE attempts SET status=?,error=?,finished_at=? WHERE id=?',
        status,
        safeError(error, settings),
        store.now(),
        claim.attempt,
      )
    })
    throw error
  }
}
export function recoverReceipts(store) {
  const now = store.now()
  store.run("UPDATE receipts SET status='unknown' WHERE status='pending' AND updated_at<?", now - 600000)
  const rows = store.all(
    "SELECT id FROM receipts WHERE status='unknown' AND releases=0 AND updated_at<?",
    now - 1800000,
  )
  for (const { id } of rows) releaseReceipt(store, id, false)
}
export function releaseReceipt(store, id, manual) {
  return store.transaction(() => {
    const row = store.one('SELECT * FROM receipts WHERE id=?', id)
    if (!row || row.status !== 'unknown') throw Error('仅可重试结果未知的回执')
    if (!manual && (row.releases || store.now() - row.updated_at < 1800000)) throw Error('尚不能自动恢复')
    store.run(
      "UPDATE receipts SET status='rejected',releases=releases+1,updated_at=? WHERE id=?",
      store.now(),
      id,
    )
    store.audit('receipt.release', String(id), { manual, possibleDuplicateCharge: true })
    store.run("UPDATE jobs SET available_at=? WHERE status='waiting'", store.now())
    return { id, possibleDuplicateCharge: true }
  })
}
