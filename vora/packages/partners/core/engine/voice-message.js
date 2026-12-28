import { SPEAKERS, spokenWords } from './spoken.js'
import { PartnerError } from '../partners/errors.js'
import { tool } from './tool.js'

/** The tool's name, by which the timeline names the step (apps/client/conversation/work-text.mjs). */
export const VOICE_TOOL = 'send_voice'

/**
 * How a partner says something aloud in its chat with the user. The message holds the words and who says them; the sound is made from
 * them by whoever shows it (apps/host/voice/messages.mjs).
 * @param {() => string} speaker - who speaks for the partner now.
 * @param {(content: { text: string, spoken: { speaker: string, language: string } }) => void} send - puts the message into the chat.
 */
export function voiceTool(speaker, send) {
  return tool(VOICE_TOOL, '发一条语音消息给用户，用你自己的声音说。只在用户想听你说话时用，比如「发条语音给我」「说给我听」「用日语念一下」；其他时候照常打字，也不用主动提你会发语音。', {
    text: { type: 'string', description: '要说的话，会一字不差地念出来。写成平时说话的样子，一条最长约一分钟。数字、日期、金额写成念法（「二十三」「下午三点半」），不写表情、链接和格式符号。能说中文、英语、日语和韩语，用哪种语言写就用哪种语言说。' },
  }, ['text'], ({ text }) => {
    const chosen = speaker()
    if (!SPEAKERS.includes(chosen)) throw new PartnerError('speaker-gone', '用户给你选的音色已经没有了。用文字回复，并请用户在「伙伴设置 · 音色」里重选一个')
    const { text: words, language } = spokenWords(text)
    send({ text: words, spoken: { speaker: chosen, language } })
    return { sent: true, note: '语音已经发给用户，里面的话用户也能看到文字。不要再用文字重复，也不用说明你发了语音；没有别的要说就到此为止。' }
  })
}
