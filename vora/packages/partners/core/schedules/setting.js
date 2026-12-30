// Partners setting the scheduled tasks for the user (伙伴自己设定时任务): the `scheduled_task_create` and
// `scheduled_task_change` tools, what the user sees of them, and what they do. Whether the user is asked first, and what
// an answer does, is the same for every ability (system/requests.js); the tasks themselves are schedules.js's.
import { quoteReference } from '../engine/suggestion.js'
import { tool } from '../engine/tool.js'
import { PartnerError } from '../partners/errors.js'
import { alike, named } from '../system/matter.js'
import { MINUTES_MAX, MINUTES_MIN, REPEATS, isRule, momentText, nextAfter, ruleText } from './timing.js'

const TITLE_MAX = 30
const WORDS_MAX = 2000
const REF = 4
const MINUTE = 60_000
const cut = (text, max) => [...text.trim()].slice(0, max).join('')
const line = text => text.replace(/\s+/g, ' ')
const two = value => String(value).padStart(2, '0')

const CHANGES = Object.freeze({ update: '修改', pause: '暂停', resume: '恢复', delete: '删除' })
const WHEN = {
  repeat: { type: 'string', enum: [...REPEATS], description: 'once 只一次；every 每隔一段时间；day 每天；work 周一到周五；week 每周的某几天；month 每月的某一天' },
  time: { type: 'string', description: '几点，24 小时制，如 09:00。every 不用写' },
  date: { type: 'string', description: 'once 用：哪一天，如 2027-01-05' },
  after_minutes: { type: 'integer', description: 'once 用：用户说「过多久」时写从现在起多少分钟，这时不写 date 和 time' },
  weekdays: { type: 'array', items: { type: 'integer' }, description: 'week 用：周几，1 是周一，7 是周日' },
  month_day: { type: 'integer', description: 'month 用：几号，1 到 31；那个月没有这一天就在最后一天' },
  every_minutes: { type: 'integer', description: `every 用：隔多少分钟，${MINUTES_MIN} 到 ${MINUTES_MAX}` },
}
const TITLE = { type: 'string', description: '名字，就是这件事，不超过 12 个字，不要写时间' }
const CONTENT = { type: 'string', description: '到点要做什么、做到什么程度。照用户的说法写完整，到时候只看这一段；用户没说的不要加' }

// The rule a call describes; null when it says nothing of the time.
function ruleOf({ repeat, time, date, after_minutes: after, weekdays: days, month_day: monthDay, every_minutes: minutes }, now) {
  if (repeat === undefined) {
    if ([time, date, after, days, monthDay, minutes].some(value => value !== undefined)) throw new PartnerError('invalid-input', '改时间要把 repeat 一起写上')
    return null
  }
  if (repeat === 'once' && after !== undefined) {
    // Never earlier than what was asked for.
    const at = new Date(Math.ceil((now + after * MINUTE) / MINUTE) * MINUTE)
    return { repeat, date: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`, time: `${two(at.getHours())}:${two(at.getMinutes())}` }
  }
  const rule = { once: { repeat, time, date }, every: { repeat, minutes, from: now }, day: { repeat, time }, work: { repeat, time }, week: { repeat, time, days }, month: { repeat, time, monthDay } }[repeat]
  if (!isRule(rule)) throw new PartnerError('invalid-input', `时间写得不对。${{ once: 'once 要写 date（如 2027-01-05）和 time（如 09:00），或者写 after_minutes', every: `every 要写 every_minutes，${MINUTES_MIN} 到 ${MINUTES_MAX}`, week: 'week 要写 time（如 09:00）和 weekdays（1 到 7）', month: 'month 要写 time（如 09:00）和 month_day（1 到 31）' }[repeat] ?? `${repeat} 要写 time，如 09:00`}`)
  return rule
}

/** @implements {import('../system/requests.js').Provided} */
export class ScheduleSetting {
  /** @param {{ schedules: import('./schedules.js').Schedules, requests: import('../system/requests.js').SystemRequests }} options */
  constructor({ schedules, requests }) {
    Object.assign(this, { schedules, requests })
    requests.provide('schedules', this)
  }

  get now() { return this.schedules.clock.now() }

  chatOf({ partnerId, sessionId }) { return this.schedules.registry.isTask(sessionId) ? sessionId : partnerId }

  // ── what is asked for, and doing it ──

  possible({ change, taskId, rule, partnerId }) {
    if (rule && nextAfter(rule, this.now) === null) return false
    const task = this.schedules.of(partnerId).find(row => row.id === taskId)
    return change === 'create' || Boolean(task) && (change !== 'resume' || nextAfter(task.rule, this.now) !== null)
  }

  shown({ name, change, rule, words }) { return { name, reason: '', change, rule, words } }

  grant(request) {
    const { change, taskId, name, words, rule } = request
    if (change === 'delete') {
      this.schedules.delete(taskId)
      return { made: null, fresh: false, name, text: `定时任务「${quoteReference(name)}」已经删掉，不会再执行。${TELL}` }
    }
    const task = change === 'create' ? this.schedules.add({ chatId: this.chatOf(request), title: name, words, rule })
      : this.schedules.update(taskId, change === 'update' ? { title: name, ...(words && { words }), ...(rule && { rule }) } : { on: change === 'resume' })
    return { made: { kind: 'schedule', id: task.id }, fresh: change === 'create', name, text: doneText(change, task) }
  }

  standing(id) {
    const task = this.schedules.store.all().find(row => row.id === id)
    return task ? { name: task.title, rule: task.rule } : null
  }

  refused({ change, name }) { return `用户没有同意${change === 'create' ? '设' : CHANGES[change]}定时任务「${quoteReference(name)}」。用户没有再说话之前不要再提。告诉用户你知道了，然后结束这一轮。` }

  gone({ change, name }) { return `没有${change === 'create' ? '设成' : CHANGES[change]}定时任务「${quoteReference(name)}」：${change === 'create' || change === 'update' ? '时间已经过了，或者这个任务不在了' : '这个任务不在了，或者只做一次的时间已经过了'}。告诉用户，然后结束这一轮。` }

  // ── the tools ──

  tools(state) {
    return [
      tool('scheduled_task_create', '设一个定时任务：到点你会在这段对话里自动收到它，做完在这里告诉用户。用户说要在以后某个时间、或者定期做一件事、提醒 TA 一件事时用；现在就能做完的不要用。时间没说清先问用户。一次设一个。不要用别的办法代替（日历、系统的定时工具、自己等着）。你还不能自己设时，用户会看到一张请求卡片，这时说一句想设什么，等 TA 点「允许」，就结束这一轮。', {
        title: TITLE, content: CONTENT, ...WHEN,
      }, ['title', 'content', 'repeat'], (args, call) => this.create(state, args, call)),
      tool('scheduled_task_change', '改你名下的一个定时任务：改时间、改内容、暂停、恢复或删除。只在用户要你改时用。你还不能自己改时，用户会看到一张请求卡片。', {
        task: { type: 'string', description: '哪一个，写编号或名字，先用 scheduled_task_list 查' },
        change: { type: 'string', enum: Object.keys(CHANGES), description: 'update 改时间、内容或名字；pause 暂停；resume 恢复；delete 删除' },
        title: { ...TITLE, description: '新名字，不改就不写' }, content: { ...CONTENT, description: `新的内容，写完整的一段，不改就不写。${CONTENT.description}` }, ...WHEN,
      }, ['task', 'change'], (args, call) => this.change(state, args, call)),
    ]
  }

  create(state, { title, content, ...when }, call) {
    const [name, words] = [cut(line(title), TITLE_MAX), cut(content, WORDS_MAX)]
    if (!this.requests.mayMake(state, 'schedules', name, call)) return REFUSED
    if (!name || !words) throw new PartnerError('invalid-input', '定时任务要写名字（title）和要做的事（content）')
    const rule = ruleOf(when, this.now)
    this.schedules.firstOf(rule)
    const chatId = this.chatOf(state)
    if (this.schedules.of(state.partnerId).some(task => task.chatId === chatId && alike(task.title) === alike(name))) throw new PartnerError('schedule-exists', `这段对话里已经有叫「${name}」的定时任务。要改它就用 scheduled_task_change，另一件事就换个名字`)
    return this.want(state, { change: 'create', name, taskId: null, words, rule })
  }

  change(state, { task: ref, change, title, content, ...when }, call) {
    const own = this.schedules.of(state.partnerId), wanted = ref.replace(/^#/, '').trim()
    const found = own.filter(task => wanted.length >= REF && task.id.startsWith(wanted) || alike(task.title) === alike(wanted))
    if (found.length !== 1) throw new PartnerError('not-found', found.length ? `叫「${ref}」的定时任务有 ${found.length} 个，写编号` : `你没有叫「${ref}」的定时任务。${own.length ? `你有：${named(own.map(task => ({ name: task.title })))}` : '你现在一个都没有'}`)
    const [task] = found
    const name = change === 'update' && title?.trim() ? cut(line(title), TITLE_MAX) : task.title
    if (!this.requests.mayMake(state, 'schedules', name, call)) return REFUSED
    const rule = change === 'update' ? ruleOf(when, this.now) : null
    const words = change === 'update' && content?.trim() ? cut(content, WORDS_MAX) : null
    if (change === 'update' && !rule && !words && name === task.title) throw new PartnerError('invalid-input', '没有写要改什么')
    if (rule || change === 'resume') this.schedules.firstOf(rule ?? task.rule)
    return this.want(state, { change, name, taskId: task.id, words, rule })
  }

  want({ partnerId, sessionId }, content) {
    const done = this.requests.act({ ability: 'schedules', partnerId, sessionId, groupId: null, ...content })
    return done ? { done: true, note: done.text } : { done: false, waiting: true, note: '还没有生效：要用户先点「允许」，请求卡片已经放在这段对话里，时间和内容都在上面。现在只用一句话请 TA 看一下，然后结束这一轮。有了结果你会收到。' }
  }
}

const TELL = '现在用一句话告诉用户，然后结束这一轮。'
const REFUSED = Object.freeze({ done: false, refused: true, note: '用户刚刚没有同意。用户没有再说话之前不要再提。' })

function doneText(change, { title, rule, nextAt }) {
  const what = `定时任务「${quoteReference(title)}」`
  if (nextAt === null) return `${what}${change === 'pause' ? '已经暂停，恢复以前不会执行' : '改好了，它现在是暂停的'}。${TELL}`
  return `${what}${change === 'create' ? '设好了' : change === 'resume' ? '恢复了' : '改好了'}：${ruleText(rule)}，下一次是 ${momentText(nextAt)}。到点你会在这段对话里收到，现在不要去做。${TELL}`
}
