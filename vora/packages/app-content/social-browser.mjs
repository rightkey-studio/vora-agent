import { SocialError } from './social-platforms.mjs'

// A platform is signed in to and read through its own page, which the desktop app keeps (apps/desktop/sites.mjs).
// This gives the library the small part of a browser it uses: a page that visits an address, says where it is and
// runs a function.
const ANSWER_MS = 40_000
const PROBLEMS = {
  'site-unreachable': ['network-error', '没能打开官方页面，检查网络后再试'],
  'site-closed': ['page-closed', '官方页面已关闭，请重试'],
}

/**
 * @param {((operation: string, payload: object) => Promise<unknown>) | undefined} desktop Asks the app around the Host.
 * @returns {{ open: (platform: string) => Promise<object>, clear: (platform: string) => Promise<void> }}
 *   `open` gives the platform's page; `clear` closes it and forgets everything it stored.
 */
export function createSites(desktop) {
  async function ask(operation, payload) {
    if (!desktop) throw new SocialError('browser-unavailable', '请在 Vora Agent 桌面应用里使用')
    let timer
    const late = new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new SocialError('network-error', '官方页面没有响应，请重试')), ANSWER_MS) })
    try { return await Promise.race([desktop(operation, payload), late]) }
    catch (error) {
      const known = PROBLEMS[error.code]
      throw known ? new SocialError(...known) : error
    } finally { clearTimeout(timer) }
  }

  async function open(platform) {
    await ask('site/open', { platform })
    let url = 'about:blank', closed = false
    const tell = async (operation, payload) => {
      try {
        const answer = await ask(operation, { platform, ...payload })
        url = answer.url
        return answer.value
      } catch (error) {
        if (error.code === 'page-closed') closed = true
        throw error
      }
    }
    return {
      url: () => url,
      isClosed: () => closed,
      goto: address => tell('site/visit', { url: address }),
      evaluate: (run, input) => tell('site/run', { code: `(${run})(${JSON.stringify(input) ?? ''})` }),
      // The app closes its pages itself when it quits, so nothing waits for the answer.
      close() { closed = true; void desktop('site/close', { platform }).catch(() => { /* Already gone. */ }) },
    }
  }

  return { open, clear: async platform => { await ask('site/clear', { platform }) } }
}
