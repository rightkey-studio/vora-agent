import { AsyncLocalStorage } from 'node:async_hooks'

const tasks = new AsyncLocalStorage()
export function current() {
  const value = tasks.getStore()
  if (!value) throw new Error('资讯操作缺少任务作用域')
  return value
}
export const inTask = (context, run) => tasks.run(context, run)
