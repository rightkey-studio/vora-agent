/**
 * Vora Agent product identity for the independent desktop client and packager.
 *
 * Single source of truth for user-visible names, bundle identifiers, URL schemes,
 * update feeds, and the preinstalled plugin list. Internal DSH engine identifiers
 * stay upstream's.
 */

/** Product name shown in the Dock, menus, dialogs, installers, and artifact metadata. */
export const PRODUCT_NAME = 'Vora Agent'

/** Upstream product name replaced in shell copy and credited in attribution notices. */
export const UPSTREAM_PRODUCT_NAME = 'DeepSeek Harness'

/** Bundle identifier and Windows AppUserModelID; fixed once released. */
export const PRODUCT_APP_ID = 'studio.rightkey.vora-agent'

/**
 * Name of the packaged application manifest. electron-builder derives the updater
 * download cache (`<name>-updater`) from it so it never collides with official DSH.
 */
export const PRODUCT_PACKAGE_NAME = 'vora-agent'

/** File name prefix for installers, update archives, and blockmaps. */
export const PRODUCT_ARTIFACT_PREFIX = 'vora-agent'

/** URL scheme the installed application registers, distinct from the official dsh:// handler. */
export const PRODUCT_PROTOCOL_SCHEME = 'vora-agent'

/** Harness home under the user's home directory, kept apart from the official ~/.dsh. */
export const PRODUCT_HOME_DIRECTORY = '.vora-agent'

/** Managed independent profile directory name under `<home>/profiles/`. */
export const PRODUCT_PROFILE_NAME = 'vora-desktop'

/** Update channel name used in nightly(-mac).yml and app-update.yml. */
export const PRODUCT_UPDATE_CHANNEL = 'nightly'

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

/** Directory under the Harness home where plugin updates are staged; on the profile's volume so swaps are renames. */
export const PRODUCT_PLUGIN_STAGING_DIRECTORY = 'vora-updates'

/** Vora Agent runs no mandatory-update policy service. */
export const PRODUCT_MANDATORY_UPDATE_POLICY = false

/** Supported installer targets. */
export const SUPPORTED_INSTALLER_TARGETS = Object.freeze(['mac-arm64', 'mac-x64', 'win-x64'])

/** Supported packaging CLI targets. */
export const SUPPORTED_PACKAGE_TARGETS = Object.freeze([...SUPPORTED_INSTALLER_TARGETS, 'plugins'])

/** Preinstalled plugin bundles in Host activation order. */
export const PRODUCT_PREINSTALLED_BUNDLES = Object.freeze([
  '@dsh-plugins/dsh-hub',
  '@dsh-plugins/dsh-theme',
  '@dsh-plugins/dsh-assistant',
  '@dsh-plugins/dsh-call',
  '@dsh-plugins/dsh-vora',
  '@dsh-plugins/dsh-content',
  '@dsh-plugins/dsh-news',
  '@dsh-plugins/dsh-workbench',
])

/**
 * Install-script decisions for preinstalled plugin dependencies.
 * onnxruntime-node ships macOS/Windows prebuilds inside the package; its postinstall only downloads Linux CUDA binaries.
 */
export const PRODUCT_RUNTIME_BUILD_DECISIONS = Object.freeze({
  'onnxruntime-node': false,
})

/**
 * Replace the upstream product name in every string of a message table.
 * @param {Record<string, string>} messages One locale dictionary.
 * @returns {Record<string, string>} Copy with the product name substituted.
 */
export function brandMessages(messages) {
  return Object.fromEntries(
    Object.entries(messages).map(([key, value]) => [key, value.replaceAll(UPSTREAM_PRODUCT_NAME, PRODUCT_NAME)]),
  )
}

/**
 * Credit line shown in About surfaces and notices.
 * @param {string} localeId Resolved Desktop locale id.
 * @param {string} dshVersion Bundled dsh runtime version.
 * @returns {string} Localized attribution naming upstream projects.
 */
export function productAttribution(localeId, dshVersion) {
  return localeId === 'zh-CN'
    ? `基于 ${UPSTREAM_PRODUCT_NAME} ${dshVersion} 构建 · 部分设计参考 Cindy`
    : `Built on ${UPSTREAM_PRODUCT_NAME} ${dshVersion} · Some design references Cindy`
}
