// The Agent-plane plugin of the retired Assistant Main's preset (`assistant`),
// the only preset that loads it. The Main's sessions are Vora's from before the
// partner system and she carries on in Vora, so a session of this preset
// never starts a turn: its prompt refuses with the way to Vora, and nothing new
// is written beside her canonical session (partners-plan §3.1). The preset
// stays registered so the old sessions still open for reading.
export const name = 'assistant-agent'
export const inject = ['systemPrompt']

export const RETIRED_MAIN_MESSAGE = '这是伙伴系统之前的主会话，只能查看，不再接收新消息。请在 Vora 里和 Vora 继续对话。'

export function apply(ctx) {
  ctx.effect(
    () => ctx.systemPrompt.section({ name: 'assistant:retired-main', order: 0, text: () => { throw new Error(RETIRED_MAIN_MESSAGE) } }),
    'assistant.retiredMain.section()',
  )
}
