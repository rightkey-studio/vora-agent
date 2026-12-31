// What a failed request comes to, whatever engine it failed on.
import test from 'node:test'
import assert from 'node:assert/strict'
import { PartnerError } from '../partners/errors.js'
import { failureOf, recoversAt, recoveryText } from './failure.js'
import { EngineError } from './interface.js'

const NOW = new Date(2026, 11, 26, 15, 0, 30).getTime()
const failed = (code, message = 'HTTP 500 something in English', more = {}) => Object.assign(new EngineError(code, message), more)

test('a rate limit is waited out, by whatever name it comes', () => {
  for (const error of [failed('RATE_LIMIT'), failed('HTTP_429'), failed('rate-limited'), failed('request-failed', '', { failure: { code: 'RATE_LIMIT' } }), failed('request-failed', '', { failure: { status: 429 } }), { status: 429 }]) {
    assert.deepEqual([failureOf(error, NOW).waits, failureOf(error, NOW).final], [true, false])
  }
  assert.equal(failureOf(failed('RATE_LIMIT', '', { retryAfterMs: 4000 }), NOW).retryAfterMs, 4000)
  assert.equal(failureOf(failed('request-failed', '', { failure: { code: 'RATE_LIMIT', providerRetryAfterMs: 7000 } }), NOW).retryAfterMs, 7000)
  assert.equal(failureOf(failed('RATE_LIMIT', '', { retryAfterMs: 3_600_000 }), NOW).waits, false, 'nobody waits an hour in line')
})

test('quota that is gone is no rate limit, unless it is back within minutes', () => {
  assert.deepEqual(failureOf(failed('codex-usage-limit-exceeded', "You've hit your usage limit.", { engine: 'codex' }), NOW), { waits: false, final: true, words: 'ChatGPT 额度已用完' })
  assert.equal(failureOf(failed('codex-usage-limit-exceeded', "You've hit your usage limit. Try again at 6:20 PM.", { engine: 'codex' }), NOW).words, 'ChatGPT 额度已用完，12 月 26 日 18:20 恢复')
  assert.deepEqual(failureOf(failed('QUOTA', 'Usage limit reached, try again at 3:03 PM', { engine: 'pi' }), NOW), { waits: true, retryAfterMs: 150_000, final: false, words: 'Pi 额度已用完' })
  assert.equal(failureOf(failed('QUOTA', '', { resetsAt: (NOW + 86_400_000) / 1000 }), NOW).final, true)
})

test('nobody is told an engine’s own words; the host’s are for the user', () => {
  assert.equal(failureOf(failed('codex-error'), NOW).words, '这一轮没有完成')
  assert.equal(failureOf(new TypeError('x is not a function'), NOW).words, '这一轮没有完成')
  assert.equal(failureOf(undefined, NOW).words, '这一轮没有完成')
  assert.equal(failureOf(new PartnerError('voice-timeout', '模型没有响应'), NOW).words, '模型没有响应')
  assert.deepEqual(failureOf(failed('ACCOUNT_SIGN_IN_REQUIRED', '', { engine: 'opencode' }), NOW), { waits: false, final: true, words: 'OpenCode 登录已失效' })
})

test('an hour alone is the next time the clock shows it, and says nothing without the time of the failure', () => {
  const message = 'try again at 1:05 AM'
  assert.equal(recoversAt({ message }), null)
  assert.equal(recoveryText(recoversAt({ message }, NOW)), '12 月 27 日 01:05 恢复')
  assert.equal(recoversAt({ message: 'try again at 3:00 PM' }, NOW), NOW, 'the minute that has just begun')
  assert.equal(recoveryText(recoversAt({ message: 'try again at Dec 28th, 2026 4:27 PM.' }, NOW)), '12 月 28 日 16:27 恢复')
})
