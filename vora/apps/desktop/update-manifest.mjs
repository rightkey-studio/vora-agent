/**
 * The update manifest: one JSON document per platform and architecture on the update feed, written by
 * vora/scripts/publish-release.mjs and read by ./updater.mjs
 * (vora/docs/Knowledge/development/independent-client-updates.md「更新清单」).
 *
 * `package` is the file the running copy downloads to replace itself; `installer` is the file a person downloads
 * for a first or manual install. `minimumVersion` is the oldest version that may keep running.
 * Zero npm dependencies: it runs inside the packaged app.
 */

const VERSION = /^\d+\.\d+\.\d+$/u
const SHA256_HEX = /^[0-9a-f]{64}$/u
const PLATFORMS = new Set(['darwin', 'win32'])
const ARCHES = new Set(['arm64', 'x64'])

/**
 * Compare two `x.y.z` version strings.
 * @param {string} left
 * @param {string} right
 * @returns {number} Negative when `left` is older, positive when newer, 0 when equal.
 */
export function compareVersions(left, right) {
  const a = left.split('.').map(Number)
  const b = right.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0)
  }
  return 0
}

/**
 * The manifest's file name on the feed for one platform and architecture.
 * @param {NodeJS.Platform} platform `darwin` or `win32`.
 * @param {string} arch `arm64` or `x64`.
 * @returns {string} For example `manifest-darwin-arm64.json`.
 */
export function updateManifestName(platform, arch) {
  if (!PLATFORMS.has(platform) || !ARCHES.has(arch)) throw new Error(`update manifest: no manifest for ${platform}-${arch}`)
  return `manifest-${platform}-${arch}.json`
}

function file(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`update manifest: ${field} must be an object`)
  const { url, sha256, size } = value
  if (typeof url !== 'string' || !url.trim()) throw new Error(`update manifest: ${field}.url is missing`)
  if (typeof sha256 !== 'string' || !SHA256_HEX.test(sha256)) throw new Error(`update manifest: ${field}.sha256 must be 64 lowercase hex digits`)
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error(`update manifest: ${field}.size must be a positive integer`)
  return { url, sha256, size }
}

/**
 * Parse and validate an update manifest.
 * @param {string} text Raw JSON.
 * @returns {{
 *   version: string,
 *   minimumVersion: string,
 *   releasedAt: string,
 *   package: { url: string, sha256: string, size: number },
 *   installer: { url: string, sha256: string, size: number },
 * }}
 */
export function parseUpdateManifest(text) {
  let doc
  try {
    doc = JSON.parse(text)
  } catch (error) {
    throw new Error(`update manifest: not JSON: ${error.message}`)
  }
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('update manifest: not a JSON object')
  const { version, minimumVersion, releasedAt } = doc
  if (typeof version !== 'string' || !VERSION.test(version)) throw new Error(`update manifest: invalid version ${String(version)}`)
  if (typeof minimumVersion !== 'string' || !VERSION.test(minimumVersion) || compareVersions(minimumVersion, version) > 0) {
    throw new Error(`update manifest: invalid minimumVersion ${String(minimumVersion)}`)
  }
  if (typeof releasedAt !== 'string' || Number.isNaN(Date.parse(releasedAt))) throw new Error(`update manifest: invalid releasedAt ${String(releasedAt)}`)
  return { version, minimumVersion, releasedAt, package: file(doc.package, 'package'), installer: file(doc.installer, 'installer') }
}
