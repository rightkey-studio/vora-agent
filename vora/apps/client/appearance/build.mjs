/** Compile the Vora wallpaper picker and its packaged art without shell styles or transport. */
import { adaptTextSizes } from '../product/build.mjs'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { PRESETS } from '../../../packages/theme/appearance.js'

const directory = resolve(import.meta.dirname, '../../../packages/theme')

/** @returns {object} Gallery source with Vora tokens and local asset imports. */
export function appearanceClientPlugin(checkSource) {
  const namespace = 'vora-appearance'
  return { name: namespace, setup(build) {
    build.onResolve({ filter: /^vora-appearance:gallery$/ }, () => ({ path: 'gallery.js', namespace }))
    build.onLoad({ namespace, filter: /.*/ }, () => {
      const source = readFileSync(join(directory, 'wallpaper.js'), 'utf8')
      const css = source.match(/export const PANEL_CSS = `[^`]+`/u)?.[0]
      const gallery = source.match(/function WallpaperGallery\([\s\S]+?\n\}/u)?.[0]
      if (!css || !gallery) throw Error('Vora wallpaper gallery changed')
      const assets = PRESETS.map(({ id }, i) =>
        `import full${i} from './assets/wallpapers/${id}.webp'
         import thumb${i} from './assets/wallpapers/${id}.thumb.webp'`)
      const contents = [
        "import { createElement as h, useRef } from 'react'",
        ...assets,
        'export const art = {' + PRESETS.map(({ id }, i) => JSON.stringify(id) + ': {full:full' + i + ',thumb:thumb' + i + '}').join(',') + '}',
        adaptTextSizes(css), 'export ' + gallery,
      ].join('\n').replaceAll('dsh-theme-', 'vora-theme-')
        .replace('value, options, onChange', "value, options, onChange, label = '壁纸', none = '无'")
        .replace("'aria-label': '壁纸'", "'aria-label': label").replace("option.fill || option.url ? null : '无'", 'option.fill || option.url ? null : none')
      checkSource('apps/client/appearance/gallery.js', contents)
      return { contents, loader: 'js', resolveDir: directory }
    })
  } }
}
