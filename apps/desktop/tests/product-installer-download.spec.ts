// VORA-PATCH(manual-installer): unsigned macOS builds open the release page instead of updating in place.
import { describe, expect, it } from 'vitest'
import { manualInstallerPage } from '../src/product-installer-download.ts'

describe('manualInstallerPage', () => {
  it('sends an unsigned macOS build to the version release page', () => {
    expect(manualInstallerPage({ voraUnsigned: true }, 'darwin', '0.1.8'))
      .toBe('https://github.com/rightkey-studio/vora-agent/releases/tag/v0.1.8')
  })

  it('keeps the in-app update for signed macOS builds and for Windows', () => {
    expect(manualInstallerPage({ voraUnsigned: false }, 'darwin', '0.1.8')).toBeUndefined()
    expect(manualInstallerPage({}, 'darwin', '0.1.8')).toBeUndefined()
    expect(manualInstallerPage({ voraUnsigned: true }, 'win32', '0.1.8')).toBeUndefined()
  })
})
