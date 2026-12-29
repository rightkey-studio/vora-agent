/** Why a generation or an image tool failed, as a phrase of the canvas's texts. */
import { activeStatuses } from './model/tasks.mjs'

const SIDE_LIMIT = /image side out of range/
const rules = [
  [/^generation_no_image/, 'noImage'], [/^generation_interrupted$/, 'interrupted'], [/^reference_unavailable$/, 'reference'], [/^invalid_input$/, 'input'], [/^(save_failed|image_count_mismatch)$/, 'save'],
  // The service's own account or lines, never the user's credits.
  [/authorization failed|no auth available|auth_unavailable|service is temporarily unavailable|insufficient_user_quota|^upstream_account|\bArrearage\b|account is in good standing|insufficient (account )?(balance|quota)|payment_required|no available channel/i, 'service'],
  [/^prompt_blocked$/, 'promptBlocked'], [/^moderation_unavailable$/, 'contentCheck'], [/copyright|intellectual property/i, 'copyright'], [/public figures?|likeness/i, 'likeness'],
  [/^upstream_moderation/, 'upstreamModeration'], [/moderation|safety|content.?policy|blocked/i, 'moderation'], [/^generation_rejected/, 'rejected'], [/model (\S+ )?(does )?not exist/i, 'model'],
  [SIDE_LIMIT, 'imageSize'], [/couldn't complete (your|this) request|problem on our side/i, 'busy'], [/completed without images/i, 'noImage'], [/invalid_value|model_not_found|not supported|unsupported/i, 'rejected'],
  [/stream|disconnect|EOF|time.?out|did not finish within|name resolution|gateway|connection|unavailable|overloaded|\b50[234]\b/i, 'upstream'],
]

const toolRules = [
  [/^rejected$/, 'toolRejected'], [/^(unauthorized|unavailable)$/, 'toolOff'], [/^timeout$/, 'toolTimeout'], [/^too_large$/, 'toolTooLarge'], [/^source_unavailable$/, 'toolSource'], [/^(result_unavailable|invalid)$/, 'toolResult'],
  [/^save_failed$/, 'toolSave'], [/^interrupted$/, 'toolInterrupted'], [/^moderation_blocked$/, 'toolModeration'], [/^moderation_unavailable$/, 'contentCheck'],
]

/** @returns {string} `fail.<reason>`. The provider's own words stay out of the page. */
export function failureOf(task) {
  const code = task?.error_code || ''
  if (task?.tool) return 'fail.' + (toolRules.find(([pattern]) => pattern.test(code))?.[1] ?? 'tool')
  return 'fail.' + (rules.find(([pattern]) => pattern.test(code))?.[1] ?? 'unknown')
}

/** @returns {number} Milliseconds the run took, or has taken so far. */
export function elapsed(task, now = Date.now()) {
  if (Number(task?.duration_ms) > 0) return Number(task.duration_ms)
  const time = value => Number(value) > 0 ? (Number(value) > 1e11 ? Number(value) : Number(value) * 1000) : Date.parse(value ?? '') || 0
  const started = time(task?.started_at || task?.created_at)
  if (!started) return 0
  return Math.max(0, (activeStatuses.has(task.status) ? now : time(task.completed_at) || now) - started)
}
