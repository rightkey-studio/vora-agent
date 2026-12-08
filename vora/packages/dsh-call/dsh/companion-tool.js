export function showCompanionTool(companion, resolveMain) {
  return {
    name: 'dsh_call_show_assistant',
    description: '用户要求“显示语音助手”“恢复悬浮助手”时调用，恢复系统级桌面悬浮助手。仅当前主会话可调用。保持语音、麦克风和角色设置不变。若沉浸式全屏仍打开，解除手动隐藏后等待退出沉浸界面再显示。仅支持已启用系统悬浮的桌面环境。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length) throw Error('显示语音助手不接受参数')
      const authorize = async () => {
        exec.signal.throwIfAborted()
        const binding = await resolveMain()
        exec.signal.throwIfAborted()
        if (!binding?.agent || binding.agent !== exec.agent) throw Error('只能在当前主会话显示语音助手')
      }
      await authorize()
      await companion.ensureRunning(exec.signal)
      await authorize()
      if (companion.state().phase !== 'running') throw Error('系统级语音助手尚未就绪，请稍后重试')
      const state = companion.setHidden(false)
      return { status: state.immersive ? 'waiting_for_immersive_exit' : 'visible', visible: state.visible, hidden: state.hidden,
        message: state.immersive ? '已解除手动隐藏，退出沉浸界面后显示语音助手。' : '已显示语音助手。' }
    },
  }
}
