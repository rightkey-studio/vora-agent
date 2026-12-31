/** Words of Vora 移动端 and what they depend on. */
import { timeAgo } from '../time.mjs'

/** Where the app is downloaded: the page the code leads to, which offers the newest one. */
export const PAGE = 'https://vora.rightkey.studio/agent#as-pocket'

export const labels = {
  zh: {
    loading: '读取中', retry: '重试', enabled: '允许手机控制', enabledHint: '用同一个 Vora 账号登录的手机可以使用这台电脑上的伙伴', unreachable: '连不上 Vora，正在自动重试',
    awakeOnPower: '接通电源时保持唤醒', awakeOnBattery: '使用电池时保持唤醒', lid: '合上盖子后仍会睡眠',
    openAtLogin: '登录电脑时自动启动', loginBlocked: '需要在系统设置里允许', systemSettings: '打开系统设置', loginFailed: '系统没有接受这项设置，请稍后重试',
    phones: '已登录的手机', online: '在线', offline: '离线', remove: '移除',
    empty: email => `在手机上用 ${email || '同一个 Vora 账号'} 登录后，会显示在这里`,
    seenNow: '刚刚在线', seen: time => `上次在线 ${time}前`, seenOn: date => `上次在线 ${date}`,
    busy: '有任务正在运行，请结束后再试', relaunchFailed: '没能重新打开，请手动退出后再打开',
    problems: {
      'sign-in': ['需要登录 Vora 账号', '登录', 'signIn'], 'sign-in-again': ['需要重新登录一次', '重新登录', 'signInAgain'],
      ask: ['连接手机需要使用系统钥匙串', '授权', 'allow'], locked: ['没有得到系统钥匙串的允许，手机连不上', '重新打开', 'relaunch'],
      'key-unavailable': ['连接密钥读写失败，手机连不上，请检查磁盘空间和文件权限', '重试', 'reconnect'], replaced: ['另一台电脑正在使用同一个连接', '重新连接', 'reconnect'],
      outdated: ['当前版本太旧，请更新 Vora Agent'], failed: ['连接出错了', '重新连接', 'reconnect'],
    },
  },
  en: {
    loading: 'Loading', retry: 'Retry', enabled: 'Allow phone control', enabledHint: 'Phones signed in to the same Vora account can use the partners on this computer', unreachable: 'Cannot reach Vora. Retrying automatically',
    awakeOnPower: 'Keep awake when plugged in', awakeOnBattery: 'Keep awake on battery', lid: 'Closing the lid still puts it to sleep',
    openAtLogin: 'Open at login', loginBlocked: 'Needs to be allowed in system settings', systemSettings: 'Open system settings', loginFailed: 'The system did not accept this setting. Try again later',
    phones: 'Signed-in phones', online: 'Online', offline: 'Offline', remove: 'Remove',
    empty: email => `Phones signed in with ${email || 'the same Vora account'} appear here`,
    seenNow: 'Online just now', seen: time => `Last online ${time} ago`, seenOn: date => `Last online ${date}`,
    busy: 'Work is running. Try again when it is done', relaunchFailed: 'Could not reopen. Quit and open the app yourself',
    problems: {
      'sign-in': ['Sign in to your Vora account', 'Sign in', 'signIn'], 'sign-in-again': ['You need to sign in once more', 'Sign in again', 'signInAgain'],
      ask: ['Connecting phones needs the system keychain', 'Allow', 'allow'], locked: ['The system keychain was not allowed, so phones cannot connect', 'Reopen', 'relaunch'],
      'key-unavailable': ['The connection key could not be read or saved, so phones cannot connect. Check disk space and file permissions', 'Retry', 'reconnect'], replaced: ['Another computer is using the same connection', 'Reconnect', 'reconnect'],
      outdated: ['This version is too old. Update Vora Agent'], failed: ['The connection failed', 'Reconnect', 'reconnect'],
    },
  },
}

/**
 * @param {{ state: string, signedIn: boolean }} view The desktop's view of the connection.
 * @param {boolean} known Whether the app itself is signed in to Vora.
 * @param {string | null} [keychain] State of the key store; `ask` while the user has not been told why it is needed.
 * @returns {string | null} Key of `problems`; null while nothing asks for the user.
 */
export function problemOf({ state, signedIn }, known, keychain) {
  if (!signedIn || state === 'sign-in') return known ? 'sign-in-again' : 'sign-in'
  if (state === 'locked' && keychain === 'ask') return 'ask'
  return Object.hasOwn(labels.zh.problems, state) ? state : null
}

/** @returns {string} When a phone was last there, in words. */
export function lastSeen(t, shell, at, now = Date.now()) {
  const ago = timeAgo(shell, at, now)
  return !ago ? '' : ago === shell.justNow ? t.seenNow : ago.includes('/') ? t.seenOn(ago) : t.seen(ago)
}
