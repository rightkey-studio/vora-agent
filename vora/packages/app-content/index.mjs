import { ensureContentRoot } from './config.mjs'
import { resolvePluginsRoot } from './paths.mjs'
import { SocialLibrary, MEDIA_PATH } from './social-library.mjs'
import { SocialError } from './social-platforms.mjs'
import { ParseService, PARSE_MEDIA_PATH } from './parse-service.mjs'
import { createContentTools } from './tools.mjs'

export { ensureContentRoot, ensureOwnedDirectory, CONTENT_ROOT } from './config.mjs'
export { resolvePluginsRoot, resolveNativeRoot, PLUGINS_ROOT } from './paths.mjs'
export { SocialLibrary, MEDIA_PATH, safeMediaUrl } from './social-library.mjs'
export { ParseService, PARSE_MEDIA_PATH, PARSE_BINARY, PARSE_TARGET, PARSE_BUNDLES, verifyParseBundle } from './parse-service.mjs'
export { SocialError, PLATFORMS } from './social-platforms.mjs'
export { PLATFORM_CATALOG, isPlatformOpen, closedMessage } from './social-catalog.mjs'
export { verifyBrowserBundle, verifyWindowsBrowser, storeIdentifier, storeDirectory, adoptPreviousStores, BINARY, WIRE_PROTOCOL } from './social-browser.mjs'
export { MediaImageCache, createHttpsMediaFetch } from './social-media.mjs'
export { loadSessionState, saveSessionState } from './social-session-state.mjs'
export { detectLinks } from './parse-links.mjs'
export { createContentTools } from './tools.mjs'

const OWNER = '内容运营'
const CAPABILITY = { id: 'content', description: '读抖音收藏和喜欢，解析链接并下载' }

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

// Where a delivered work goes: the old workbench takes the library's payload as it is (v2); the task board
// (v3, packages/partners/core/board/capture.js) takes a title, text and links, and knows no spaces.
function captureWith(capture) {
  if (capture?.version === 2) return payload => capture.submit(payload)
  if (capture?.version !== 3) return null
  return ({ contentBlocks, contextText = '', idempotencyKey }) => {
    const texts = contentBlocks.filter(block => block.type === 'text').map(block => block.text)
    const title = texts.join('\n').split('\n').find(line => line.trim()) ?? ''
    return capture.submit({ title, text: [...texts, contextText].filter(Boolean).join('\n\n'), links: contentBlocks.filter(block => block.type === 'url').map(block => block.url), ...(idempotencyKey ? { key: idempotencyKey } : {}) })
  }
}

/**
 * Instantiate the built-in Vora Content App (no Cordis or DSH service dependencies).
 * @param {{
 *   pluginsRoot?: string,
 *   nativeDir?: string,
 *   workbenchCapture?: { version: number, submit: (payload: object) => unknown } | null,
 *   downloads?: string,
 *   reveal?: (path: string) => Promise<void>,
 *   library?: SocialLibrary,
 *   parse?: ParseService,
 *   capabilities?: { provideCapabilities?: Function } | null,
 * }} [options]
 * @returns {{
 *   root: string,
 *   library: SocialLibrary,
 *   parse: ParseService,
 *   dispatch: (endpoint: string, payload: unknown, signal?: AbortSignal) => Promise<object>,
 *   openMedia: (path: string, options?: { range?: string, signal?: AbortSignal }) => Promise<object>,
 *   close: () => Promise<void>,
 * }}
 */
export function createContentApp({
  pluginsRoot,
  nativeDir,
  workbenchCapture = null,
  downloads,
  reveal,
  library: injectedLibrary,
  parse: injectedParse,
  capabilities = null,
} = {}) {
  const root = injectedLibrary?.root ?? ensureContentRoot(resolvePluginsRoot(pluginsRoot))
  const submitCapture = captureWith(workbenchCapture)
  const library = injectedLibrary ?? new SocialLibrary({ root, nativeDir, submitCapture })
  if (injectedLibrary && submitCapture) library.submitCapture = submitCapture
  const parse = injectedParse ?? new ParseService({ root, nativeDir, ...(downloads ? { downloads } : {}), ...(reveal ? { reveal } : {}) })
  const dispatch = createContentRpcHandler(library, parse)
  const withdrawCapabilities = capabilities?.provideCapabilities?.(OWNER, { ...CAPABILITY, tools: createContentTools({ library, parse }) })

  function openMedia(path, options) {
    if (typeof path !== 'string') return Promise.resolve({ status: 404 })
    if (path.startsWith(PARSE_MEDIA_PATH + '/')) return parse.openMedia(path, options)
    if (path.startsWith(MEDIA_PATH + '/')) return library.openMedia(path, options)
    return Promise.resolve({ status: 404 })
  }

  async function close() {
    withdrawCapabilities?.()
    await Promise.all([library.dispose(), parse.dispose()])
  }

  return { root, library, parse, dispatch, openMedia, close }
}
