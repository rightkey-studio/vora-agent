import { SocialError, PLATFORMS } from './social-platforms.mjs'

/**
 * Whether the page's user is signed in, and whether its sign-in panel stands there to be used. A page reloads itself
 * shortly after loading, which discards a look in progress; a few quick retries ride over that.
 * @param {{ platform: string, page: object }} session
 * @returns {Promise<{ loggedIn: boolean, panel: boolean }>}
 */
export async function inspectLoginPage(session, { attempts = 3, interval = 300 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      if (new URL(session.page.url()).origin !== new URL(PLATFORMS[session.platform].home).origin) return { loggedIn: false, panel: true }
      return await session.page.evaluate(lookAtSession, { platform: session.platform })
    } catch (error) {
      if (attempt >= attempts || error instanceof SocialError) throw error instanceof SocialError ? error : new SocialError('network-error', '没能读取官方页面的登录状态，请重试')
      await new Promise(resolve => setTimeout(resolve, interval))
    }
  }
}

function lookAtSession({ platform }) {
  const visible = element => !!element && element.getClientRects().length > 0
  const panel = visible(document.querySelector(platform === 'douyin' ? '#login-panel-new' : '.login-container'))
  if (platform === 'douyin') {
    return { panel, loggedIn: localStorage.getItem('HasUserLogin') === '1' || document.cookie.split(';').some(value => value.trim() === 'LOGIN_STATUS=1') }
  }
  const info = window.__INITIAL_STATE__?.user?.userInfo
  const user = info?.value || info?._value || info
  return { panel, loggedIn: (!!user && !!(user.user_id || user.userId) && (user.guest === false || user.is_guest === false))
    || [...document.querySelectorAll('.main-container .user .link-wrapper .channel')].some(element => visible(element) && /\/user\/profile\//.test(element.getAttribute('href') || element.closest('a')?.getAttribute('href') || '')) }
}
