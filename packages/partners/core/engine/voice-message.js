import { SPEAKERS, spokenWords } from './spoken.js'
import { PartnerError } from '../partners/errors.js'
import { tool } from './tool.js'

/** The tool's name, by which the timeline names the step (apps/client/conversation/work-text.mjs). */
export const VOICE_TOOL = 'send_voice'

const BARE = /^(?:好|好的|好了|好啦|嗯|嗯嗯|收到|明白|知道了|完成|已完成|发了|发好了|已发送|ok|okay|done|sent)[\s。.!！~～]*$/iu
/**
 * Whether a reply says nothing but that it is done. Some engines have to end every turn with words; after a voice message the partner is
 * told to write such a word then (SENT_NOTE), which the user does not see.
 * @param {{ text?: string, images?: unknown[] }} content
 */
export const isBareReply = ({ text = '', images }) => !images?.length && BARE.test(text.trim())

const SENT_NOTE = [
  '语音已经发给用户，里面的话用户也能看到文字。通常到这里就结束，一条语音就是完整的回复，像平时发语音那样。',
  '只有语音带不了、用户又用得上的东西才再发一条文字：链接、代码、要复制的内容、一眼看才清楚的清单或数字。',
  '不要为了有始有终补一句：不重复语音里的话，不说明你发了语音，不问「怎么样」「还行吗」，也不招呼用户去听。想问的话下次直接说在语音里。',
  '如果必须写点什么才能结束这一轮，就只写一个「好」，用户看不到它。',
].join('\n')

const megabytes = bytes => `${Math.round(bytes / 1_000_000)} MB`

// Why the user cannot hear the message yet, and what brings it: the card in its place goes by the same state (apps/client/talk/Voice.jsx).
function lacking({ phase, loaded, total }) {
  switch (phase) {
    case 'missing': return loaded
      ? '语音模型上次没有下载完。这条语音的位置有一张下载卡片，写着原因，点上面的按钮就能接着下'
      : `这台电脑还没有语音模型，要先下载一次，约 ${megabytes(total)}，免费，以后不用再下。这条语音的位置有一张下载卡片，点「下载」就开始`
    case 'waiting': return '语音模型正在下载，但网络断了，连上后会自动接着下'
    default: return `语音模型正在下载，已经下了 ${Math.floor(100 * loaded / total)}%`
  }
}
const absentNote = model => `用户现在还听不到这条语音：${lacking(model)}。模型下好后，这条语音会自动出现在原处，不用重发。现在用你平时说话的口气跟用户说一两句，讲清为什么还听不到、要做什么，让 TA 放心；不要只回一个「好」，也不要说语音已经发过去了。用户不想下载，就改用文字聊。以后用户再要语音，照常用这个工具，它会告诉你那时能不能听到。`

/**
 * How a partner says something aloud in its chat with the user. The message holds the words and who says them; the sound is made from
 * them by whoever shows it (apps/host/voice/messages.mjs).
 * @param {() => string} speaker - who speaks for the partner now.
 * @param {() => { phase: string, loaded: number, total: number }} model - how the model that makes the sound stands (apps/host/voice/model.mjs).
 * @param {(content: { text: string, spoken: { speaker: string, language: string } }) => void} send - puts the message into the chat.
 */
export function voiceTool(speaker, model, send) {
  return tool(VOICE_TOOL, '发一条语音消息给用户，用你自己的声音说。只在用户想听你说话时用，比如「发条语音给我」「说给我听」「用日语念一下」；其他时候照常打字，也不用主动提你会发语音。要说的都放进语音里，前后一般不用再配文字。', {
    text: { type: 'string', description: '要说的话，会一字不差地念出来。写成平时说话的样子，一条最长约一分钟。数字、日期、金额写成念法（「二十三」「下午三点半」），不写表情、链接和格式符号。能说中文、英语、日语和韩语，用哪种语言写就用哪种语言说。' },
  }, ['text'], ({ text }) => {
    const chosen = speaker()
    if (!SPEAKERS.includes(chosen)) throw new PartnerError('speaker-gone', '用户给你选的音色已经没有了。用文字回复，并请用户在「伙伴设置 · 音色」里重选一个')
    const { text: words, language } = spokenWords(text)
    send({ text: words, spoken: { speaker: chosen, language } })
    const state = model()
    if (state.phase !== 'ready') return { sent: true, audible: false, note: absentNote(state) }
    return { sent: true, note: SENT_NOTE }
  })
}
