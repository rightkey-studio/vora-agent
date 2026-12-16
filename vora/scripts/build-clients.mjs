import { newsCss } from '../packages/dsh-news/client/build.mjs'
import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { buildCompanionBundles } from '../packages/dsh-call/companion/build.js'
import { buildBrowserBundles } from '../packages/dsh-content/native/build.js'
import { PARSE_TARGETS, buildParseBinaries } from '../packages/dsh-content/native/build-parse.js'
import { buildContextModules } from './build-context-modules.mjs'

const root = resolve(import.meta.dirname, '..')
const clients = [
  { id: '@dsh-plugins/dsh-assistant', source: resolve(root, 'packages/dsh-assistant/dsh/client.source.js'), output: resolve(root, 'packages/dsh-assistant/dsh/client.js') },
  { id: '@dsh-plugins/dsh-agent-desktop', source: resolve(root, 'packages/dsh-agent-desktop/dsh/client.source.js'), output: resolve(root, 'packages/dsh-agent-desktop/dsh/client.js') },
  { id: '@dsh-plugins/dsh-news', source: resolve(root, 'packages/dsh-news/dsh/client.source.js'), output: resolve(root, 'packages/dsh-news/dsh/client.js') },
  {
    id: '@dsh-plugins/dsh-health',
    source: resolve(root, 'packages/dsh-health/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-health/dsh/client.js'),
    dayPickerSelect: resolve(root, 'packages/dsh-health/dsh/day-picker-select.js'),
  },
  {
    id: '@dsh-plugins/dsh-content',
    source: resolve(root, 'packages/dsh-content/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-content/dsh/client.js'),
  },
  {
    id: '@dsh-plugins/dsh-call',
    source: resolve(root, 'packages/dsh-call/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-call/dsh/client.js'),
  },
  {
    id: '@dsh-plugins/dsh-hub',
    source: resolve(root, 'packages/dsh-hub/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-hub/dsh/client.js'),
  },
  {
    id: '@dsh-plugins/dsh-workbench',
    source: resolve(root, 'packages/dsh-workbench/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-workbench/dsh/client.js'),
    dayPickerSelect: resolve(root, 'packages/dsh-workbench/dsh/ui/day-picker-select.js'),
  },
  {
    id: '@dsh-plugins/dsh-skill-map',
    source: resolve(root, 'packages/dsh-skill-map/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-skill-map/dsh/client.js'),
  },
  {
    id: '@dsh-plugins/dsh-theme',
    source: resolve(root, 'packages/dsh-theme/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-theme/dsh/client.js'),
  },
  {
    id: '@dsh-plugins/dsh-vora',
    source: resolve(root, 'packages/dsh-vora/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-vora/dsh/client.js'),
  },
  {
    id: '@dsh-plugins/dsh-remote',
    source: resolve(root, 'packages/dsh-remote/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-remote/dsh/client.js'),
  },
  {
    id: '@dsh-plugins/dsh-win-aigc',
    source: resolve(root, 'packages/dsh-win-aigc/dsh/client.source.js'),
    output: resolve(root, 'packages/dsh-win-aigc/dsh/client.js'),
  },
]

export async function compile(client) {
  const result = await build({
    absWorkingDir: root,
    entryPoints: [client.source],
    bundle: true,
    loader: client.id === '@dsh-plugins/dsh-content' ? { '.png': 'dataurl', '.svg': 'dataurl' } : client.id === '@dsh-plugins/dsh-theme' ? { '.woff2': 'dataurl', '.ttf': 'dataurl', '.webp': 'dataurl', '.svg': 'text' } : {},
    jsx: 'automatic',
    plugins: client.id === '@dsh-plugins/dsh-news' ? [{name:'news-upstream-css',setup(builder){builder.onLoad({filter:/app\.css$/},async()=>({contents:'export default '+JSON.stringify(await newsCss()),loader:'js'}))}}] : client.dayPickerSelect ? [{
      name: 'day-picker-select',
      setup(builder) {
        // DayPicker bundles all default components, including its unused native dropdown.
        // Keep even that default behind the package's own accessible Select contract.
        builder.onResolve({ filter: /^\.\/Select\.js$/ }, args => args.importer.replaceAll('\\', '/').includes('/react-day-picker/dist/esm/components/') ? { path: client.dayPickerSelect } : undefined)
      },
    }] : [],
    external: ['react', 'react/*', 'react-dom', 'react-dom/*', '@deepseek-ai/dsh-client-ui-primitives'],
    format: 'cjs',
    legalComments: 'none',
    minifySyntax: true,
    platform: 'browser',
    supported: { 'template-literal': false },
    target: ['chrome120', 'safari18'],
    treeShaking: true,
    write: false,
  })
  const bundle = result.outputFiles[0].text
  return `// Generated from ${client.source.slice(root.length + 1).replaceAll('\\', '/')} by scripts/build-clients.mjs.\n` +
    `// Edit the source file, then run npm run build:clients.\n` +
    `window.__ModuleLoader__.load({\n` +
    `  id: ${JSON.stringify(client.id)},\n` +
    `  factory: function (require) {\n` +
    `    var module = { exports: {} }\n` +
    `    var exports = module.exports\n` +
    `    ;(function (module, exports, require) {\n` +
    // 模板字符串的换行和空白属于运行时数据，不能逐行缩进或 trim。
    bundle + '\n' +
    `    })(module, exports, require)\n` +
    `    return module.exports\n` +
    `  },\n` +
    `})\n`
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  await buildCompanionBundles({ check: process.argv.includes('--check') })
  await buildBrowserBundles({ check: process.argv.includes('--check') })
  // 内容解析's service is build output, not a committed bundle: the checkout builds its own platform's, packing builds all.
  const parseTarget = process.platform + '-' + process.arch
  if (!process.argv.includes('--check') && PARSE_TARGETS[parseTarget]) await buildParseBinaries({ targets: [parseTarget] })
  await buildContextModules({ check: process.argv.includes('--check') })
  let stale = false
  for (const client of clients) {
    const generated = await compile(client)
    if (process.argv.includes('--check')) {
      const current = await readFile(client.output, 'utf8').catch(() => '')
      if (current !== generated) {
        console.error(client.output + ' is stale; run npm run build:clients')
        stale = true
      }
    } else {
      await writeFile(client.output, generated)
      console.log('built ' + client.output)
    }
  }
  const rendererPath = resolve(root, 'packages/dsh-call/assets/renderer.js')
  const renderer = await build({ entryPoints: [resolve(root, 'packages/dsh-call/visual/renderer.source.js')], bundle: true, format: 'iife', globalName: 'EVAImmersiveRenderer', platform: 'browser', supported: { 'template-literal': false }, target: ['chrome120', 'safari18'], legalComments: 'eof', minify: true, write: false })
  const rendererText = renderer.outputFiles[0].text
  if (process.argv.includes('--check')) {
    if (await readFile(rendererPath, 'utf8').catch(() => '') !== rendererText) { console.error(rendererPath + ' is stale; run npm run build:clients'); stale = true }
  } else { await writeFile(rendererPath, rendererText); console.log('built ' + rendererPath) }
  const mobileRendererPath = resolve(root, 'packages/dsh-call/assets/mobile-renderer.js')
  const mobileRenderer = await build({ entryPoints: [resolve(root, 'packages/dsh-call/visual/renderer.source.js')], bundle: true, format: 'iife', globalName: 'EVAImmersiveRenderer', platform: 'browser', target: 'chrome120', legalComments: 'eof', minify: true, write: false })
  if (process.argv.includes('--check')) {
    if (await readFile(mobileRendererPath, 'utf8').catch(() => '') !== mobileRenderer.outputFiles[0].text) { console.error(mobileRendererPath + ' is stale; run npm run build:clients'); stale = true }
  } else { await writeFile(mobileRendererPath, mobileRenderer.outputFiles[0].text); console.log('built ' + mobileRendererPath) }
  const companionPath = resolve(root, 'packages/dsh-call/assets/companion.js')
  const companion = await build({ entryPoints: [resolve(root, 'packages/dsh-call/companion/client.source.js')], bundle: true, format: 'iife', platform: 'browser', supported: { 'template-literal': false }, target: 'safari18', legalComments: 'eof', minify: true, define: { 'process.env.NODE_ENV': '"production"' }, write: false })
  if (process.argv.includes('--check')) {
    if (await readFile(companionPath, 'utf8').catch(() => '') !== companion.outputFiles[0].text) { console.error(companionPath + ' is stale; run npm run build:clients'); stale = true }
  } else { await writeFile(companionPath, companion.outputFiles[0].text); console.log('built ' + companionPath) }
  if (stale) process.exit(1)
}
