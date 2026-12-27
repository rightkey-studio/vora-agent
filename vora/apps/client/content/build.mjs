/** The content page's own styles as one sheet, read from the modules that keep them. */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { adaptTokens } from '../product/build.mjs'

const base = 'packages/app-content/ui/'
const directory = resolve(import.meta.dirname, '../../..', base)

function styles(checkSource) {
  return ['styles', 'social-styles', 'video-styles', 'download-styles'].map(name => {
    const file = name + '.js'
    const input = readFileSync(join(directory, file), 'utf8')
    const css = input.match(/export const (?:\w+_)?CSS = `([^`]*)`/u)?.[1]
    if (!css || css.includes('${')) throw Error('Expected static content CSS in ' + file)
    const text = adaptTokens(file, css)
    checkSource(base + file, text)
    return text
  }).join('\n')
}

/** @returns {object} The esbuild plugin that serves them to the client. */
export function contentClientPlugin(checkSource) {
  const namespace = 'vora-content'
  return { name: namespace, setup(build) {
    build.onResolve({ filter: /^vora-content:styles$/ }, () => ({ path: 'styles.css', namespace }))
    build.onLoad({ filter: /.*/, namespace }, () => ({ contents: styles(checkSource), loader: 'css', resolveDir: directory }))
  } }
}
