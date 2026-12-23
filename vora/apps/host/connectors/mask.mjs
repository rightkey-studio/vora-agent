/** What of a connector's address or command may be shown, and the keys it holds. */
import { joinCommand } from '../../../packages/client-api/connectors.mjs'
import { maskText } from '../../../packages/client-api/tool-details.mjs'

export const HIDDEN = '[redacted]'
const SECRET_NAME = /(?:key|token|secret|pat|pass(?:word|wd|phrase)?|auth|authorization|credentials?|cookie|signature|headers?)$|^-H$/iu
// A run of letters and digits nobody would type as a name, or a UUID.
const OPAQUE = /[a-z0-9]{24}|(?=[a-z]*[0-9])(?=[0-9]*[a-z])[a-z0-9]{16}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/iu

function decoded(value) {
  try { return decodeURIComponent(value) } catch { return value } // Not percent-encoded: it stands for itself.
}

/**
 * @param {{ kind: string, url?: string, command?: string, args?: string[] }} row
 * @returns {{ shown: string, secrets: string[] }} Services take keys under any name, so every query value counts as one.
 */
export function maskAddress(row) {
  const secrets = []
  const secret = value => {
    if (!value) return value
    secrets.push(value, decoded(value))
    return HIDDEN
  }
  const address = url => {
    const [, start, path, query = ''] = /^([a-z][a-z0-9+.-]*:\/\/[^/?#]*)([^?#]*)(.*)$/isu.exec(url)
    return start + path.split('/').map(part => OPAQUE.test(part) ? secret(part) : part).join('/') +
      query.replace(/([?&#][^=&#]*=)([^&#]*)|([?&#])([^=&#]+)(?=[&#]|$)/gu, (_, name, value, mark, bare) => name ? name + secret(value) : mark + (OPAQUE.test(bare) ? secret(bare) : bare))
  }
  const word = value => /^[a-z][a-z0-9+.-]*:\/\//iu.test(value) ? address(value) : !/[/\\]/u.test(value) && OPAQUE.test(value) ? secret(value) : value
  let shown
  if (row.kind === 'remote') shown = address(row.url)
  else {
    let named = false
    shown = joinCommand([row.command, ...row.args.map(arg => {
      const flag = /^(-{1,2}[^=\s]+|[A-Za-z_]\w*)=(.*)$/su.exec(arg)
      const follows = named && !arg.startsWith('--')
      named = !flag && /^-/u.test(arg) && SECRET_NAME.test(arg)
      if (follows) return secret(arg)
      if (flag) return flag[1] + '=' + (SECRET_NAME.test(flag[1]) ? secret(flag[2]) : word(flag[2]))
      return word(arg)
    })])
  }
  return { shown: maskText(shown), secrets }
}
