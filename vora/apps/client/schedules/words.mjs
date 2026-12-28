/** Scheduled tasks in words, and as the list shows them: one kind of row for Vora's own and for those DSH kept before. */
export const copy = {
  zh: {
    name: '定时任务', here: '这段对话', all: '全部', scope: '范围', fresh: '新建', search: '搜索', none: '还没有定时任务', noMatch: '没有符合的定时任务', failed: '定时任务没有读出来，正在重试',
    count: count => count + ' 个定时任务', upcoming: title => '下一个：' + title,
    today: '今天', tomorrow: '明天', yesterday: '昨天', later: '之后', paused: '已暂停', next: when => '下次 ' + when, first: when => '第一次 ' + when, resting: { partner: '伙伴已暂停', conversation: '对话已归档' },
    more: title => '更多：' + title, turnOn: title => '开启：' + title, turnOff: title => '暂停：' + title, latest: '最近几次',
    run: '立即执行', retime: '改时间', reword: '改内容', remove: '删除', save: '保存', repeat: '重复', day: '星期', date: '日期', time: '时间', content: '内容', cancel: '取消',
    removed: title => `已删除「${title}」`, undo: '撤销', confirm: title => `删除「${title}」？`, confirmHint: '这个任务是在 DeepSeek Harness 里设的，删除后不能恢复。', opened: '已经开始，在它自己的对话里做',
    states: { waiting: '排队中', running: '正在做', done: '做完了', failed: '没做成', stopped: '已停下' }, badly: reason => reason ? '没做成：' + reason : '没做成', retry: '重试', late: when => `（补${/^\d/.test(when) ? ' ' : ''}${when}）`,
    begin: '每天早上九点，', rewordWith: title => `把定时任务「${title}」的内容改成：`, noPartner: '先新建一位伙伴',
    repeats: { day: '每天', work: '工作日', week: '每周', once: '仅一次' }, days: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'], weekly: days => '每周' + days.map(day => '一二三四五六日'[day - 1]).join(''),
    monthly: day => `每月 ${day} 号`, every: minutes => minutes % 1440 === 0 ? `每 ${minutes / 1440} 天` : minutes % 60 === 0 ? `每 ${minutes / 60} 小时` : `每 ${minutes} 分钟`, custom: '自定义周期',
  },
  en: {
    name: 'Scheduled tasks', here: 'This chat', all: 'All', scope: 'Scope', fresh: 'New', search: 'Search', none: 'No scheduled tasks yet', noMatch: 'No scheduled tasks found', failed: 'Could not load the scheduled tasks, retrying',
    count: count => count === 1 ? '1 scheduled task' : count + ' scheduled tasks', upcoming: title => 'Next: ' + title,
    today: 'Today', tomorrow: 'Tomorrow', yesterday: 'Yesterday', later: 'Later', paused: 'Paused', next: when => 'Next: ' + when, first: when => 'First: ' + when, resting: { partner: 'The partner is paused', conversation: 'The chat is archived' },
    more: title => 'More: ' + title, turnOn: title => 'Turn on: ' + title, turnOff: title => 'Pause: ' + title, latest: 'Latest runs',
    run: 'Run now', retime: 'Change time', reword: 'Change what to do', remove: 'Delete', save: 'Save', repeat: 'Repeats', day: 'Day', date: 'Date', time: 'Time', content: 'What to do', cancel: 'Cancel',
    removed: title => `Deleted “${title}”`, undo: 'Undo', confirm: title => `Delete “${title}”?`, confirmHint: 'This task was set in DeepSeek Harness and cannot be restored.', opened: 'Started in a chat of its own',
    states: { waiting: 'In line', running: 'In progress', done: 'Done', failed: 'Failed', stopped: 'Stopped' }, badly: reason => reason ? 'Failed: ' + reason : 'Failed', retry: 'Retry', late: when => ` (for ${when})`,
    begin: 'Every day at 9 am, ', rewordWith: title => `Change what the scheduled task “${title}” does to: `, noPartner: 'Create a partner first',
    repeats: { day: 'Every day', work: 'Weekdays', week: 'Every week', once: 'Once' }, days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], weekly: days => 'Every ' + days.map(day => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][day - 1]).join(', '),
    monthly: day => `Monthly, day ${day}`, every: minutes => minutes % 1440 === 0 ? `Every ${minutes / 1440} d` : minutes % 60 === 0 ? `Every ${minutes / 60} h` : `Every ${minutes} min`, custom: 'Custom',
  },
}

const DAY = 86_400_000
const two = value => String(value).padStart(2, '0')
/** @returns {string} `HH:MM` on the clock of the computer. */
export const clockOf = at => { const date = new Date(at); return two(date.getHours()) + ':' + two(date.getMinutes()) }
/** @returns {string} `YYYY-MM-DD`. */
export const dateOf = at => { const date = new Date(at); return [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join('-') }
/** @returns {number} Days from the day of `now` to that of `at`. */
export const daysTo = (at, now) => Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY)

/** @returns {string} The day of `at` as said on the day of `now`: a weekday only within the week around it. */
export function dayText(at, lang, now = Date.now()) {
  const t = copy[lang], days = daysTo(at, now), date = new Date(at)
  if (days === 0) return t.today
  if (days === 1) return t.tomorrow
  if (days === -1) return t.yesterday
  if (Math.abs(days) < 7) return date.toLocaleDateString(lang === 'en' ? 'en' : 'zh-CN', { weekday: 'short' })
  return date.toLocaleDateString(lang === 'en' ? 'en' : 'zh-CN', { month: 'short', day: 'numeric', ...(date.getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }) })
}
export const whenText = (at, lang, now) => dayText(at, lang, now) + ' ' + clockOf(at)
/** @returns {string} The time something was meant for, said beside when it was done: the day only if that was another one. */
export const lateText = (dueAt, doneAt, lang) => copy[lang].late(daysTo(dueAt, doneAt) === 0 ? clockOf(dueAt) : whenText(dueAt, lang, doneAt))

/** @returns {string} How often, without the time of day. */
export function repeatText(rule, lang, now = Date.now()) {
  const t = copy[lang]
  switch (rule?.repeat) {
    case 'once': return dayText(new Date(rule.date + 'T' + rule.time).getTime(), lang, now)
    case 'week': return t.weekly([...rule.days].sort())
    case 'month': return t.monthly(rule.monthDay)
    case 'every': return t.every(rule.minutes)
    case undefined: return t.custom
    default: return t.repeats[rule.repeat]
  }
}
/** @returns {string} A rule in full, for the card that asks. */
export const ruleText = (rule, lang, now) => [repeatText(rule, lang, now), rule.time].filter(Boolean).join(' ')

const CRON = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-7](?:,[0-7])*)$/
function ruleOfCron(expression) {
  const [, minute, hour, days] = CRON.exec(expression ?? '') ?? []
  if (!days) return null
  const time = two(hour) + ':' + two(minute)
  return days === '*' ? { repeat: 'day', time } : days === '1-5' ? { repeat: 'work', time } : { repeat: 'week', time, days: [...new Set(days.split(',').map(day => Number(day) || 7))] }
}
function ruleOfDsh(row) {
  const { kind, time, weekdays, everySeconds, expression, scheduledAt } = row
  if (kind === 'daily') return { repeat: 'day', time }
  if (kind === 'weekly') return [...weekdays].sort().join() === '1,2,3,4,5' ? { repeat: 'work', time } : { repeat: 'week', time, days: weekdays }
  if (kind === 'every') return { repeat: 'every', minutes: Math.round(everySeconds / 60) }
  if (kind === 'at' || kind === 'after') return { repeat: 'once', date: dateOf(scheduledAt), time: clockOf(scheduledAt) }
  return ruleOfCron(expression)
}

/**
 * A task DSH kept from before Vora kept them, as a row of the same list. Those that are over are left out.
 * @param {object} row `automation/list`.
 * @param {(chatId: string) => boolean} isPartner Whether that is a partner's own chat.
 * @param {Map<string, string>} titles Of the conversations, by ID.
 */
export function fromDsh(row, isPartner, titles) {
  if (row.status === 'ended') return null
  const chatId = row.target.kind === 'session' ? row.target.chatId : null, at = Date.parse(row.lastDelivery?.deliveredAt)
  const own = chatId !== null && isPartner(chatId)
  return {
    id: 'dsh:' + row.id, dsh: row, chatId, partnerId: own ? chatId : null, conversation: own ? null : titles.get(chatId) ?? null, title: row.title, words: row.prompt, rule: ruleOfDsh(row),
    nextAt: row.status === 'active' ? Date.parse(row.scheduledAt) : null, resting: null, createdAt: Date.parse(row.createdAt) || 0,
    runs: at ? [{ id: row.lastDelivery.messageId, at, late: false, state: row.executionActive ? 'running' : 'done', messageId: null, result: '' }] : [],
  }
}

/** The rule of the list as DSH takes it. */
export function toDsh(rule, zone = new Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const local = { time: rule.time, time_zone: zone }
  if (rule.repeat === 'once') return { kind: 'at', at: new Date(rule.date + 'T' + rule.time).toISOString() }
  return rule.repeat === 'day' ? { kind: 'daily', daily: local } : { kind: 'weekly', weekly: { ...local, weekdays: rule.repeat === 'work' ? [1, 2, 3, 4, 5] : rule.days } }
}

const isOn = task => task.nextAt !== null && !task.resting
const soonest = (one, other) => one.nextAt - other.nextAt || one.createdAt - other.createdAt
/** @returns {{ name: string, tasks: object[] }[]} The tasks by the day they are due, those that rest last; `flat` keeps them in one. */
export function grouped(tasks, { lang, now = Date.now(), flat = false }) {
  const t = copy[lang], on = tasks.filter(isOn).sort(soonest), off = tasks.filter(task => !isOn(task)).sort((one, other) => one.createdAt - other.createdAt)
  if (flat) return tasks.length ? [{ name: '', tasks: [...on, ...off] }] : []
  const day = test => on.filter(task => test(daysTo(task.nextAt, now)))
  return [[t.today, day(days => days <= 0)], [t.tomorrow, day(days => days === 1)], [t.later, day(days => days > 1)], [t.paused, off]].filter(([, tasks]) => tasks.length).map(([name, tasks]) => ({ name, tasks }))
}
/** @returns {object | null} The one that is due first. */
export const nextOf = tasks => tasks.filter(isOn).sort(soonest)[0] ?? null

const isFired = row => ['schedule-fired', 'schedule-missed'].includes(row?.content.kind)
/**
 * Where a conversation says that a scheduled task did not work: once, for its newest time only, where that ended.
 * @param {object[]} items Timeline items.
 * @param {object[]} tasks Those of the conversation.
 * @param {(item: object) => boolean} opens Whether an item begins a turn.
 * @returns {Map<string, object>} By the key of the last item of that time, the task to do again.
 */
export function failedAt(items, tasks, opens) {
  const found = new Map()
  for (const task of tasks) {
    const run = task.runs[0]
    if (run?.state !== 'failed' || !run.messageId) continue
    const from = items.findIndex(item => item.message?.id === run.messageId)
    if (from < 0) continue
    // Beside a quick model it ended where its own result stands, whatever was said meanwhile.
    const { work } = items[from].message.content
    let at = work ? items.findIndex(item => item.message?.content.task?.id === work) : -1
    if (at < 0) for (at = from; items[at + 1] && !opens(items[at + 1]) && !isFired(items[at + 1].message);) at++
    else if (items[at + 1]?.kind === 'error') at++
    found.set(items[at].key, task)
  }
  return found
}
