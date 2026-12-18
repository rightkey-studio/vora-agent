import { SocialError, PLATFORMS } from './social-platforms.mjs'

const QR_SELECTORS = { douyin: '#animate_qrcode_container img', xiaohongshu: '.login-container .qrcode-img' }
const QR_ERRORS = { 'open-login': '无法打开官网扫码入口', 'wait-qr': '官网未显示二维码', 'wait-image': '官网二维码未完成加载', 'read-image': '无法读取官网二维码图片' }

function officialPage(session) {
  if (new URL(session.page.url()).origin !== new URL(PLATFORMS[session.platform].home).origin) throw new SocialError('page-unavailable', '请打开登录窗口并回到平台官网')
}

// Showing or hiding the window never decides an operation's outcome; a closed window simply reports false.
export async function setBrowserVisible(session, visible) {
  try { return await session.page.setVisible(visible) } catch { return false }
}

// A guest page reloads itself shortly after loading, which discards a look in progress; a few quick retries
// ride over that before the page counts as unavailable.
export async function inspectLoginPage(session, { attempts = 3, interval = 300 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try { return await lookAtSession(session) }
    catch (error) {
      if (attempt >= attempts || error instanceof SocialError) throw error instanceof SocialError ? error : new SocialError('login-page-unavailable', '无法读取官网登录状态，请打开登录窗口检查')
      await new Promise(resolve => setTimeout(resolve, interval))
    }
  }
}

async function lookAtSession(session) {
  officialPage(session)
  return session.page.evaluate(({ platform, selector }) => {
    const visible = element => !!element && element.getClientRects().length > 0
    const qr = document.querySelector(selector)
    const panel = document.querySelector(platform === 'douyin' ? '#login-panel-new' : '.login-container')
    let loggedIn = false
    if (platform === 'douyin') {
      loggedIn = localStorage.getItem('HasUserLogin') === '1' || document.cookie.split(';').some(value => value.trim() === 'LOGIN_STATUS=1')
    } else {
      const info = window.__INITIAL_STATE__?.user?.userInfo
      const user = info?.value || info?._value || info
      loggedIn = !!user && !!(user.user_id || user.userId) && (user.guest === false || user.is_guest === false)
      loggedIn ||= [...document.querySelectorAll('.main-container .user .link-wrapper .channel')].some(element => visible(element) && /\/user\/profile\//.test(element.getAttribute('href') || element.closest('a')?.getAttribute('href') || ''))
    }
    return { loggedIn, qrSource: visible(qr) ? qr.getAttribute('src') || '' : '', expired: visible(panel) && /二维码.{0,6}(失效|过期)|扫码.{0,6}(失效|过期)/.test(panel.textContent || '') }
  }, { platform: session.platform, selector: QR_SELECTORS[session.platform] })
}

// One short look at the login page: click the login entry once it is rendered, and read the QR code once it
// has loaded. Each look is separate because a guest page reloads itself shortly after its first load, which
// discards any script still waiting inside it.
function lookAtLogin({ platform, selector }) {
  const visible = element => !!element && element.getClientRects().length > 0
  const image = document.querySelector(selector)
  if (visible(image)) {
    if (!image.complete || !image.naturalWidth) return { phase: 'wait-image' }
    const source = image.getAttribute('src') || ''
    if (/^data:image\/png;base64,/i.test(source)) return { phase: 'read-image', source, encoded: source.slice(source.indexOf(',') + 1) }
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
    canvas.getContext('2d').drawImage(image, 0, 0)
    return { phase: 'read-image', source, encoded: canvas.toDataURL('image/png').split(',')[1] }
  }
  const trigger = platform === 'xiaohongshu'
    ? [...document.querySelectorAll('.side-bar-component.login-btn button')].find(visible)
    : [...document.querySelectorAll('button, a, p, span')].find(element => visible(element) && element.children.length === 0 && /^登录(?:\/注册)?$/.test(element.textContent.trim()))
  if (!trigger) return { phase: 'open-login' }
  // Once per page load: a second click would close the panel the first one opened.
  if (!window.__dshContentLoginRequested) { window.__dshContentLoginRequested = true; (trigger.closest('button') || trigger).click() }
  return { phase: 'wait-qr' }
}

export async function prepareLoginQr(session, signal, { timeout = 20000, interval = 200 } = {}) {
  signal?.throwIfAborted()
  officialPage(session)
  let phase = 'open-login'
  for (const end = Date.now() + timeout; Date.now() < end;) {
    let look = null
    try { look = await session.page.evaluate(lookAtLogin, { platform: session.platform, selector: QR_SELECTORS[session.platform] }) } catch {}
    signal?.throwIfAborted()
    if (look) phase = look.phase
    if (look?.encoded) {
      const bytes = Buffer.from(look.encoded, 'base64')
      if (bytes.length && bytes.length <= 1024 * 1024 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { bytes, source: look.source }
      break
    }
    await new Promise(resolve => setTimeout(resolve, interval))
  }
  throw new SocialError('login-page-unavailable', QR_ERRORS[phase] + '，请打开登录窗口完成登录', { phase })
}
