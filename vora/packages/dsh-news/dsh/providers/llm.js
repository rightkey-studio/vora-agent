import { promptText } from '../editorial/prompts.js'
import { current } from '../runtime.js'
import { hostModule } from '../model.js'
import { paidRequest, rejectReceivedResponse, ProviderRejectedError } from './receipts.js'
export const MODELS = new Proxy({}, { get: (_target, key) => current().model.route(key) })
export class ModelOutputError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ModelOutputError'
  }
}
export function escapeControlCharsInStrings(input) {
  let out = '',
    quoted = false,
    escaped = false
  for (const c of input) {
    if (quoted) {
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === '"') quoted = false
      else if (c < ' ') {
        out += '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')
        continue
      }
    } else if (c === '"') quoted = true
    out += c
  }
  return out
}
function extractJson(text) {
  const start = text.indexOf('{'),
    end = text.lastIndexOf('}')
  if (start < 0 || end < start) throw new ModelOutputError('模型未返回 JSON 对象')
  return JSON.parse(escapeControlCharsInStrings(text.slice(start, end + 1)))
}
export async function chatJson(opts) {
  const { model, signal, settings } = current()
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(Math.min(opts.timeoutMs ?? settings.timeoutMs, settings.timeoutMs)),
  ])
  const call = await model.prepare(opts.model, opts, deadline)
  const system = [opts.system, promptText('external-content')].filter(Boolean).join('\n\n')
  const request = {
    ...call.config,
    system,
    user: opts.user,
    promptVersion: opts.promptVersion,
    slot: 'news.pipeline',
    ...(call.connectionVersion ? { connectionVersion: call.connectionVersion } : {}),
  }
  const result = await paidRequest(
    {
      service: 'llm',
      model: `${call.config.provider}/${call.config.model}`,
      purpose: opts.purpose,
      subject: opts.subject,
      attemptTag: opts.attemptTag,
      identity: request,
      requestSummary: request,
    },
    async () => {
      const { createUserMessage, BlockAssembler } = await hostModule('@deepseek-ai/dsh-llm')
      const parts = typeof opts.user === 'string' ? [{ type: 'text', text: opts.user }] : opts.user
      const assembler = new BlockAssembler()
      let terminal = false,
        total = 0
      for await (const chunk of call.stream({
        ...call.config,
        system,
        messages: [createUserMessage({ content: parts })],
        signal: deadline,
      })) {
        terminal ||= chunk.type === 'finish'
        total += JSON.stringify(chunk).length
        if (total > 4000000) throw Error('模型响应过长')
        assembler.push(chunk)
      }
      if (!terminal) throw Error('模型流未返回终止回执')
      const text = assembler
        .blocks()
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('')
      const finish = assembler.finish
      if (finish.kind === 'error' || finish.kind === 'aborted') {
        const { status, code } = finish.failure ?? {}
        let failure
        if (
          [
            'AUTH',
            'MISSING_CREDENTIAL',
            'INVALID_CREDENTIAL',
            'MODEL_NOT_FOUND',
            'PROVIDER_NOT_FOUND',
            'NO_ADAPTER',
            'UNKNOWN_MODEL',
            'INVALID_CONFIG',
          ].includes(code)
        )
          failure = new ProviderRejectedError('模型连接不可用：' + code, 401, false)
        else if (code === 'QUOTA_EXCEEDED')
          failure = new ProviderRejectedError('模型服务额度不足', 402, false)
        else if (code === 'RATE_LIMIT') failure = new ProviderRejectedError('模型请求频率受限', 429, true)
        else if (
          [
            'INVALID_REQUEST',
            'CONTEXT_WINDOW_EXCEEDED',
            'UNSUPPORTED_CONTENT',
            'UNSUPPORTED_OPTION',
          ].includes(code)
        )
          failure = new ProviderRejectedError('模型拒绝请求：' + code, 400, false)
        else if (code === 'SERVER') failure = new ProviderRejectedError('模型服务暂时不可用', 503, true)
        else if ([400, 401, 402, 403, 404, 429].includes(status))
          failure = new ProviderRejectedError(`模型拒绝请求（${status}）`, status, status === 429)
        else failure = Error('模型调用未完成：' + (code ?? finish.kind))
        failure.receivedResponse = { text, finish, usage: assembler.usage ?? null }
        throw failure
      }
      return { response: { text, finish, usage: assembler.usage ?? null }, usage: assembler.usage ?? null }
    },
  )
  try {
    if (result.response.finish.kind !== 'stop')
      throw new ModelOutputError('模型输出未正常结束：' + result.response.finish.kind)
    const data = opts.schema.parse(
      opts.parse ? opts.parse(result.response.text) : extractJson(result.response.text),
    )
    return {
      ...result,
      data,
      model: `${call.config.provider}/${call.config.model}`,
      usage: result.response.usage,
    }
  } catch (error) {
    rejectReceivedResponse(result.receiptId, error)
    throw new ModelOutputError('模型输出格式无效，已保留响应；需人工重新处理')
  }
}
