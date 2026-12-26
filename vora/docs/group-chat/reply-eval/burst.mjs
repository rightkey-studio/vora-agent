// EVAL_MODEL=sol node burst.mjs [输出文件]：几句话攒在一起时的接话判断。直接用产品里的提问和取人规则，不另写一份。
import { writeFileSync } from 'node:fs'
import { judge, speakers } from '../../../packages/partners/core/groups/judge.js'
import { MEMBERS } from './cases.mjs'
import { open } from './models.mjs'

const members = MEMBERS.slice(0, 4)
const TESTERS = members.map(({ id }) => id)
const wrote = [['林一', '登录用例写好了，一共 24 条，放在项目的 cases/login.md']]
const ran = [['小满', '登录这批 120 条跑完了，失败 6 条，截图都存了']]
/** 历史、连着说的几句、谁该接（must）、至少一位接（any）、接不接都行（may）。写在运行之前。 */
export const CASES = [
  { say: ['登录页的需求改了一点', '验证码从 5 分钟改成 3 分钟', '用例要跟着调一下'], must: ['lin'] },
  { say: ['谢谢大家', '对了', '有失败的话截图发我'], history: ran, must: ['man'] },
  { say: ['哈哈哈', '我先去吃饭', '回来再说'] },
  { say: ['在吗', '登录这块还差支付失败的场景', '补一下'], history: wrote, must: ['lin'], may: ['zhou'] },
  { say: ['这批用例你们看下', '有没有漏的', '算了不急，明天再说'], history: wrote, may: ['zhou'] },
  { say: ['测试环境好了', '可以跑了'], history: [...wrote, ['周明澈', '审过了，没有大问题，可以执行']], must: ['man'] },
  { say: ['第 17 条失败了', '是环境问题还是真 bug', '另外第 17 条的步骤写得也太简单了，补一下'], history: ran, must: ['fang', 'lin'], may: ['man'] },
  { say: ['大家早', '今天天气不错', '周五团建去哪好'], any: [TESTERS] },
  { say: ['好', '收到', '那就这样'], history: ran },
  { say: ['我看了下结果', '6 个失败', '能不能上线给个结论'], history: ran, must: ['fang'] },
  { say: ['用例写完先别跑', '等我确认', '确认完我说一声'], history: wrote, may: ['lin', 'man'] },
  { say: ['登录和支付都要测', '用例先写登录的', '写完审一遍再跑'], must: ['lin'] },
]

const complete = await open(process.env.EVAL_MODEL ?? 'sol')
const rows = []
async function ask(item, index) {
  const messages = [...(item.history ?? []).map(([name, text]) => ({ author: { kind: 'partner', name }, content: { text } })), ...item.say.map(text => ({ author: { kind: 'user' }, content: { text } }))].map((row, seq) => ({ ...row, id: `m${seq}`, seq }))
  const judged = messages.slice(-item.say.length).map(({ id }) => id)
  const at = Date.now()
  let requests = 0
  const levels = await judge({ members, readers: TESTERS, messages, judged }, { signal: AbortSignal.timeout(120_000), failed: () => {}, complete: async ({ system, prompt }) => { requests += 1; const { text, failure } = await complete(system, prompt); if (failure) throw new Error(failure); return text } }).catch(() => null)
  const said = levels ? speakers(levels, TESTERS) : null
  const [must, any, may] = [item.must ?? [], item.any ?? [], item.may ?? []]
  const right = said && must.every(id => said.includes(id)) && any.every(group => group.some(id => said.includes(id))) && said.every(id => [...must, ...may, ...any.flat()].includes(id))
  rows.push({ id: index + 1, say: item.say, right: said ? Boolean(right) : null, said, requests, ms: Date.now() - at, levels: levels && Object.fromEntries(levels) })
}
// 一次两条，不为了测它把账号压到限流。
const queue = CASES.map((item, index) => () => ask(item, index))
await Promise.all([0, 1].map(async () => { for (let next = queue.shift(); next; next = queue.shift()) await next() }))
rows.sort((a, b) => a.id - b.id)
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(rows, null, 1))
const ms = rows.map(row => row.ms).sort((a, b) => a - b)
console.log(`对 ${rows.filter(row => row.right).length}，错 ${rows.filter(row => row.right === false).length}，没拿到 ${rows.filter(row => row.right === null).length}；中位 ${ms[Math.floor(ms.length / 2)]} 毫秒，重问 ${rows.reduce((sum, row) => sum + row.requests - 1, 0)} 次`)
for (const row of rows.filter(row => !row.right)) console.log(row.id, row.say.join(' / '), '→', row.said, JSON.stringify(row.levels))
process.exit(0)
