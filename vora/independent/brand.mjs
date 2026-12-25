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

/**
 * Channel name of the electron-updater files (nightly(-mac).yml, app-update.yml) that 0.1.8 and earlier read to find
 * a new installer; the independent client reads the JSON manifests (apps/desktop/update-manifest.mjs) instead.
 */
export const PRODUCT_UPDATE_CHANNEL = 'nightly'

/**
 * The update feed: a rolling GitHub release holding the update manifests and the legacy channel files, which
 * point at the versioned release assets. Anonymous downloads require a public repository.
 */
export const PRODUCT_UPDATE_FEED_URL = 'https://github.com/rightkey-studio/vora-agent/releases/download/update-feed/'

/**
 * Ed25519 public key (PEM) the update manifests are signed for. `node vora/scripts/update-signing-key.mjs` creates the
 * pair and keeps the private key in the repository secret VORA_UPDATE_SIGNING_KEY and a local backup. Installed copies
 * trust only the key they were built with, so replacing it cuts them off from automatic updates.
 */
export const PRODUCT_UPDATE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAGsLvSmL1e2KThAGNM1a6V2tvO6Z4Yhw79Y5+Taw+n8I=
-----END PUBLIC KEY-----
`

/** Release pages, one per `v<version>` tag; copies that cannot replace themselves send users here for an installer. */
export const PRODUCT_RELEASES_URL = 'https://github.com/rightkey-studio/vora-agent/releases/tag/'

/** Test-only override of the packaged feed, for exercising updates against a local mirror. */
export const PRODUCT_UPDATE_FEED_OVERRIDE_ENV = 'VORA_AGENT_UPDATE_FEED_URL'

/** Vora Agent runs no mandatory-update policy service. */
export const PRODUCT_MANDATORY_UPDATE_POLICY = false

/** Supported installer targets. */
export const SUPPORTED_INSTALLER_TARGETS = Object.freeze(['mac-arm64', 'mac-x64', 'win-x64'])

/** Preinstalled plugin bundles in Host activation order. */
export const PRODUCT_PREINSTALLED_BUNDLES = Object.freeze([])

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
