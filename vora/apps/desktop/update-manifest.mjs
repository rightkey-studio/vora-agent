/**
 * The update manifest: one JSON document per platform and architecture on the update feed, written by
 * vora/scripts/publish-release.mjs and read by ./updater.mjs
 * (vora/docs/Knowledge/development/independent-client-updates.md「更新清单」).
 *
 * `package` is the file the running copy downloads to replace itself; `installer` is the file a person downloads
 * for a first or manual install. `minimumVersion` is the oldest version that may keep running. `changes` and `media`
 * are what the update card shows of the new version, which the running copy does not have yet.
 *
 * The feed's copy carries an Ed25519 `signature` over the rest of the document: the package it names replaces the
 * app without a platform code signature to check, so the running copy only follows a manifest signed by us.
 * Zero npm dependencies: it runs inside the packaged app.
 */
import { sign, verify } from 'node:crypto'

const VERSION = /^\d+\.\d+\.\d+$/u
const SHA256_HEX = /^[0-9a-f]{64}$/u
const PLATFORMS = new Set(['darwin', 'win32'])
const ARCHES = new Set(['arm64', 'x64'])

/** The newest changelog entries a manifest carries, for people who skipped versions. */
export const MAX_CHANGES = 5
/** The highlight clip is fetched with every update; keep it a short, muted loop. */
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024
/** The highlight clip's formats, by file extension. */
export const MEDIA_TYPES = Object.freeze({ mp4: 'video/mp4', webp: 'image/webp' })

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

const filled = value => typeof value === 'string' && value.trim() !== ''

function changes(value) {
  if (!Array.isArray(value) || value.length > MAX_CHANGES) throw new Error(`update manifest: changes must list at most ${MAX_CHANGES} entries`)
  return value.map(entry => {
    const { version, date, time, summary, sections } = entry ?? {}
    const valid = VERSION.test(version ?? '') && filled(date) && filled(time) && filled(summary) && Array.isArray(sections)
      && sections.every(section => filled(section?.emoji) && filled(section.title) && filled(section.detail)
        && Array.isArray(section.authors) && section.authors.every(filled))
    if (!valid) throw new Error(`update manifest: invalid changes entry ${String(version)}`)
    return { version, date, time, format: 2, summary,
      sections: sections.map(({ emoji, title, authors, detail }) => ({ emoji, title, authors, detail })) }
  })
}

function media(value) {
  const entry = file(value, 'media')
  if (!Object.values(MEDIA_TYPES).includes(value.type)) throw new Error(`update manifest: invalid media.type ${String(value.type)}`)
  if (entry.size > MAX_MEDIA_BYTES) throw new Error(`update manifest: media.size is above ${MAX_MEDIA_BYTES} bytes`)
  return { ...entry, type: value.type }
}

// JSON.parse keeps the key order the signer wrote, so both sides serialize the same bytes.
const signedBytes = ({ signature: _signature, ...rest }) => Buffer.from(JSON.stringify(rest))

/**
 * Sign a manifest for the feed.
 * @param {object} manifest The complete manifest.
 * @param {import('node:crypto').KeyLike} privateKey Ed25519 private key (PEM).
 * @returns {object} The manifest with its `signature`.
 */
export function signUpdateManifest(manifest, privateKey) {
  return { ...manifest, signature: sign(null, signedBytes(manifest), privateKey).toString('base64') }
}

/**
 * Check that a manifest was signed by the holder of our release key; throws when it was not.
 * @param {string} text Raw JSON.
 * @param {import('node:crypto').KeyLike} publicKey Ed25519 public key (PEM).
 */
export function verifyUpdateManifest(text, publicKey) {
  const doc = JSON.parse(text)
  if (typeof doc?.signature !== 'string' || !verify(null, signedBytes(doc), publicKey, Buffer.from(doc.signature, 'base64'))) {
    throw new Error('update manifest: missing or invalid signature')
  }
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
 *   changes: Array<{ version: string, date: string, time: string, format: 2, summary: string, sections: object[] }>,
 *   media: { url: string, sha256: string, size: number, type: string } | null,
 * }} `changes` is empty and `media` null when the manifest has none.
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
  return {
    version, minimumVersion, releasedAt, package: file(doc.package, 'package'), installer: file(doc.installer, 'installer'),
    changes: changes(doc.changes ?? []), media: doc.media === undefined ? null : media(doc.media),
  }
}
