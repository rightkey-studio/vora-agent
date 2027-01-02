/** The line on the new conversation page, by date, hour and name. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'

registerHooks({ resolve: (id, context, next) => id === './account/index.jsx' ? { url: 'data:text/javascript,export const session = {}', shortCircuit: true } : next(id, context) })
const { greeting } = await import('./greeting.mjs')
const at = (month, day, hour) => new Date(2027, month - 1, day, hour)

test('the time of day greets the user by name, and by none when there is none', () => {
  const hours = { 4: '晚上好', 5: '早上好', 10: '早上好', 11: '中午好', 12: '中午好', 13: '下午好', 17: '下午好', 18: '晚上好', 23: '晚上好' }
  for (const [hour, words] of Object.entries(hours)) assert.match(greeting(at(3, 2, Number(hour)), 'zh', '小周'), new RegExp(`^${words}，小周。`), hour)
  assert.equal(greeting(at(3, 2, 9), 'zh', ''), '早上好。今天想做点什么？')
  assert.equal(greeting(at(3, 2, 9), 'en', 'Alex'), 'Good morning, Alex. What would you like to do today?')
})

test('Christmas comes before the time of day, on its two days only', () => {
  for (const day of [24, 25]) assert.match(greeting(at(12, day, 9), 'zh', '小周'), /^圣诞节快乐，小周。/)
  for (const day of [23, 26]) assert.match(greeting(at(12, day, 9), 'zh', '小周'), /^早上好，小周。/)
})

test('the new year is greeted by name through the first half of January', () => {
  for (const day of [1, 2, 15]) assert.match(greeting(at(1, day, 9), 'zh', '小周'), /^新年快乐，小周。/)
  assert.match(greeting(at(1, 2, 9), 'en', 'Alex'), /^Happy New Year, Alex\. /)
  assert.match(greeting(at(1, 2, 9), 'zh', ''), /^新年快乐。/)
  assert.match(greeting(at(1, 16, 9), 'zh', '小周'), /^早上好，小周。/)
  assert.match(greeting(at(12, 31, 9), 'zh', '小周'), /^早上好，小周。/)
})

test('the question stays the same through a day and changes with the next', () => {
  const ask = date => greeting(date, 'zh', '').split('。')[1]
  assert.equal(ask(at(3, 2, 9)), ask(at(3, 2, 20)))
  assert.notEqual(ask(at(3, 2, 9)), ask(at(3, 3, 9)))
})
