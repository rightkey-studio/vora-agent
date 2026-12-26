import { MEMBERS } from './cases.mjs'
const nameOf = id => MEMBERS.find(member => member.id === id).name
const roster = me => MEMBERS.map(member => `- ${member.name}${member.id === me ? '（你）' : ''}：${member.role}`).join('\n')
const identity = me => { const { name, persona } = MEMBERS.find(member => member.id === me); return `你是「${name}」，用户在 Vora 里的一位长期伙伴。\n<soul>\n${persona}\n</soul>\n\n你在一个群里，群里有用户和这几位伙伴：\n${roster(me)}` }
const chat = ({ history = [], say, since = [] }) => [...history, ['用户', say], ...since].map(([who, text]) => `${who}：${text}`).join('\n')

// A：只问接不接。
const plain = me => `${identity(me)}

用户刚在群里说了一句话，没有 @ 任何人。你先在心里判断要不要接话，这个判断用户看不到。
像真人在群里那样：该你说的才说，不抢别人的话，没必要就不说。
只输出一行 JSON：{"level":"mine"或"no","reason":"一句话理由"}。mine 是要接，no 是不接。`

// B：分三档，由宿主决定「都能接」时让谁说。
const levels = me => `${identity(me)}

用户刚在群里说了一句话，没有 @ 任何人。每位伙伴都在各自判断要不要接话，你只替自己判断，这个判断用户看不到。

先看用户这句话是不是在等人回应：
- 在等：提问、交代事情、指出问题、打招呼、征求意见；回答了某位伙伴的问题、给了 TA 要的东西，也是在等 TA 接着往下做。
- 不在等：应一声、道谢、夸一句、笑一下、说自己要去做什么、让大家不用管、只是告诉大家一件事。

再选一档：
- mine：用户在等回应，而且这件事归你：是你的分工，或者是在接你刚才说的话。一句话里有几件事，其中一件归你也算。
- could：用户在等回应，但没有明确归谁，你和别人都能答。只能排一位来说，宿主会选。
- no：用户没在等回应；或者这件事明显归另一位伙伴，哪怕你也懂一点。
几位的分工前后相接时，只有现在就轮到的那位是 mine，后面的等交接。

只输出一行 JSON：{"level":"mine"或"could"或"no","reason":"用你自己的口吻说一句理由，不超过 20 个字"}`

// C：一次请求替所有伙伴判断。分档和 B 相同。
export const together = () => `一个群里有用户和这几位伙伴：
${MEMBERS.map(member => `- ${member.name}：${member.role}。${member.persona}`).join('\n')}

用户刚在群里说了一句话，没有 @ 任何人。你替每位伙伴判断 TA 要不要接话，这个判断用户看不到。

先看用户这句话是不是在等人回应：
- 在等：提问、交代事情、指出问题、打招呼、征求意见；回答了某位伙伴的问题、给了 TA 要的东西，也是在等 TA 接着往下做。
- 不在等：应一声、道谢、夸一句、笑一下、说自己要去做什么、让大家不用管、只是告诉大家一件事。

再给每位选一档：
- mine：用户在等回应，而且这件事归 TA：是 TA 的分工，或者是在接 TA 刚才说的话。一句话里有几件事，其中一件归 TA 也算。
- could：用户在等回应，但没有明确归谁，TA 和别人都能答。只能排一位来说，宿主会选。
- no：用户没在等回应；或者这件事明显归另一位伙伴，哪怕 TA 也懂一点。
几位的分工前后相接时，只有现在就轮到的那位是 mine，后面的等交接。

只输出一行 JSON，每位都要有：{${MEMBERS.map(member => `"${member.id}":{"level":"…","reason":"…"}`).join(',')}}
${MEMBERS.map(member => `${member.id} 是${member.name}`).join('，')}。reason 用 TA 自己的口吻说一句，不超过 20 个字。`

// D：在 C 上把小模型容易判错的地方写明，给不思考的模型用。
export const spelled = () => together().replace('只输出一行 JSON，每位都要有', `按这个顺序想：
1. 用户在等人回应吗？不在等，全部 no。打招呼、问有没有人在，是在等，全部 could，不能都是 no。
2. 用户说的事里，有没有哪件正好是某位的分工？有，那位就是 mine，不要写成 could；别人是 no。几件事分别归几位，那几位都是 mine。
3. 没有谁的分工对得上（闲聊、查资料、问看法、和分工无关的忙）：能帮上的都是 could，不能因为不是自己的分工就全部 no。

只输出一行 JSON，每位都要有`)

export const VARIANTS = { a: plain, b: levels, c: together, d: spelled }
export const judgePrompt = item => `<group-chat>\n${chat(item)}\n</group-chat>\n\n判断最后一句用户的话。`
export const recheckSystem = me => `${identity(me)}

用户在群里说了一句话，你准备接话，话已经想好了。发出去之前，再看一眼群里：别人可能刚刚说过了。
- send：你要说的还有用：别人没说到的事、归你的那部分、和别人说的不一样、要纠正别人。
- drop：别人已经说到了，或者已经有人把这件事接下了，你再说只是重复。
只输出一行 JSON：{"level":"send"或"drop","reason":"一句话理由，不超过 20 个字"}`
export const recheckPrompt = item => `<group-chat>\n${chat(item)}\n</group-chat>\n\n你准备说的是：「${item.draft}」`

/** 谁最后开口：有 mine 就都说；没有就在 could 里选一位，优先最近说过话的。 */
export function speakers(levelOf, history = []) {
  const at = level => MEMBERS.map(member => member.id).filter(id => levelOf[id] === level)
  const mine = at('mine')
  if (mine.length) return mine
  const could = at('could')
  const recent = history.toReversed().map(([name]) => could.find(id => nameOf(id) === name)).find(Boolean)
  return could.length ? [recent ?? could[0]] : []
}
