// The DSH model stub used by partner previews: one LLM adapter answering the
// `hx-stub` provider, scripted by what the user's last message asks for, so a
// partner turn exercises streaming, thinking, tools, approvals and questions
// without a real model. Every request is recorded with the partner named in
// its system prompt and the model and effort it was routed to.
//
// Tags in the user's last message (DSH adds its own context messages, so
// plain words could match those):
//   #慢   stream the reply slowly (about 30 s), for queueing and stopping
//   #思考 stream reasoning first, call the `hx_lookup` tool, then answer
//   #审批 call `hx_needs_approval` and report the decision
//   #提问 call `ask_user_question` and repeat the answer
//   #工作台 call the workbench tool `organizer_list_definitions` (Vora's main task only)
// A message with images is answered with their count. With PARTNER_STUB_DUMP
// set, the last request is written there: the system prompt whole, other
// messages cut to 300 characters.
export const STUB_PROVIDER = 'hx-stub'
export const STUB_MODEL = 'hx-stub-model'
// A second model, so the settings have a model to switch to; replies name the model that wrote them.
export const STUB_MODELS = Object.freeze([{ id: STUB_MODEL, name: '桩模型' }, { id: 'hx-stub-alt', name: '桩模型（备用）' }])

const pause = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(signal.reason)
  const timer = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason) }, { once: true })
})

const flat = message => (message.content ?? []).map(block => block.text ?? (block.type === 'tool-result' ? flat({ content: block.content }) : '')).join('')

function split(text, pieces) {
  const size = Math.max(1, Math.ceil(text.length / pieces))
  const parts = []
  for (let index = 0; index < text.length; index += size) parts.push(text.slice(index, index + size))
  return parts
}

async function* textBlock(index, text, { pieces = 8, delay = 90, signal }) {
  yield { type: 'block-start', index, blockType: 'text' }
  for (const part of split(text, pieces)) {
    await pause(delay, signal)
    yield { type: 'text-delta', index, text: part }
  }
  yield { type: 'block-end', index, block: { type: 'text', text } }
}

async function* reasoningBlock(index, text, { signal }) {
  yield { type: 'block-start', index, blockType: 'reasoning' }
  for (const part of split(text, 6)) {
    await pause(120, signal)
    yield { type: 'reasoning-delta', index, text: part }
  }
  yield { type: 'block-end', index, block: { type: 'reasoning', text } }
}

function* toolCall(index, id, name, args) {
  const json = JSON.stringify(args)
  yield { type: 'block-start', index, blockType: 'tool-call' }
  yield { type: 'tool-call-delta', index, id, name, argumentsDelta: json }
  yield { type: 'block-end', index, block: { type: 'tool-call', id, name, arguments: json } }
}

const finish = kind => [{ type: 'usage', usage: { inputTokens: 120, outputTokens: 24 } }, { type: 'finish', reason: { kind } }]

export function createPartnerModelStub(LlmAdapter) {
  const requests = []
  class PartnerModelStub extends LlmAdapter {
    listModels(provider) {
      return Promise.resolve(STUB_MODELS.map(model => ({ provider, ...model })))
    }

    resolveModel(provider, model) {
      return Promise.resolve({ provider, id: model, name: '桩模型', context: { contextWindow: 200000 }, inputModalities: ['text', 'image'] })
    }

    async *stream(options) {
      const { messages, signal } = options
      // Hand-built requests carry the system prompt in `system` (KB-236).
      const system = [options.system, ...messages.filter(message => message.role === 'system').map(flat)].filter(Boolean).join('\n')
      const partner = /你的名字是「([^」]+)」/.exec(system)?.[1] ?? null
      requests.push({ partner, model: options.model, reasoningEffort: options.reasoningEffort, system, messages })
      // The thinking suggestion asks for one line the user might send next.
      if (system.includes('predictive text engine')) {
        yield* textBlock(0, '把刚才的结论整理成一条待办，明天上午提醒我', { signal })
        for (const chunk of finish('stop')) yield chunk
        return
      }
      // The user's words since the last reply. DSH and plugins append context
      // snapshots (the clock, runtime context) after them; those are not asked.
      const said = message => message.role === 'user' && message.source?.form !== 'snapshot'
      const lastReply = messages.findLastIndex(message => message.role === 'assistant')
      const fresh = messages.slice(lastReply + 1).filter(said)
      const lastUser = fresh.at(0) ?? messages.findLast(said)
      const asked = fresh.map(flat).join('\n')
      const last = messages.findLast(message => message.source?.form !== 'snapshot')
      if (process.env.PARTNER_STUB_DUMP) (await import('node:fs')).writeFileSync(process.env.PARTNER_STUB_DUMP, JSON.stringify(messages.map(message => ({ role: message.role, text: message.role === 'system' ? flat(message) : flat(message).slice(0, 300), blocks: (message.content ?? []).map(block => block.type) })), null, 2))
      // After a tool result the turn ends with an answer about it.
      if (last?.role === 'tool' || (last?.role === 'user' && last.content?.some(block => block.type === 'tool-result'))) {
        const result = flat(last)
        yield* textBlock(0, `工具已返回：\n\n\`\`\`json\n${result.slice(0, 400)}\n\`\`\`\n\n这一轮到此结束。`, { signal })
        for (const chunk of finish('stop')) yield chunk
        return
      }
      if (asked.includes('#审批')) {
        for (const chunk of toolCall(0, `approval-${requests.length}`, 'hx_needs_approval', { action: '写入一份测试文件' })) yield chunk
        for (const chunk of finish('tool-calls')) yield chunk
        return
      }
      if (asked.includes('#提问')) {
        for (const chunk of toolCall(0, `question-${requests.length}`, 'ask_user_question', { questions: [{ id: 'color', header: '颜色', question: '这次想用哪种主色？', options: [{ label: '蓝色', description: '冷静克制' }, { label: '橙色', description: '温暖醒目' }] }] })) yield chunk
        for (const chunk of finish('tool-calls')) yield chunk
        return
      }
      // A product tool, offered to Vora's main task only (A-110).
      if (asked.includes('#工作台')) {
        for (const chunk of toolCall(0, `workbench-${requests.length}`, 'organizer_list_definitions', {})) yield chunk
        for (const chunk of finish('tool-calls')) yield chunk
        return
      }
      if (asked.includes('#思考')) {
        yield* reasoningBlock(0, '先确认用户要的是哪一份资料，再查一下记录里有没有现成的结论，最后给出简短的回答。', { signal })
        for (const chunk of toolCall(1, `lookup-${requests.length}`, 'hx_lookup', { topic: asked.slice(0, 20) })) yield chunk
        for (const chunk of finish('tool-calls')) yield chunk
        return
      }
      const images = lastUser?.content?.filter(block => block.type === 'image').length ?? 0
      const slow = asked.includes('#慢')
      const reply = images > 0
        ? `看到了 ${images} 张图片。${asked ? `你说的是：「${asked.slice(0, 60)}」` : ''}`
        : slow
          ? `这是一段慢慢写出来的回答，用来观察流式显示、排队和停止。${'每一小段都会在前一段之后出现。'.repeat(6)}`
          : `收到：「${asked.slice(0, 80)}」。\n\n- 第一点：正文支持 **Markdown**。\n- 第二点：列表与 \`代码\` 正常显示。\n\n（由 ${options.model} 回答）`
      yield* textBlock(0, reply, { pieces: slow ? 60 : 8, delay: slow ? 500 : 90, signal })
      for (const chunk of finish('stop')) yield chunk
    }
  }
  return { adapter: new PartnerModelStub(), requests }
}
