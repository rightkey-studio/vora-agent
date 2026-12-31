// node load.mjs <crowd|parallel> <输出文件> [并行数] [组间歇几秒]：大群一次判断（crowd），以及不同并行数下答话的快慢与限流（parallel）。
import { writeFileSync } from 'node:fs'
import { TEMPLATES } from '../../../apps/client/partners/templates.mjs'
import { open } from './models.mjs'

const [what, output, caps = '2,3,6,12', rest = '75'] = process.argv.slice(2)
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const complete = await open(process.env.EVAL_MODEL ?? 'terra')

const CROWD = TEMPLATES.slice(0, 20)
const nameOf = id => TEMPLATES.find(one => one.id === id).name
// 每条：你说的话、该接的（之一即可）、不接的句子为空。
const SAID = [
  ['帮我想一条 30 秒短视频的分镜', ['clara']], ['这份外包合同帮我看看有没有坑', ['sera']], ['这段代码一跑就报内存溢出，帮我查查', ['kai', 'earl']],
  ['明天上线，帮我找找还有哪些边界情况没想到', ['vera']], ['这个注册流程太绕了，怎么改顺', ['nora']], ['这篇稿子 AI 味太重了，帮我改改', ['claire']],
  ['给合作方长辈送什么礼物合适', ['pearl']], ['下个月去大理拍照，帮我排条路线', ['theo']], ['把这篇万字报告压成五句话', ['sable']],
  ['下周要给投资人讲 10 分钟，帮我理理怎么讲', ['rhea']], ['好的', []], ['我先去吃饭了', []], ['大家早', CROWD.map(one => one.id)],
]
const crowdRules = brief => `一个群里有用户和这 ${CROWD.length} 位伙伴：
${CROWD.map(one => `- ${one.id}＝${one.name}：${one.role}。擅长${one.strengths.join('、')}`).join('\n')}

用户刚在群里说了一句话，没有 @ 任何人。你替每位伙伴判断 TA 要不要接话，这个判断用户看不到。
先看用户这句话是不是在等人回应：提问、交代事情、指出问题、打招呼、征求意见是在等；应一声、道谢、笑一下、说自己要去做什么、只是告诉大家一件事不是在等。
再给每位选一档：
- mine：用户在等回应，而且这件事归 TA。通常只有一位；一句话里有几件事时才有几位。
- could：用户在等回应，但没有明确归谁，TA 和别人都能答。
- no：用户没在等回应，或者这件事明显归另一位，哪怕 TA 也懂一点。
${brief ? '只输出一行 JSON：{"mine":{"id":"理由"},"could":["id"]}。mine 写上理由，不超过 20 个字；could 最多列 3 位；其余的都是 no，不用列。' : '只输出一行 JSON，20 位都要有：{"id":{"level":"…","reason":"…"},…}，reason 用 TA 自己的口吻，不超过 20 个字。'}`
const result = {}
if (what === 'crowd') {
  for (const brief of [false, true]) {
    const rows = await Promise.all(SAID.map(async ([say, want], index) => {
      await sleep(index * 2_500)
      const answer = await complete(crowdRules(brief), `<group-chat>\n用户：${say}\n</group-chat>\n\n判断最后一句用户的话。`)
      let mine = null; let could = []
      try {
        const json = JSON.parse(answer.text.match(/\{[\s\S]*\}/)[0])
        if (brief) { mine = Object.keys(json.mine ?? {}); could = json.could ?? [] } else { const at = level => Object.keys(json).filter(id => json[id].level === level); mine = at('mine'); could = at('could') }
      } catch { /* 没拿到能读的答案。 */ }
      const said = mine && (mine.length ? mine : could.slice(0, 1))
      const ok = said && (want.length ? said.length > 0 && said.every(id => want.includes(id)) : said.length === 0)
      return { say, ok, said: said?.map(nameOf), could: could.length, ms: answer.ms, throttled: answer.throttled, failure: answer.failure }
    }))
    const ms = rows.filter(row => !row.throttled && !row.failure).map(row => row.ms).sort((a, b) => a - b)
    result[brief ? '只列要接的' : '20 位都列'] = { right: rows.filter(row => row.ok).length, total: rows.length, throttled: rows.filter(row => row.throttled).length, p50: ms[ms.length >> 1], max: ms.at(-1), rows }
    console.log(brief ? '只列要接的' : '20 位都列', JSON.stringify({ ...result[brief ? '只列要接的' : '20 位都列'], rows: undefined }))
    for (const row of rows.filter(row => !row.ok)) console.log('  ', JSON.stringify(row))
    if (!brief) await sleep(15_000)
  }
} else {
  // 12 位要在群里各说一句，同时最多 cap 位。每组前歇一会儿，让上一组的限流过去。
  for (const cap of caps.split(',').map(Number)) {
    await sleep(Number(rest) * 1000)
    const at = Date.now()
    const waiting = CROWD.slice(0, 12)
    const rows = []
    await Promise.all(Array.from({ length: cap }, async () => {
      while (waiting.length) {
        const one = waiting.shift()
        const { text, throttled, failure, ms } = await complete(`你是「${one.name}」。${one.prompt}\n你在群里和用户聊天，像发消息一样说一两句话。`, '用户：这个周末大家打算怎么过？')
        rows.push({ who: one.name, ms, throttled, failure, shown: Date.now() - at, text })
      }
    }))
    const shown = rows.map(row => row.shown).sort((a, b) => a - b)
    result[cap] = { first: shown[0], half: shown[5], last: shown.at(-1), throttled: rows.filter(row => row.throttled).length, failed: rows.filter(row => row.failure).length, rows }
    console.log('并行', cap, JSON.stringify({ ...result[cap], rows: undefined }))
  }
}
writeFileSync(output, JSON.stringify(result, null, 1))
process.exit(0)
