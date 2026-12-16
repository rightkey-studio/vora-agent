/**
 * Vora Agent product identity. VORA-PATCH(brand-module)
 *
 * The single source for every user-visible name, identifier, and feed the Desktop
 * shell and its packaging scripts would otherwise hard-code as DeepSeek Harness.
 * Packaging scripts import this file directly, so it keeps to erasable TypeScript.
 * Internal identifiers (package names, DSH_* variables, the dsh runtime) stay upstream's.
 */

/** Product name shown in the Dock, menus, dialogs, installers, and artifact metadata. */
export const PRODUCT_NAME = 'Vora Agent'

/** Upstream product name replaced in shell copy; also used to credit the upstream project. */
export const UPSTREAM_PRODUCT_NAME = 'DeepSeek Harness'

/** Bundle identifier and Windows AppUserModelID; fixed once released. */
export const PRODUCT_APP_ID = 'studio.rightkey.vora-agent'

/**
 * Name of the packaged application manifest. electron-builder derives the updater download cache
 * (`<name>-updater`) from it, which the official app's `@deepseek-ai/dsh-desktop` would otherwise share.
 */
export const PRODUCT_PACKAGE_NAME = 'vora-agent'

/** File name prefix for installers and update archives. */
export const PRODUCT_ARTIFACT_PREFIX = 'vora-agent'

/** URL scheme the installed application registers, distinct from the official dsh:// handler. */
export const PRODUCT_PROTOCOL_SCHEME = 'vora-agent'

/** Harness home under the user's home directory, kept apart from the official ~/.dsh. */
export const PRODUCT_HOME_DIRECTORY = '.vora-agent'

/**
 * Generic electron-updater feed: a rolling GitHub release whose channel files point at
 * the versioned release assets. Anonymous downloads require a public repository.
 */
export const PRODUCT_UPDATE_FEED_URL = 'https://github.com/rightkey-studio/vora-agent/releases/download/update-feed/'

/** Release pages, one per `v<version>` tag; unsigned macOS builds send users here for a new DMG. */
export const PRODUCT_RELEASES_URL = 'https://github.com/rightkey-studio/vora-agent/releases/tag/'

/** Test-only override of the packaged feed, for exercising updates against a local mirror. */
export const PRODUCT_UPDATE_FEED_OVERRIDE_ENV = 'VORA_AGENT_UPDATE_FEED_URL'

/** Environment variable through which the Host learns the installed shell's product version. */
export const PRODUCT_SHELL_VERSION_ENV = 'VORA_AGENT_SHELL_VERSION'

/** Environment variable through which the Host learns the update feed in effect, where the Hub reads plugins.json. */
export const PRODUCT_FEED_URL_ENV = 'VORA_AGENT_FEED_URL'

/** Environment variable naming where the Hub stages a downloaded plugin update for the next launch to apply. */
export const PRODUCT_PLUGIN_STAGING_ENV = 'VORA_AGENT_PLUGIN_STAGING'

/** Directory under the Harness home where plugin updates are staged; on the profile's volume, so swaps are renames. */
export const PRODUCT_PLUGIN_STAGING_DIRECTORY = 'vora-updates'

/** Vora Agent runs no mandatory-update policy service; upstream's packaging resolves one only when this is true. */
export const PRODUCT_MANDATORY_UPDATE_POLICY: boolean = false

/** Plugin bundles every new Desktop profile enables after the upstream web template. */
export const PRODUCT_PREINSTALLED_BUNDLES = [
  '@dsh-plugins/dsh-hub',
  '@dsh-plugins/dsh-theme',
  '@dsh-plugins/dsh-assistant',
  '@dsh-plugins/dsh-call',
  '@dsh-plugins/dsh-vora',
  '@dsh-plugins/dsh-content',
  '@dsh-plugins/dsh-news',
  '@dsh-plugins/dsh-workbench',
] as const

/**
 * Install-script decisions for the preinstalled plugins' dependencies, appended to the runtime's
 * allowBuilds (pnpm rejects any unlisted script). onnxruntime-node's postinstall only downloads
 * Linux CUDA binaries; its macOS and Windows binaries ship inside the package.
 */
export const PRODUCT_RUNTIME_BUILD_DECISIONS: Readonly<Record<string, boolean>> = {
  'onnxruntime-node': false,
}

/**
 * Replace the upstream product name in every string of a message table.
 * @param messages - One upstream locale dictionary.
 * @returns A copy with the product name substituted, same keys.
 */
export function brandMessages<T extends Readonly<Record<string, string>>>(messages: T): T {
  return Object.fromEntries(Object.entries(messages)
    .map(([key, value]) => [key, value.replaceAll(UPSTREAM_PRODUCT_NAME, PRODUCT_NAME)])) as T
}

/**
 * Credit line shown in the About surfaces.
 * @param localeId - Resolved Desktop locale id.
 * @param dshVersion - Bundled dsh runtime version.
 * @returns Localized attribution naming the upstream projects.
 */
export function productAttribution(localeId: string, dshVersion: string): string {
  return localeId === 'zh-CN'
    ? `基于 ${UPSTREAM_PRODUCT_NAME} ${dshVersion} 构建 · 部分设计参考 Cindy`
    : `Built on ${UPSTREAM_PRODUCT_NAME} ${dshVersion} · Some design references Cindy`
}
