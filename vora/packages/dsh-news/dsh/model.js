import { effectiveSettings } from './config.js'
import { rules } from './editorial/prompts.js'
import { findPackageJSON } from 'node:module'
import { readFileSync } from 'node:fs'
import { join, isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'
import { sha256, stableJson } from './lib/ids.js'
import { guardedFetch } from './lib/http-fetch.js'
import { current } from './runtime.js'

export class ConfigurationError extends Error {
  constructor(message) {
    super(message)
    this.code = 'WAITING_CONFIGURATION'
  }
}
export async function hostModule(name) {
  const candidates = [
    import.meta.url,
    ...(process.env.DSH_RUNTIME_ROOT
      ? [pathToFileURL(join(process.env.DSH_RUNTIME_ROOT, 'package.json'))]
      : []),
    ...(isAbsolute(process.argv[1] ?? '') ? [pathToFileURL(process.argv[1])] : []),
  ]
  for (const from of candidates) {
    try {
      const packageName = name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0]
      const file = findPackageJSON(packageName, from),
        pkg = JSON.parse(readFileSync(file, 'utf8')),
        sub = '.' + name.slice(packageName.length)
      let target = pkg.exports?.[sub]
      if (!target)
        for (const [pattern, entry] of Object.entries(pkg.exports ?? {})) {
          if (pattern.includes('*') && sub.startsWith(pattern.split('*')[0])) {
            target =
              typeof entry === 'string'
                ? entry.replace('*', sub.slice(pattern.indexOf('*')))
                : entry.import?.replace('*', sub.slice(pattern.indexOf('*')))
            break
          }
        }
      const entry =
        typeof target === 'string'
          ? target
          : (target?.import ?? target?.default ?? (sub === '.' ? pkg.main : undefined))
      if (entry) return import(new URL(entry, pathToFileURL(file)).href)
    } catch (error) {
      if (
        !['MODULE_NOT_FOUND', 'ERR_MODULE_NOT_FOUND', 'ERR_PACKAGE_PATH_NOT_EXPORTED', 'ENOENT'].includes(
          error.code,
        )
      )
        throw error
    }
  }
  throw new ConfigurationError(`当前 Host 缺少 ${name}`)
}
export class ModelBridge {
  constructor(ctx, getSettings) {
    this.ctx = ctx
    this.getSettings = getSettings
    this.routes = new Map()
    this.customRoutes = new Map()
    this.registrations = []
  }
  async customRoute(settings) {
    if (!settings.baseUrl || !settings.customModel || !settings.apiKey)
      throw new ConfigurationError('自定义连接需要 Base URL、模型和 API key')
    const endpoint = new URL(settings.baseUrl)
    if (
      !/^https?:$/.test(endpoint.protocol) ||
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash
    )
      throw new ConfigurationError('模型 Base URL 无效')
    const fingerprint = sha256(
      stableJson([settings.baseUrl, settings.customModel, settings.apiKey, settings.customVision]),
    )
    if (this.customRoutes.has(fingerprint)) return this.customRoutes.get(fingerprint)
    const [
      { PiAiAdapter },
      { createProvider, InMemoryCredentialStore },
      { openAICompletionsApi },
      { resolveRetryPolicy },
    ] = await Promise.all([
      hostModule('@deepseek-ai/dsh-llm-pi-ai'),
      hostModule('@earendil-works/pi-ai'),
      hostModule('@earendil-works/pi-ai/api/openai-completions.lazy'),
      hostModule('@deepseek-ai/dsh-llm'),
    ])
    if (this.customRoutes.has(fingerprint)) return this.customRoutes.get(fingerprint)
    const provider = 'dsh-news-custom-' + fingerprint.slice(0, 16),
      model = settings.customModel
    const profile = {
      provider,
      displayName: '资讯热点自定义',
      baseURL: settings.baseUrl,
      api: 'openai-completions',
      streamIdleTimeoutMs: settings.timeoutMs,
      maxRequestImageBytes: 20971520,
      requestImagePixelBudget: 4194304,
      requestImageMaxBytes: 1048576,
      retryPolicy: resolveRetryPolicy({ mode: 'normal', maxRetries: 0 }),
      modelErrors: new Map(),
      configuredMaxTokens: new Map(),
      piProvider: createProvider({
        id: provider,
        name: '资讯热点自定义',
        baseUrl: settings.baseUrl,
        auth: {
          apiKey: {
            name: '资讯热点自定义',
            resolve: async ({ credential }) => ({
              auth: credential?.key ? { apiKey: credential.key } : {},
              source: '资讯热点自定义',
            }),
          },
        },
        models: [
          {
            id: model,
            name: model,
            provider,
            api: 'openai-completions',
            baseUrl: settings.baseUrl,
            reasoning: false,
            contextWindow: 65536,
            maxTokens: 8192,
            input: settings.customVision ? ['text', 'image'] : ['text'],
            cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          },
        ],
        api: openAICompletionsApi(),
      }),
    }
    const key = settings.apiKey
    const profiles = new Map([[provider, profile]])
    const adapter = new PiAiAdapter({
      profiles: () => profiles,
      resolveApiKey: async () => key,
      auth: {
        credentials: new InMemoryCredentialStore(),
        authContext: { env: async () => undefined, fileExists: async () => false },
      },
      resolveAttachments: () => this.ctx.attachments,
    })
    this.registrations.push(this.ctx.llm.registerAdapter([provider], adapter))
    const route = { provider, model, connectionVersion: fingerprint }
    this.customRoutes.set(fingerprint, route)
    return route
  }

  async resolve(stage) {
    const task = current()
    if (this.getSettings) {
      task.settings = effectiveSettings(this.getSettings())
      task.rules = rules(task.settings)
    }
    const { settings, signal } = task
    if (!settings.modelCallsEnabled) throw new ConfigurationError('AI 处理已暂停')
    if (!this.ctx.llm) throw new ConfigurationError('DSH 模型服务未就绪')
    let route = settings.stageModels[stage]
    if (!route) {
      if (settings.modelMode === 'custom') route = await this.customRoute(settings)
      else if (settings.modelMode === 'registered')
        route = { provider: settings.provider, model: settings.model }
      else {
        // Following Vora uses the model she answers with; it neither opens her session nor waits for her.
        if (!this.ctx.assistantMain?.modelRoute) throw new ConfigurationError('Vora 不可用，等待个人助理就绪')
        try {
          route = this.ctx.assistantMain.modelRoute()
        } catch (error) {
          throw new ConfigurationError(error?.message || 'Vora 还没有可用的模型')
        }
      }
    }
    if (!route.provider || !route.model) throw new ConfigurationError('请选择已有 DSH 模型')
    const info = await this.ctx.llm.resolveModelInfo(route.provider, route.model, signal).catch(() => {
      throw new ConfigurationError('模型路由不可用，请检查插件或主会话配置')
    })
    const key = sha256(stableJson(route))
    this.routes.set(key, {
      ...route,
      vision: info.inputModalities?.includes('image') ?? false,
      limits: { defaultMaxTokens: info.defaultMaxTokens, reasoning: info.reasoning },
    })
    return key
  }
  route(key) {
    const route = this.routes.get(key)
    if (!route) throw new ConfigurationError('模型路由已过期')
    return route
  }
  async prepare(key, options, signal) {
    const { vision, connectionVersion, limits, ...route } = this.route(key)
    const effort = route.reasoningEffort ?? limits?.reasoning?.defaultEffort
    const reasoning = effort
      ? !['none', 'off', 'disabled'].includes(effort)
      : Boolean(limits?.reasoning?.efforts?.length)
    // Reasoning shares the output budget; upstream's short-answer caps cannot cover it.
    const maxTokens = reasoning
      ? Math.max(options.maxTokens ?? 1500, limits?.defaultMaxTokens ?? 16384)
      : (options.maxTokens ?? 1500)
    const call = await this.ctx.llm.prepareCall(
      { ...route, temperature: options.temperature ?? 0.2, maxTokens },
      signal,
    )
    return { ...call, connectionVersion }
  }
  async firstImage(article) {
    const key = await this.resolve('understand')
    if (!this.route(key).vision || !this.ctx.attachments) return null
    const url = article.media?.find((m) => (m.kind ?? m.type) === 'image' && m.url)?.url
    if (!url) return null
    try {
      const response = await guardedFetch(url, { maxBytes: 2000000 })
      const mime = response.headers.get('content-type')?.split(';')[0]
      if (response.status !== 200 || !['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return null
      return {
        type: 'image',
        attachment: await this.ctx.attachments.saveImage({
          data: response.body,
          mediaType: mime,
          name: 'news-material',
        }),
      }
    } catch {
      return null
    }
  }
  close() {
    for (const dispose of this.registrations) dispose()
    this.registrations = []
    this.customRoutes.clear()
    this.routes.clear()
  }
}
