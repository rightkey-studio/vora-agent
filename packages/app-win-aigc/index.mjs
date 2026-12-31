import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { CoreProcess } from './core-process.js'
import { createEnvironment } from './environment.js'
import {
  SETTING_DEFAULTS,
  SETTING_KEYS,
  adoptPluginSettings,
  normalizeSettings,
  readStoredSettings,
  resolveDataDir,
  validateSettings,
  writeSettings,
} from './paths.js'
import { createRpcHandler } from './rpc.js'
import { createAssistantTools } from './tools.js'

export { CoreProcess, MEDIA_PATH_RE } from './core-process.js'
export { createRpcHandler } from './rpc.js'
export { createAssistantTools } from './tools.js'
export { WinAigcError } from './errors.js'

const OWNER = '本地 AI 创作'
const CAPABILITY = { id: 'win-aigc', description: '用本机模型生成图片和视频' }

/**
 * Start the built-in 本地生成 App: the Python generation core on Windows (or in mock mode),
 * its page operations, asset media and Agent tools. Contains zero Cordis or DSH dependencies.
 * Data lives in `<dataHome>/win-aigc/` (settings, queue database, runtime, default assets).
 * @param {object} options
 * @param {string} [options.dataHome] The product's data directory; packages/data-home names it when left out.
 * @param {object | null} [options.capabilities] Engine-neutral Vora App capabilities (`provideCapabilities`).
 * @param {NodeJS.ProcessEnv} [options.env] Environment passed to the core (`WIN_AIGC_ENGINE=mock` for development).
 * @param {NodeJS.Platform} [options.platform] Platform override for tests.
 * @param {object} [options.core] Pre-created core for tests.
 * @returns {{ dataDir: string, core: CoreProcess, environment: object, dispatch: Function, openMedia: Function, capabilities: object, close: () => Promise<void> }}
 */
export function createWinAigcApp({ dataHome, capabilities = null, env = process.env, platform = process.platform, core: providedCore } = {}) {
  const { dataHome: root, dataDir } = resolveDataDir(dataHome)
  adoptPluginSettings({ dataHome: root, dataDir })
  const core = providedCore ?? new CoreProcess({ dataDir, env, platform })
  let settingsQueue = Promise.resolve()

  function present(stored) {
    return {
      values: Object.fromEntries(SETTING_KEYS.map((key) => [key, stored[key] || (key === 'comfyuiUrl' ? SETTING_DEFAULTS.comfyuiUrl : '')])),
      supported: core.isSupportedPlatform(),
      defaultAssetsDir: normalizeSettings({}, { dataDir }).effectiveAssetsDir,
    }
  }

  const settings = {
    get: () => present(readStoredSettings(dataDir)),
    update(raw) {
      const run = async () => {
        const patch = validateSettings(raw)
        const previous = readStoredSettings(dataDir)
        const value = { ...previous, ...Object.fromEntries(Object.keys(raw).map(key => [key, patch[key]])) }
        writeSettings(dataDir, value)
        try {
          await core.applySettingsChange({ previous, value }, {
            revertAssetsDir: (assetsDir) => writeSettings(dataDir, { ...value, assetsDir }),
          })
        } catch (error) {
          if (previous.assetsDir === value.assetsDir) writeSettings(dataDir, previous)
          throw error
        }
        return present(readStoredSettings(dataDir))
      }
      const result = settingsQueue.then(run, run)
      settingsQueue = result.catch(() => {})
      return result
    },
  }

  const environment = createEnvironment({ dataDir, core, settings, env, platform })
  const dispatch = createRpcHandler(core, { get: settings.get, update: environment.updateSettings }, environment)
  // Tools are offered only where the core can run; on macOS every call would fail.
  const tools = core.isSupportedPlatform() ? createAssistantTools(core, platform === 'win32' && process.arch === 'x64' ? environment : null) : []
  const withdrawCapabilities = tools.length && typeof capabilities?.provideCapabilities === 'function'
    ? capabilities.provideCapabilities(OWNER, { ...CAPABILITY, tools })
    : null
  // Resume queued jobs at launch only once the core has run here; a first start (uv download and
  // Python environment) waits until the page or an Agent tool asks for it.
  if (existsSync(join(dataDir, 'runtime', 'venv'))) core.startBackground()

  let closed = false
  return {
    dataDir,
    core,
    environment,
    dispatch,
    openMedia: (path, options) => core.openMedia(path, options),
    capabilities: { owner: OWNER, tools },
    async close() {
      if (closed) return
      closed = true
      withdrawCapabilities?.()
      await environment.close()
      await core.dispose()
    },
  }
}
