/** Classify known turn-failure codes into actionable guidance for the timeline. */
import { failureKind, failureTitle, recoversAt, recoveryText } from '../../../packages/partners/core/engine/failure.js'

const ACTIONS = {
  credential: () => ({ id: 'setup', label: '去设置' }),
  'sign-in': engine => ({ id: engine === 'dsh' || !engine ? 'setup' : 'engines', label: '去登录' }),
}

/**
 * When the provider says the limit lifts, as "12 月 22 日 16:27 恢复".
 * @param {{ resetsAt?: number | string, resets_at?: number | string, message?: string } | null | undefined} content
 * @returns {string} Empty when no time can be read.
 */
export function recovery(content) {
  const at = recoversAt(content)
  return at === null || Number.isNaN(at) ? '' : recoveryText(at)
}

/**
 * Map a persisted `turn-failed` error payload to a title, what else helps or the recovery time when the
 * provider gave one (`hint`, otherwise empty), and a one-click recovery action. Returns `null` when the code is unrecognized so
 * the caller falls back to the raw error line.
 * @param {{ kind?: string, code?: string, message?: string } | null | undefined} content
 * @param {string | null | undefined} engine
 * @returns {{ kind: 'quota' | 'rate-limit' | 'credential' | 'sign-in' | 'in-use', title: string, hint: string, action: { id: 'switch-model' | 'setup' | 'engines' | 'continue', label: string } } | null}
 */
export function turnFailure(content, engine) {
  const code = content?.code
  if (typeof code !== 'string' || !code) return null
  if (code === 'thread-in-use') {
    return {
      kind: 'in-use',
      title: '对话正在 ChatGPT 或 Codex 中使用',
      hint: '完全退出 ChatGPT 后可重试',
      action: { id: 'continue', label: '新开对话继续' },
    }
  }
  const kind = failureKind(code)
  if (!kind) return null
  const limited = kind === 'quota' || kind === 'rate-limit'
  return { kind, title: failureTitle(kind, engine), hint: limited ? recovery(content) : '', action: ACTIONS[kind]?.(engine) ?? { id: 'switch-model', label: '换个模型' } }
}
