/** Reuse the published Vora library and parser without the plugin shell. */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { adaptTokens } from '../product/build.mjs'

const base = 'packages/app-content/ui/'
const directory = resolve(import.meta.dirname, '../../..', base)

function replace(source, before, after) {
  if (source.split(before).length !== 2) throw Error('Content source changed: ' + before)
  return source.replace(before, after)
}

function styles(checkSource) {
  return ['styles', 'social-styles', 'video-stage', 'parse-styles'].map(name => {
    const file = name + '.js'
    const input = readFileSync(join(directory, file), 'utf8')
    const css = input.match(/export const (?:\w+_)?CSS = `([^`]*)`/u)?.[1]
    if (!css || css.includes('${')) throw Error('Expected static content CSS in ' + file)
    const text = adaptTokens(file, css)
    checkSource(base + file, text)
    return text
  }).join('\n')
}

function adapt(file, text) {
  if (file === 'video-stage.js') return text.split('export const VIDEO_CSS =')[0]
  if (file === 'social-client.js') {
    text = replace(text, "export { SOCIAL_CSS } from './social-styles.js'",
      "import { CaptureAction } from '../../../apps/client/content/CaptureAction.jsx'")
    const feedback = 'h(Feedback, { message: selection.error'
    return replace(text, feedback, 'h(CaptureAction, { key: work.id, platform: source.platform, id: work.id, blocked }),\n          ' + feedback)
  }
  text = replace(text, "h('textarea', { ref: inputRef", "h('textarea', { id: 'parse-input', ref: inputRef")
  text = replace(text, "className: 'org-social-button org-social-primary org-parse-go'", "id: 'parse-submit', className: 'org-social-button org-social-primary org-parse-go'")
  text = replace(text, "className: 'org-parse-field-error'", "id: 'parse-error', className: 'org-parse-field-error'")
  return text.replaceAll("'粘贴分享链接'", "(document.documentElement.lang === 'en' ? 'Paste a share link' : '粘贴分享链接')")
    .replaceAll("'分享链接'", "(document.documentElement.lang === 'en' ? 'Share link' : '分享链接')")
    .replaceAll("'粘贴抖音、小红书、哔哩哔哩或 TikTok 的分享链接'", "(document.documentElement.lang === 'en' ? 'Paste a Douyin, Xiaohongshu, Bilibili or TikTok link' : '粘贴抖音、小红书、哔哩哔哩或 TikTok 的分享链接')")
    .replace("'解析', h('kbd'", "(document.documentElement.lang === 'en' ? 'Parse' : '解析'), h('kbd'")
}

/** @returns {object} Scoped esbuild transforms for the Vora content page. */
export function contentClientPlugin(checkSource) {
  const namespace = 'vora-content'
  return { name: namespace, setup(build) {
    build.onResolve({ filter: /^vora-content:styles$/ }, () => ({ path: 'styles.css', namespace }))
    build.onResolve({ filter: /\/(social-client|parse-client|video-stage)\.js$/ }, args => {
      const file = args.path.split('/').at(-1)
      if (resolve(args.resolveDir, args.path) === join(directory, file)) return { path: file, namespace }
    })
    build.onLoad({ filter: /.*/, namespace }, ({ path }) => {
      if (path === 'styles.css') return { contents: styles(checkSource), loader: 'css', resolveDir: directory }
      const contents = adapt(path, readFileSync(join(directory, path), 'utf8'))
      checkSource(base + path, contents)
      return { contents, loader: 'js', resolveDir: directory }
    })
  } }
}
