// What a sign-in failure tells the user: what went wrong and what to do, in words (U-108). `field` names the input it
// belongs to, so the panel marks that input instead of printing a line of red text. Anything else stays in the Host log.
const MESSAGES = {
  'email-invalid': ['邮箱格式不对，请检查后重试', 'email'],
  'code-invalid': ['验证码不对或已过期，请重新输入或重新获取', 'code'],
  'too-many': ['尝试太频繁了，请稍后再试', null],
  unavailable: ['这种登录方式暂时不可用，请换一种方式', null],
  network: ['连不上 Vora，请检查网络后重试', null],
  server: ['Vora 暂时没有响应，请稍后重试', null],
  denied: ['浏览器里没有完成登录，请重试', null],
  timeout: ['浏览器登录超时了，请重试', null],
  browser: ['没能打开浏览器，请重试', null],
  cancelled: ['已取消登录', null],
  'signed-out': ['登录已失效，请重新登录', null],
  storage: ['登录信息读写失败，请检查磁盘空间后重试', null],
}

export class SignInError extends Error {
  constructor(code, detail) {
    const [message, field] = MESSAGES[code] ?? MESSAGES.server
    super(message)
    this.code = Object.hasOwn(MESSAGES, code) ? code : 'server'
    this.field = field
    // For the Host log only.
    this.detail = detail
  }

  // DSH's RPC envelope keeps only code, message and details (dsh-client-connection rpcErrorSchema), so the field
  // travels in details.
  toJSON() { return { code: this.code, message: this.message, details: this.field ? { field: this.field } : {} } }
}
