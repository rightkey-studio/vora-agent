// node run.mjs <dev|held|recheck> <a|b|c|d> <次数> <输出文件> [每分钟请求数] [只跑哪几条，逗号分隔]：用真实的快速模型跑接话判断并打分。
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { MODELS, open } from './models.mjs'
import { DEV, HELD, MEMBERS, RECHECK } from './cases.mjs'
import { VARIANTS, judgePrompt, recheckPrompt, recheckSystem, speakers } from './rules.mjs'

const [set, variant, times, output, perMinute = '30', only = ''] = process.argv.slice(2)
const key = process.env.EVAL_MODEL ?? 'terra'
const { model } = MODELS[key]
const complete = await open(key)
const cases = { dev: DEV, held: HELD, recheck: RECHECK }[set].filter(item => !only || only.split(',').includes(String(item.id)))
const wanted = cases.flatMap(item => Array.from({ length: Number(times) }, (_, round) => (set === 'recheck' ? [item.who] : 'cd'.includes(variant) ? ['all'] : MEMBERS.map(member => member.id)).map(me => ({ item, round, me })))).flat()
// 输出文件已经在时接着补：保留拿到答案的，只重跑没拿到的。
const rows = existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')).rows.filter(row => row.level !== 'invalid') : []
const had = new Set(rows.map(row => `${row.id}/${row.round}/${row.me}`))
const jobs = wanted.filter(({ item, round, me }) => !had.has(`${item.id}/${round}/${me === 'all' ? MEMBERS[0].id : me}`))
const started = Date.now()
async function ask({ item, round, me }) {
  const [system, prompt] = set === 'recheck' ? [recheckSystem(me), recheckPrompt(item)] : [VARIANTS[variant](me), judgePrompt(item)]
  const at = Date.now()
  const { text, throttled, failure } = await complete(system, prompt)
  let answer = null
  try { answer = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0]) } catch { /* 不是 JSON，下面记成 invalid。 */ }
  const base = { id: item.id, round, ms: Date.now() - at, throttled }
  const invalid = { level: 'invalid', reason: failure ?? text.slice(0, 80) }
  if (me === 'all') for (const member of MEMBERS) rows.push({ ...base, me: member.id, ...(answer?.[member.id] ?? invalid) })
  else rows.push({ ...base, me, ...(answer ?? invalid) })
}
// 匀速发出，不挤占账号的限额；同一条的几位一起发，和真实的群一样。
const gap = 60_000 / Number(perMinute)
const pending = []
for (const [index, job] of jobs.entries()) {
  const wait = started + Math.floor(index / 5) * 5 * gap - Date.now()
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
  pending.push(ask(job))
}
await Promise.all(pending)

const clean = rows.filter(row => !row.throttled)
const ms = clean.map(row => row.ms).sort((a, b) => a - b)
const report = { set, variant, model, calls: jobs.length, throttled: jobs.length ? rows.filter(row => row.throttled).length : 0, invalid: rows.filter(row => row.level === 'invalid').length, seconds: Math.round((Date.now() - started) / 1000), p50: ms[Math.floor(ms.length / 2)], p90: ms[Math.floor(ms.length * 0.9)], max: ms.at(-1), wrong: [] }
if (set === 'recheck') {
  for (const row of rows) { const { keep } = cases.find(item => item.id === row.id); if ((row.level === 'send') !== keep) report.wrong.push({ id: row.id, want: keep ? 'send' : 'drop', got: row.level, reason: row.reason }) }
} else {
  let [missed, extra, right, spoken, unfinished] = [0, 0, 0, 0, 0]
  for (const item of cases) for (let round = 0; round < Number(times); round++) {
    const mine = rows.filter(row => row.id === item.id && row.round === round)
    // 有人没拿到答案的这句不计分：没拿到不等于判断为不接。
    if (mine.some(row => row.level === 'invalid')) { unfinished++; continue }
    const said = speakers(Object.fromEntries(mine.map(row => [row.me, row.level])), item.history)
    const allowed = new Set([...(item.must ?? []), ...(item.may ?? []), ...(item.any ?? []).flat()])
    const lacking = [...(item.must ?? []).filter(id => !said.includes(id)), ...(item.any ?? []).filter(group => !group.some(id => said.includes(id))).map(group => group.join('|'))]
    const tooMany = said.filter(id => !allowed.has(id))
    spoken += said.length
    if (lacking.length) missed++
    if (tooMany.length) extra++
    if (!lacking.length && !tooMany.length) right++
    else report.wrong.push({ id: item.id, round, say: item.say, said, lacking, tooMany, levels: Object.fromEntries(mine.map(row => [row.me, `${row.level}：${row.reason}`])) })
  }
  Object.assign(report, { total: cases.length * Number(times), unfinished, right, missed, extra, perMessage: +(spoken / (cases.length * Number(times) - unfinished)).toFixed(2) })
}
writeFileSync(output, JSON.stringify({ report, rows }, null, 1))
console.log(JSON.stringify({ ...report, wrong: undefined }))
for (const row of report.wrong) console.log(JSON.stringify(row))
// 引擎的关闭会等很久，结果已经写完，直接退出；app-server 随管道关闭退出。
process.exit(0)
