/** Track only browser sign-ins initiated by this window. A refresh must never steal focus. */
export function authorizationReturn(show) {
  let vora = false
  let deepseek
  return (operation, payload, result) => {
    if (operation === 'account/session/sign-in') vora = payload.method === 'browser' && result.ok
    if (operation === 'account/session/cancel' || operation === 'account/session/sign-out') vora = false
    if (vora && operation.startsWith('account/session/') && result.ok && !result.value.waiting) {
      vora = false
      if (result.value.status === 'signed-in') show()
    }
    if (operation === 'preferences/deepseek/start') deepseek = result.attemptId
    if (operation === 'preferences/deepseek/cancel' || operation === 'preferences/deepseek/sign-out') deepseek = undefined
    if (deepseek && (operation === 'preferences/models' || operation === 'preferences/deepseek/start') && !result.waiting) {
      if (result.attemptId && result.attemptId !== deepseek) return
      deepseek = undefined
      if (['credential-stored', 'signed-in'].includes(result.status)) show()
    }
  }
}
