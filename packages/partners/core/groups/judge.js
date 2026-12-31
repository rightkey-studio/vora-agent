// Who answers a message that names nobody: one request to a quick model judges
// for every member, and a second one lets a partner take back what it was about
// to say when somebody said it first. The words of both are the ones measured
// with real models in docs/group-chat/reply-eval (rule D); change them there first.
import { messageText } from '../engine/quick.js'
import { quoteReference, shortened } from '../engine/suggestion.js'
import { shippedPrompt } from '../prompts/shipped.js'

const ATTEMPTS = 3
const TOKENS_BASE = 120
const TOKENS_PER_MEMBER = 60
const RECHECK_TOKENS = 120
const PERSONA_MAX = 300
const MESSAGE_MAX = 1000
const REASON_MAX = 60
const LEVELS = new Set(['mine', 'could', 'no'])

const oneLine = (text, max) => shortened(text, max).replace(/。+$/, '')
const who = author => (author.kind === 'user' ? '用户' : author.name)
// A line break inside a message is indented, so that no message can pass for somebody else's line.
const line = message => `${who(message.author)}：${quoteReference(shortenedLines(messageText(message.content))).replace(/\r?\n/g, '\n  ')}`
const shortenedLines = text => { const chars = [...text]; return chars.length > MESSAGE_MAX ? `${chars.slice(0, MESSAGE_MAX * 0.4).join('')}…${chars.slice(-MESSAGE_MAX * 0.6).join('')}` : text }
const chat = messages => `<group-chat>\n${messages.map(line).join('\n')}\n</group-chat>`

const judgingRules = shippedPrompt({
  id: 'group-judge', group: 'group', label: { zh: '发言判断', en: 'Who answers' }, description: { zh: '你在群里说话没有 @ 任何人时，先用它判断该谁接话。', en: 'When you name nobody in a group, it judges who is to answer.' },
  slots: { members: { zh: '成员和分工', en: 'the members and their roles' }, answer: { zh: '要它回答的格式', en: 'the form of its answer' } },
  text: `一个群里有用户和这几位伙伴：
{{members}}

用户刚在群里说了一句话，没有 @ 任何人。你替每位伙伴判断 TA 要不要接话，这个判断用户看不到。

先看用户这句话是不是在等人回应：
- 在等：提问、交代事情、指出问题、打招呼、征求意见；回答了某位伙伴的问题、给了 TA 要的东西，也是在等 TA 接着往下做。
- 不在等：应一声、道谢、夸一句、笑一下、说自己要去做什么、让大家不用管、只是告诉大家一件事。

再给每位选一档：
- mine：用户在等回应，而且这件事归 TA：是 TA 的分工，或者是在接 TA 刚才说的话。一句话里有几件事，其中一件归 TA 也算。
- could：用户在等回应，但没有明确归谁，TA 和别人都能答。只能排一位来说，宿主会选。
- no：用户没在等回应；或者这件事明显归另一位伙伴，哪怕 TA 也懂一点。
几位的分工前后相接时，只有现在就轮到的那位是 mine，后面的等交接。

按这个顺序想：
1. 用户在等人回应吗？不在等，全部 no。打招呼、问有没有人在，是在等，全部 could，不能都是 no。
2. 用户说的事里，有没有哪件正好是某位的分工？有，那位就是 mine，不要写成 could；别人是 no。几件事分别归几位，那几位都是 mine。
3. 没有谁的分工对得上（闲聊、查资料、问看法、和分工无关的忙）：能帮上的都是 could，不能因为不是自己的分工就全部 no。

只输出一行 JSON，每位都要有：{{answer}}。reason 用 TA 自己的口吻说一句，不超过 20 个字。`,
})

const recheckRules = shippedPrompt({
  id: 'group-recheck', group: 'group', label: { zh: '发出前再看一眼', en: 'One more look before sending' }, description: { zh: '伙伴想好了话、群里又有新消息时，用它决定还要不要发。', en: 'When something new was said meanwhile, it decides whether a partner still sends what it wrote.' },
  slots: { name: { zh: '伙伴的名字', en: 'the partner’s name' }, soul: { zh: '伙伴的性格', en: 'the partner’s personality' }, members: { zh: '成员和分工', en: 'the members and their roles' } },
  text: `你是「{{name}}」，用户在 Vora 里的一位长期伙伴。
<soul>
{{soul}}
</soul>

你在一个群里，群里有用户和这几位伙伴：
{{members}}

用户在群里说了一句话，你准备接话，话已经想好了。发出去之前，再看一眼群里：别人可能刚刚说过了。
- send：你要说的还有用：别人没说到的事、归你的那部分、和别人说的不一样、要纠正别人。
- drop：别人已经说到了，或者已经有人把这件事接下了，你再说只是重复。
只输出一行 JSON：{"level":"send"或"drop","reason":"一句话理由，不超过 20 个字"}`,
})

/**
 * A member as the judgement reads it.
 * @typedef {{ id: string, name: string, role: string, persona: string }} JudgedMember
 */

/**
 * The request that judges for everybody.
 * @param {{ members: JudgedMember[], messages: import('./store.js').GroupMessage[], judged: string[] }} chat - `judged`: ids of the user's messages it is about.
 * @returns {{ system: string, prompt: string, maxTokens: number }}
 */
export function judgeRequest({ members, messages, judged }) {
  const keys = members.map((_, index) => `p${index + 1}`)
  const about = member => [oneLine(member.role, PERSONA_MAX), oneLine(member.persona, PERSONA_MAX)].filter(Boolean).join('。')
  const system = judgingRules({
    members: members.map(member => `- ${member.name}：${about(member) || '没有写分工'}。`).join('\n'),
    answer: `{${keys.map(key => `"${key}":{"level":"…","reason":"…"}`).join(',')}}
${members.map((member, index) => `${keys[index]} 是${member.name}`).join('，')}`,
  })
  const last = messages.findLast(message => message.author.kind === 'user')
  const rows = messages.filter(message => judged.includes(message.id))
  const which = rows.length === 1 && rows[0].id === last?.id ? '判断最后一句用户的话。'
    : `判断用户的这几句话，合在一起给每位一个结论：\n${rows.map(message => `「${quoteReference(shortened(messageText(message.content), MESSAGE_MAX))}」`).join('\n')}`
  return { system, prompt: `${chat(messages)}\n\n${which}`, maxTokens: TOKENS_BASE + TOKENS_PER_MEMBER * members.length }
}

function parsed(text) {
  try { return JSON.parse(String(text).match(/\{[\s\S]*\}/)?.[0]) } catch { return null /* Not JSON, or cut short: asked again. */ }
}

const verdictOf = (row, levels) => (row && typeof row === 'object' && levels.has(row.level) ? { level: row.level, reason: typeof row.reason === 'string' ? [...row.reason.trim()].slice(0, REASON_MAX).join('') : '' } : null)

/**
 * @param {string} text - what the model answered.
 * @param {{ members: JudgedMember[], readers: string[] }} asked
 * @returns {Map<string, { level: 'mine' | 'could' | 'no', reason: string }> | null} by partner id; null unless every reader has a level.
 */
export function parseLevels(text, { members, readers }) {
  const answer = parsed(text)
  if (!answer || typeof answer !== 'object') return null
  const levels = new Map()
  for (const id of readers) {
    const verdict = verdictOf(answer[`p${members.findIndex(member => member.id === id) + 1}`], LEVELS)
    if (!verdict) return null
    levels.set(id, verdict)
  }
  return levels
}

// Asks until the answer can be read. A request that failed counts as one without an answer; being stopped does not.
async function askUntil(request, read, { complete, signal, attempts = ATTEMPTS, failed = () => {} }) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    signal?.throwIfAborted()
    try {
      const result = read(await complete(request))
      if (result) return result
    } catch (error) {
      signal?.throwIfAborted()
      failed(error)
    }
  }
  return null
}

/**
 * @typedef {object} Asking
 * @property {(request: { system: string, prompt: string, maxTokens: number }) => Promise<string>} complete - one answer of the quick model.
 * @property {AbortSignal} [signal]
 * @property {number} [attempts]
 * @property {(error: Error) => void} [failed] - told of each request that failed.
 */

/**
 * Judges for `readers`, those of the members who are reading now.
 * @param {{ members: JudgedMember[], readers: string[], messages: import('./store.js').GroupMessage[], judged: string[] }} asked
 * @param {Asking} asking
 * @returns {Promise<Map<string, { level: string, reason: string }> | null>} null when no answer could be read: that is no "no".
 */
export function judge(asked, asking) {
  return askUntil(judgeRequest(asked), text => parseLevels(text, asked), asking)
}

/**
 * Who speaks: everybody it belongs to, else one of those who could.
 * @param {Map<string, { level: string }>} levels
 * @param {string[]} order - whose turn comes first (GroupStore.turnOrder).
 * @returns {string[]}
 */
export function speakers(levels, order) {
  const at = level => order.filter(id => levels.get(id)?.level === level)
  const mine = at('mine')
  return mine.length ? mine : at('could').slice(0, 1)
}

const SEND = new Set(['send', 'drop'])
/**
 * One more look before a message goes out.
 * @param {{ member: JudgedMember, members: JudgedMember[], messages: import('./store.js').GroupMessage[], draft: string }} asked - `messages` end with what was said meanwhile.
 * @param {Asking} asking
 * @returns {Promise<{ level: 'send' | 'drop', reason: string } | null>} null when no answer could be read: nothing said then that it is said already.
 */
export function recheck({ member, members, messages, draft }, asking) {
  const system = recheckRules({
    name: member.name, soul: quoteReference(shortened(member.persona, PERSONA_MAX)),
    members: members.map(row => `- ${row.name}${row.id === member.id ? '（你）' : ''}：${oneLine(row.role, PERSONA_MAX) || '没有写分工'}`).join('\n'),
  })
  const prompt = `${chat(messages)}\n\n你准备说的是：「${quoteReference(shortened(draft, MESSAGE_MAX))}」`
  return askUntil({ system, prompt, maxTokens: RECHECK_TOKENS }, text => verdictOf(parsed(text), SEND), asking)
}
