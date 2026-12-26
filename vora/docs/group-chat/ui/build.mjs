/** Bundle the 群聊 mock into one local page: `node docs/group-chat/ui/build.mjs`. Sample pictures come from the sibling website checkout. */
import { build } from 'esbuild'
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../../..')
const pictures = resolve(root, '../../vora-frontend/src/assets/login')
const list = await Promise.all(['coast', 'street', 'museum'].map(async name => 'data:image/webp;base64,'
  + (await sharp(join(pictures, `portrait-${name}.jpg`)).resize({ width: 640, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer()).toString('base64')))
const result = await build({
  absWorkingDir: root, entryPoints: ['docs/group-chat/ui/main.jsx'], outdir: 'output/group-chat-ui', bundle: true, write: false,
  format: 'esm', jsx: 'automatic', target: 'chrome140', minify: true, loader: { '.woff2': 'dataurl', '.ttf': 'dataurl' },
  plugins: [{ name: 'images', setup(b) {
    b.onResolve({ filter: /^mock-images$/ }, () => ({ path: 'mock-images', namespace: 'mock' }))
    b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: JSON.stringify(list), loader: 'json' }))
  } }],
})
const text = end => result.outputFiles.find(file => file.path.endsWith(end)).text
const out = join(root, 'output/group-chat-ui')
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'index.html'), '<!doctype html><html lang="zh-CN" data-theme="dark" data-mac-desktop><meta charset="utf-8"><title>Vora Agent 群聊设计稿</title><style>'
  + text('.css').replaceAll('</style', '<\\/style') + '</style><body><div id="root"></div><script type="module">' + text('.js').replaceAll('</script', '<\\/script') + '</script></body></html>')
console.log(join(out, 'index.html'))
