// How far a session may act without asking (Cindy's three permission modes).
// The mode is part of the session's route. Each engine says which modes it
// can offer now and turns the chosen one into its own sandbox and approval
// settings; `ask` is what a route naming no mode means, and what any mode the
// engine cannot offer falls back to, so a route never widens access by accident.
export const PERMISSION_ASK = 'ask'
export const PERMISSION_AUTO = 'auto'
export const PERMISSION_FULL = 'full'

export const PERMISSION_MODES = Object.freeze({
  [PERMISSION_ASK]: Object.freeze({ id: PERMISSION_ASK, name: '请求批准', description: '工作区内可读写，越界的操作先问你' }),
  [PERMISSION_AUTO]: Object.freeze({ id: PERMISSION_AUTO, name: '帮我批准', description: '越界的操作交给自动审查，高风险的会被拒绝或再问你' }),
  [PERMISSION_FULL]: Object.freeze({ id: PERMISSION_FULL, name: '完全访问', description: '可改任意文件、联网执行命令，不再询问' }),
})

/** The mode a route runs with among those its engine offers now. */
export function permissionOf(route, offered) {
  return offered.includes(route?.permission) ? route.permission : PERMISSION_ASK
}
