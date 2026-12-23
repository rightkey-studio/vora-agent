/** Bundle the mock into one local page: `node docs/canvas-nav-ui/build.mjs`. Sample pictures come from the sibling website checkout. */
import { build } from 'esbuild'
import sharp from 'sharp'
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { workbenchClientPlugin } from '../../apps/client/workbench/build.mjs'
import { taskAnswers } from './tasks.mjs'
import { website } from './website.mjs'

const root = resolve(import.meta.dirname, '../..')
const pictures = resolve(root, '../../vora-frontend/src/assets/login')
const webp = async (file, width) => 'data:image/webp;base64,' + (await sharp(file).resize({ width }).webp({ quality: 74 }).toBuffer()).toString('base64')
const list = await Promise.all(readdirSync(pictures).filter(name => name.startsWith('portrait-')).sort().map(name => webp(join(pictures, name), 420)))
const images = JSON.stringify({ list })
// 任务 is the product's own page read from sample data.
const tasks = JSON.stringify(await taskAnswers())
const result = await build({
  absWorkingDir: root, entryPoints: ['docs/canvas-nav-ui/main.jsx'], outdir: 'output/canvas-nav-ui', bundle: true, write: false,
  format: 'esm', jsx: 'automatic', target: 'chrome140', minify: true, loader: { '.woff2': 'dataurl', '.ttf': 'dataurl' },
  // The website's version of the icon set: this app still has 4.2.2, which draws 资产, 精选 and others differently.
  alias: { '@hugeicons/core-free-icons': resolve(root, '../../vora-frontend/node_modules/@hugeicons/core-free-icons') },
  plugins: [website, workbenchClientPlugin(() => {}), { name: 'images', setup(b) {
    b.onResolve({ filter: /^mock-images$/ }, () => ({ path: 'mock-images', namespace: 'mock' }))
    b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: 'export default ' + images, loader: 'js' }))
    b.onResolve({ filter: /^mock-tasks$/ }, () => ({ path: 'mock-tasks', namespace: 'mock-tasks' }))
    b.onLoad({ filter: /.*/, namespace: 'mock-tasks' }, () => ({ contents: tasks, loader: 'json' }))
  } }],
})
const text = end => result.outputFiles.find(file => file.path.endsWith(end)).text
const out = join(root, 'output/canvas-nav-ui')
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'index.html'), '<!doctype html><html lang="zh-CN" data-theme="dark" data-mac-desktop><meta charset="utf-8"><title>Vora Agent 画布导航设计稿</title><style>'
  + text('.css').replaceAll('</style', '<\\/style') + '</style><body><div id="root"></div><script type="module">' + text('.js').replaceAll('</script', '<\\/script') + '</script></body></html>')
console.log(join(out, 'index.html'))
