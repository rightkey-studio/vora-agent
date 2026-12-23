/** Classify known turn-failure codes into actionable guidance for the timeline. */
import { engineName } from '../../../packages/partners/ui/composer-tools.js'

const QUOTA_CODES = new Set(['codex-usage-limit-exceeded', 'QUOTA', 'ACCOUNT_QUOTA', 'HTTP_402'])
const RATE_LIMIT_CODES = new Set(['RATE_LIMIT', 'HTTP_429'])
const CREDENTIAL_CODES = new Set(['MISSING_CREDENTIAL', 'INVALID_CREDENTIAL', 'AUTH', 'HTTP_401'])
const SIGN_IN_CODES = new Set(['ACCOUNT_SIGN_IN_REQUIRED', 'ACCOUNT_TOKEN_INVALID'])

function subjectOf(engine) {
  if (!engine || engine === 'dsh') return '当前模型'
  return engineName(engine)
}

/**
 * When the provider says the limit lifts, as "12 月 22 日 16:27 恢复". Reads `resetsAt`/`resets_at`
 * (epoch seconds, epoch ms or a date string), else the "try again at …" tail of the raw message.
 * @param {{ resetsAt?: number | string, resets_at?: number | string, message?: string } | null | undefined} content
 * @returns {string} Empty when no time can be read.
 */
export function recovery(content) {
  const given = content?.resetsAt ?? content?.resets_at
  const written = typeof content?.message === 'string' ? content.message.match(/try again at ([^.]+?)\.?$/i)?.[1] : null
  const value = typeof given === 'number' ? (given < 1e12 ? given * 1000 : given) : given ?? written?.replace(/(\d)(st|nd|rd|th)\b/g, '$1')
  if (value === undefined || value === null) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')} 恢复`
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
  const who = subjectOf(engine)
  if (code === 'thread-in-use') {
    return {
      kind: 'in-use',
      title: '对话正在 ChatGPT 或 Codex 中使用',
      hint: '完全退出 ChatGPT 后可重试',
      action: { id: 'continue', label: '新开对话继续' },
    }
  }
  if (QUOTA_CODES.has(code)) {
    return {
      kind: 'quota',
      title: `${who} 额度已用完`,
      hint: recovery(content),
      action: { id: 'switch-model', label: '换个模型' },
    }
  }
  if (RATE_LIMIT_CODES.has(code)) {
    return {
      kind: 'rate-limit',
      title: `${who} 暂时被限流`,
      hint: recovery(content),
      action: { id: 'switch-model', label: '换个模型' },
    }
  }
  if (CREDENTIAL_CODES.has(code)) {
    return {
      kind: 'credential',
      title: `${who} 密钥缺失或无效`,
      hint: '',
      action: { id: 'setup', label: '去设置' },
    }
  }
  if (SIGN_IN_CODES.has(code)) {
    return {
      kind: 'sign-in',
      title: `${who} 登录已失效`,
      hint: '',
      action: { id: engine === 'codex' || engine === 'antigravity' ? 'engines' : 'setup', label: '去登录' },
    }
  }
  return null
}
