// What the sign-in stage and the account row of the settings say. A failure comes from the Host in Chinese words with
// its code; in English it is said by the code. The line under a title has room for about 42 letters.
import { createContext, useContext } from 'react'

export const WORDS = {
  zh: {
    consentFirst: '请先阅读并同意用户协议和隐私政策', consent: ['我已阅读并同意 ', '用户协议', ' 和 ', '隐私政策'],
    welcome: '欢迎使用 Vora Agent', signInTo: '登录 Vora 账号', forCanvas: '画布和出图需要 Vora 账号', forFeature: '这项功能需要 Vora 账号',
    inBrowser: '在浏览器里登录 Vora 账号', mock: '模拟登录，不连接 Vora 服务器', about: '登录 Vora 账号，使用 Vora 的全部功能',
    withoutCanvas: '先用全能模式', skip: '暂不登录', email: '邮箱', sendCode: '获取验证码', or: '或', browser: '在浏览器中登录',
    enterCode: '输入验证码', sentTo: email => `已发送到 ${email}`, codeHint: '6 位验证码', code: '验证码', signIn: '登录',
    changeEmail: '更换邮箱', resendIn: seconds => `${seconds} 秒后可重新发送`, resend: '重新发送',
    finish: '在浏览器中完成登录', opened: '已在浏览器打开 Vora，点「授权」后会回到这里', waiting: '等待浏览器登录', reopen: '重新打开浏览器', cancel: '取消',
    failed: '连接失败', retry: '重试', connecting: '正在连接 Vora Agent', close: '关闭',
    account: 'Vora 账号', credits: count => `积分 ${count}`, whySignIn: '登录后使用 Vora 的功能', guest: '未登录', signOut: '退出登录',
    errors: {},
  },
  en: {
    consentFirst: 'Please agree to these first', consent: ['I agree to the ', 'Terms of Service', ' and ', 'Privacy Policy'],
    welcome: 'Welcome to Vora Agent', signInTo: 'Sign in to Vora', forCanvas: 'Canvas and images need a Vora account', forFeature: 'This feature needs a Vora account',
    inBrowser: 'Sign in to Vora in your browser', mock: 'Mock sign-in, not connected to Vora', about: 'Sign in to use everything in Vora',
    withoutCanvas: 'Use General mode for now', skip: 'Not now', email: 'Email', sendCode: 'Send code', or: 'or', browser: 'Sign in with browser',
    enterCode: 'Enter the code', sentTo: email => `Sent to ${email}`, codeHint: '6-digit code', code: 'Code', signIn: 'Sign in',
    changeEmail: 'Change email', resendIn: seconds => `Resend in ${seconds} s`, resend: 'Resend',
    finish: 'Finish in your browser', opened: 'Authorize Vora Agent there to come back', waiting: 'Waiting for the browser', reopen: 'Open browser again', cancel: 'Cancel',
    failed: 'Could not connect', retry: 'Retry', connecting: 'Connecting to Vora Agent', close: 'Close',
    account: 'Vora account', credits: count => `${count} credits`, whySignIn: 'Sign in to use Vora features', guest: 'Not signed in', signOut: 'Sign out',
    errors: {
      'email-invalid': 'Check the email address and try again', 'code-invalid': 'This code is wrong or expired', 'too-many': 'Too many attempts. Try again later',
      unavailable: 'Not available now. Try another way', network: 'Cannot reach Vora. Check your network', server: 'Vora is not responding. Try again later',
      denied: 'Sign-in was not finished in the browser', timeout: 'The browser sign-in timed out. Try again', browser: 'Could not open the browser. Try again',
      cancelled: 'Sign-in cancelled', 'signed-out': 'Your sign-in has expired. Sign in again', storage: 'Could not access sign-in data. Check disk',
      local: 'Vora Agent did not answer. Try again',
      failed: 'Something went wrong. Please try again',
    },
  },
}

export const Words = createContext(WORDS.zh)
export const useWords = () => useContext(Words)

/** @param {{ code?: string, message: string }} error As the Host or the session store tells it. */
export const said = (error, t) => t.errors[error.code] ?? t.errors.failed ?? error.message
