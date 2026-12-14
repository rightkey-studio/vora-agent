import { ensureContentRoot } from './config.js'
import { SocialLibrary, MEDIA_PATH } from './social-library.js'
import { SocialError } from './social-platforms.js'
import { ParseService, PARSE_MEDIA_PATH } from './parse-service.js'

export const name = 'dsh-content'
export const inject = ['webServer', 'connection']
export const RPC_CHANNEL = '/dsh-content'

// 素材 and 对标 commands go to the library (`social/…`), 内容解析 commands to the parse service (`parse/…`).
export function createContentRpcHandler(library, parse) {
  return async (endpoint, payload, signal) => {
    try {
      signal?.throwIfAborted()
      const value = typeof endpoint === 'string' && endpoint.startsWith('parse/')
        ? await parse.dispatch(endpoint.slice('parse/'.length), payload, signal)
        : await library.dispatch(endpoint, payload, { signal })
      signal?.throwIfAborted()
      return { ok: true, value }
    } catch (error) {
      const code = signal?.aborted ? 'aborted' : error instanceof SocialError ? error.code : 'command-error'
      const message = signal?.aborted ? '内容运营请求已取消' : error instanceof SocialError ? error.message : '内容运营操作失败'
      return { ok: false, error: { code, message, details: { domainCode: code, issues: [], ...(error instanceof SocialError ? error.details : {}) } } }
    }
  }
}

export function bindWorkbench(ctx, library) {
  ctx.inject(['workbenchCapture'], scope => {
    const service = scope.workbenchCapture
    if (service.version !== 2) return
    const submit = payload => service.submit(payload)
    library.submitCapture = submit
    scope.effect(() => () => { if (library.submitCapture === submit) library.submitCapture = null })
  })
}

export function apply(ctx) {
  const root = ensureContentRoot()
  const library = new SocialLibrary({ root })
  const parse = new ParseService({ root })
  bindWorkbench(ctx, library)
  ctx.inject(['webServer', 'connection'], scope => {
    scope.effect(() => scope.webServer.register({ kind: 'prefix', path: MEDIA_PATH, handler: library.mediaHandler(scope.webServer.port) }))
    scope.effect(() => scope.webServer.register({ kind: 'prefix', path: PARSE_MEDIA_PATH, handler: parse.mediaHandler(scope.webServer.port) }))
    scope.connection.register(scope, RPC_CHANNEL, createContentRpcHandler(library, parse))
  })
  ctx.effect(() => () => Promise.all([library.dispose(), parse.dispose()]), 'dsh-content: lifecycle')
}
