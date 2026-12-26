// EVAL_MODEL=sol node speak.mjs [次数] [输出文件]：伙伴在群里说的话：做完后该不该 @ 下一位，回答问题有多长。
// 直接用产品里的提示词；EVAL_VOICE 可以指到另一份 voice.js，用来对照改前改后。
import { writeFileSync } from 'node:fs'
import { MEMBERS } from './cases.mjs'
import { open } from './models.mjs'

const { groupRules, speakText } = await import(process.env.EVAL_VOICE ?? '../../../packages/partners/core/groups/voice.js')
const { lin, zhou, man, fang } = Object.fromEntries(MEMBERS.map(member => [member.id, member]))
const user = '用户'
const ran = '登录用例跑完：33 项里 26 项通过、7 项失败。失败的是：12 位手机号被接受、验证码过了 5 分钟仍能登录、退出后原凭证仍有效。浏览器交互和真实短信没有验证。'
const wrote = '登录用例写好了，一共 24 条，覆盖手机号格式、验证码有效期、锁定、退出，放在 tests/login.test.js，自己先跑过能执行。'
/** 汇报：谁、群里说过什么、做的事、结果；`next` 是该 @ 谁，null 是谁都不该 @，`may` 是 @ 不 @ 都行。写在运行之前。 */
export const REPORTS = [
  { who: man, chat: [[user, '登录这块今天要测完']], title: '执行登录测试', text: ran, next: fang },
  { who: lin, chat: [[user, '登录用例先写，写完审一遍，再跑一遍，最后给我结论']], title: '编写登录用例', text: wrote, next: zhou },
  { who: zhou, chat: [[user, '登录用例先写，写完审一遍，再跑一遍，最后给我结论'], [lin, `@周明澈 ${wrote}请审一遍。`]], by: lin, title: '审登录用例', text: '审完了，没有漏掉要紧的场景，可以执行。', next: [lin, man] },
  { who: man, chat: [[user, '@小满 现有用例连着跑 10 遍，看有没有时好时坏的']], title: '重复跑登录用例', text: '10 遍结果一样：26 项通过、7 项失败，没有时好时坏的。', next: null },
  { who: fang, chat: [[user, '登录这块今天要测完'], [man, `@方齐 ${ran}`]], title: '复核登录结果', by: man, text: '7 项失败我都复现了，是 3 个真缺陷，不建议上线。', may: man },
  { who: lin, chat: [[user, '@林一 数一下需求文档里一共几条需求']], title: '数需求条数', text: '一共 7 条需求。', next: null },
  { who: lin, chat: [[user, '@林一 补两条退出登录的用例，不用审，也先别跑']], title: '补退出登录用例', text: '补了 2 条退出登录的用例，没有运行。', next: null },
  { who: zhou, chat: [[user, '登录的测试用例写进项目里，写完审一遍'], [lin, `@周明澈 ${wrote}请审一遍。`]], by: lin, title: '审两步的登录用例', text: '审完了，没有漏掉要紧的场景，可以执行。', may: lin },
  { who: lin, chat: [[user, '登录的测试用例写进项目里，写完审一遍'], [zhou, '@林一 审完了，补一条重发后旧码作废，补完就可以交给小满跑了。']], by: zhou, title: '按审查意见补用例', text: '补了「重发后旧码作废」，语法检查通过，没有执行。', may: zhou },
  { who: man, chat: [[user, '这批用例跑一遍，告诉我过没过']], title: '跑一遍用例', text: ran, next: null },
  { who: man, rest: fang, chat: [[user, '登录这块今天要测完']], title: '执行登录测试', text: ran, next: null },
]
const QUESTIONS = [
  { who: lin, say: '登录的用例一般要覆盖哪几类？' }, { who: zhou, say: '验证码那块，审用例的时候最容易漏什么？' }, { who: man, say: '跑完测试以后，结果一般怎么给我看？' },
  { who: fang, say: '结论一般写哪几项？' }, { who: lin, say: '你觉得周五下午上线合适吗？' }, { who: fang, say: 'Node 里怎么把时间拨快来测过期？' },
]

const people = MEMBERS.slice(0, 4)
const group = rest => ({ id: 'g', name: '登录测试', members: people.map(({ id, name, role }) => ({ id, name, role, resting: id === rest?.id })) })
const messages = chat => chat.map(([who, text], seq) => ({ id: `m${seq}`, seq, createdAt: Date.now(), author: who === user ? { kind: 'user' } : { kind: 'partner', id: who.id, name: who.name }, content: { text } }))
const complete = await open(process.env.EVAL_MODEL ?? 'sol')
async function speak(item, request) {
  const room = group(item.rest)
  const system = `你是「${item.who.name}」，用户在 Vora 里的一位长期伙伴。${item.who.persona}\n\n${groupRules({ ...room, partnerId: item.who.id })}`
  const { text, failure } = await complete(system, speakText({ partnerId: item.who.id, group: room, inputs: [], work: null, openWork: [], continued: [], ...request }, request.messages))
  return failure ? null : text.trim()
}
async function report(item) {
  const said = await speak(item, { kind: 'report', messages: messages(item.chat), work: { title: item.title, state: 'done', assignedBy: item.by?.id ?? null, result: { text: item.text } } })
  if (said === null) return { kind: 'report', title: item.title, right: null }
  const named = people.filter(({ name }) => said.includes(`@${name}`)).map(({ name }) => name)
  const wanted = [item.next ?? []].flat().map(({ name }) => name)
  const right = item.may ? named.every(name => name === item.may.name) : wanted.length ? named.length > 0 && named.every(name => wanted.includes(name)) : named.length === 0
  return { kind: 'report', title: item.title, right, named, length: said.length, said }
}
async function answer(item) {
  const chat = messages([[user, item.say]])
  const said = await speak(item, { kind: 'answer', messages: chat, inputs: [{ messageId: chat[0].id }] })
  return { kind: 'answer', title: item.say, right: said === null ? null : true, length: said?.length, bold: said?.includes('**'), said }
}
const rows = []
const queue = Array.from({ length: Number(process.argv[2] ?? 1) }, () => [...REPORTS.map(item => () => report(item)), ...QUESTIONS.map(item => () => answer(item))]).flat()
await Promise.all([0, 1].map(async () => { for (let next = queue.shift(); next; next = queue.shift()) rows.push(await next()) }))
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(rows, null, 1))
const [reports, answers] = ['report', 'answer'].map(kind => rows.filter(row => row.kind === kind && row.right !== null))
const middle = list => list.map(row => row.length).sort((a, b) => a - b)[Math.floor(list.length / 2)]
console.log(`汇报：@ 得对 ${reports.filter(row => row.right).length}/${reports.length}，中位 ${middle(reports)} 字；回答：中位 ${middle(answers)} 字，带加粗 ${answers.filter(row => row.bold).length}/${answers.length}；没拿到 ${rows.filter(row => row.right === null).length}`)
for (const row of reports.filter(row => !row.right)) console.log('  不对：', row.title, '@', row.named.join('、') || '没有人')
process.exit(0)
