import { join } from 'node:path'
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
export { MediaImageCache, createHttpsMediaFetch } from './social-media.mjs'
export { loadSessionState, saveSessionState } from './social-session-state.mjs'
export { detectLinks } from './parse-links.mjs'
export { createContentTools } from './tools.mjs'

const OWNER = '内容运营'
const CAPABILITY = { id: 'content', description: '读取抖音收藏和喜欢，下载分享链接里的作品' }

// 素材 commands go to the library (`social/…`), downloads to the parse service (`parse/…`).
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

/**
 * Instantiate the built-in Vora Content App (no Cordis or DSH service dependencies).
 * @param {{
 *   pluginsRoot?: string,
 *   nativeDir?: string,
 *   desktop?: (operation: string, payload: object) => Promise<unknown>,
 *   downloads?: string,
 *   reveal?: (paths: string[]) => Promise<void>,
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
  desktop,
  downloads,
  reveal,
  library: injectedLibrary,
  parse: injectedParse,
  capabilities = null,
} = {}) {
  const root = injectedLibrary?.root ?? ensureContentRoot(resolvePluginsRoot(pluginsRoot))
  const library = injectedLibrary ?? new SocialLibrary({ root, desktop })
  // The system knows where the user keeps downloads; on Windows that is often another drive.
  if (desktop) downloads ??= async () => join(await desktop('folder/downloads', {}), 'Vora')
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
