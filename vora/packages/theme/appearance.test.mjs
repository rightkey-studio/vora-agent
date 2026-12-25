import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findColor, resolveAppearance, selectWallpaper } from './appearance.js'

test('an untouched opacity follows the kind of wallpaper, a chosen one stays', () => {
  const config = resolveAppearance({}, [])
  const mist = { ...config, ...selectWallpaper(config, 'color:mist') }
  assert.equal(mist.wallpaperVisibility, 70)
  assert.equal({ ...mist, ...selectWallpaper(mist, 'color:clay') }.wallpaperVisibility, 70)
  assert.equal({ ...mist, ...selectWallpaper(mist, 'preset:coffee') }.wallpaperVisibility, 40)
  assert.deepEqual(selectWallpaper({ ...mist, wallpaperVisibility: 55 }, 'preset:coffee'), { wallpaper: 'preset:coffee' })
})

test('a backdrop that no longer exists resolves to no wallpaper', () => {
  assert.equal(resolveAppearance({ wallpaper: 'color:stone' }, []).wallpaper, 'color:stone')
  assert.equal(resolveAppearance({ wallpaper: 'color:gone' }, []).wallpaper, 'none')
})

test('the custom backdrop follows the saved hue and saturation, and values out of range fall back', () => {
  const config = resolveAppearance({ wallpaper: 'color:custom', wallpaperHue: 200, wallpaperSaturation: 0 }, [])
  assert.deepEqual(findColor(config.wallpaper, config), { hue: 200, dark: 0, light: 0 })
  assert.equal(config.wallpaperVisibility, 70)
  assert.equal(resolveAppearance({ wallpaperHue: 361 }, []).wallpaperHue, 340)
})
