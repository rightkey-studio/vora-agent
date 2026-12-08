import { readFileSync } from 'node:fs'
import { sha256 } from '../lib/ids.js'
import { current } from '../runtime.js'

const aliases = JSON.parse(readFileSync(new URL('../../prompts/aliases.json', import.meta.url), 'utf8'))
export function rules(settings = {}) {
  const catalog = JSON.parse(readFileSync(new URL('../../prompts/rules.json', import.meta.url), 'utf8'))
  return catalog.map((rule) => {
    const text = settings[rule.key]?.trim() ? settings[rule.key] : rule.text
    if (
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > rule.maxLength ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)
    )
      throw Error(`提示词无效：${rule.label}`)
    return { ...rule, text, revision: sha256(text), overridden: Boolean(settings[rule.key]?.trim()) }
  })
}
function raw(name) {
  const row = current().rules.find((r) => r.key === aliases[name])
  if (!row) throw Error(`提示词不存在：${name}`)
  return row.text
}
const TOKEN = /\{\{(>\s*)?([A-Za-z][\w.-]*)\s*\}\}/g
function expand(name, stack = []) {
  if (stack.includes(name)) throw Error(`提示词循环引用：${[...stack, name].join(' → ')}`)
  const used = [name]
  const text = raw(name).replace(TOKEN, (token, include, key) => {
    if (!include) return token
    const child = expand(key, [...stack, name])
    used.push(...child.used)
    return child.text
  })
  return { text, used }
}
export function promptText(name, values = {}) {
  const all = { siteName: '资讯热点', ...values }
  return expand(name).text.replace(TOKEN, (_token, _include, key) => {
    if (all[key] === undefined) throw Error(`提示词 ${name} 缺少变量 ${key}`)
    return all[key]
  })
}
export function promptVersion(...names) {
  const used = [...new Set(names.flatMap((n) => expand(n).used))].sort()
  return names.join('+') + '@' + sha256(used.map((n) => n + '\n' + raw(n) + '\n').join('')).slice(0, 10)
}
export function validateRules() {
  const defaults = JSON.parse(readFileSync(new URL('../../prompts/rules.json', import.meta.url), 'utf8'))
  const variables = new Set(
    defaults.flatMap((row) => [...row.text.matchAll(TOKEN)].filter((m) => !m[1]).map((m) => m[2])),
  )
  for (const name of Object.keys(aliases)) {
    const expanded = expand(name)
    for (const token of expanded.text.matchAll(TOKEN))
      if (!variables.has(token[2])) throw Error('未知模板变量：' + token[2])
  }
}
