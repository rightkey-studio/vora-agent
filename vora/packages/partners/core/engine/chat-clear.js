import { PartnerError } from '../partners/errors.js'
import { tool } from './tool.js'

/** The tool's name, by which the timeline knows the user's answer (apps/client/conversation/Decision.jsx). */
export const CLEAR_TOOL = 'chat_clear'

/**
 * How a partner begins its chat with the user anew when asked to. The user confirms it whatever the partner may do
 * without asking, and the turn that asked ends with the chat.
 * @param {import('./conductor.js').PartnerConductor} conductor
 * @param {object} state - the live session of the partner's own chat.
 */
export function clearTool(conductor, state) {
  return tool(CLEAR_TOOL, '清空你和用户的这段聊天，从头开始：聊天记录和你对这段聊天的上下文都会删除，长期记忆、资料和文件保留。用户要求清空聊天记录或重新开始聊时用。用户会先看到确认卡片，所以直接调用，不用自己再问一遍，也不要让用户去找命令；用户只想清屏、不想让你忘掉时不要用，告诉他在输入框里输入 /clear；确认后聊天立刻清空，这一轮随之结束。', {}, [], async (_args, call) => {
    if (state.group) throw new PartnerError('not-now', '现在做的是群里交办的工作，不能清空和用户的聊天')
    conductor.assertClearable(state.chatId)
    const { name } = conductor.registry.get(state.partnerId)
    await conductor.approve(state, { toolName: CLEAR_TOOL, confirm: 'clear', reason: `清空聊天记录？聊天记录和上下文会删除，${name} 记住的事会保留。`, toolUseId: call?.callId }, call?.signal)
    return conductor.clear(state.chatId)
  })
}
