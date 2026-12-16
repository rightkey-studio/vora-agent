/**
 * Where an unsigned macOS build sends the user for a new installer. VORA-PATCH(manual-installer)
 *
 * Squirrel.Mac installs an update only when it satisfies the running app's designated requirement. An ad-hoc
 * signed app's requirement is its own cdhash, which no other build can satisfy, so the download completes and
 * the installation never finishes (KB-278). Such builds open the version's release page instead, where the user
 * downloads the DMG; installing it over the app keeps the profile and data. Signed builds and Windows keep the
 * in-app update.
 */
import { PRODUCT_RELEASES_URL } from './product-brand.ts'

/**
 * @param manifest - The packaged package.json; `voraUnsigned` is written by electron-builder-config.mjs.
 * @param platform - Running platform.
 * @param version - Checked update version (semver, from the coordinator).
 * @returns The release page to open instead of an in-app download, or undefined to update in the app.
 */
export function manualInstallerPage(manifest: unknown, platform: NodeJS.Platform, version: string): string | undefined {
  if (platform !== 'darwin') return undefined
  if (manifest === null || typeof manifest !== 'object' || !('voraUnsigned' in manifest) || manifest.voraUnsigned !== true) return undefined
  return `${PRODUCT_RELEASES_URL}v${encodeURIComponent(version)}`
}
