/** Bundle the 计划模式 mock into one local page: `node docs/plan-ui/build.mjs`. */
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
// The + menu is the product's own; only the row this proposal adds is written into it.
const swap = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`The product no longer has: ${from}`); return text.replace(from, () => to) }
const planRow = { name: 'plan-row', setup: bundle => bundle.onLoad({ filter: /partners\/ui\/composer-tools\.js$/ }, ({ path }) => {
  let text = readFileSync(path, 'utf8')
  text = swap(text, "const PICK_ASSET = Object.freeze({ key: 'action:asset', kind: 'asset', icon: 'folder', label: '从资产里选…' })",
    "import { PlanIcon } from '../../../docs/plan-ui/icon.js'\nconst PICK_ASSET = { key: 'action:asset', kind: 'asset', icon: 'plan', label: '计划模式', get note() { return window.planNote } }")
  text = swap(text, 'const ROW_ICONS = {', 'const ROW_ICONS = { plan: PlanIcon,')
  text = swap(text, "[MENU_ROW]: '', 'data-kind': item.icon ?? 'text',", "[MENU_ROW]: '', 'data-kind': item.icon ?? 'text', 'aria-disabled': item.icon === 'plan' && item.note ? 'true' : undefined,")
  return { contents: text, loader: 'js' }
}) }
// Markdown in the workspace is a plain text box today; here it is set as the conversation sets it.
const markdownFile = { name: 'markdown-file', setup: bundle => bundle.onLoad({ filter: /workspace\/Files\.jsx$/ }, ({ path }) => {
  let text = readFileSync(path, 'utf8')
  text = swap(text, "import { message } from './labels.mjs'", "import { message } from './labels.mjs'\nimport { MarkdownFile } from '../../../docs/plan-ui/MarkdownFile.jsx'")
  text = swap(text, "doc.kind === 'text' ? <Editor", "doc.kind === 'text' && path.endsWith('.md') ? <MarkdownFile>{text}</MarkdownFile> : doc.kind === 'text' ? <Editor")
  return { contents: text, loader: 'jsx' }
}) }
const result = await build({
  plugins: [planRow, markdownFile],
  absWorkingDir: root, entryPoints: ['docs/plan-ui/main.jsx'], outdir: 'output/plan-ui', bundle: true, write: false,
  format: 'esm', jsx: 'automatic', target: 'chrome140', minify: true, loader: { '.woff2': 'dataurl', '.ttf': 'dataurl', '.webp': 'dataurl', '.png': 'dataurl' },
})
const text = end => result.outputFiles.find(file => file.path.endsWith(end)).text
const out = join(root, 'output/plan-ui')
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'index.html'), '<!doctype html><html lang="zh-CN" data-theme="dark" data-mac-desktop><meta charset="utf-8"><title>Vora Agent 计划模式设计稿</title><style>'
  + text('.css').replaceAll('</style', '<\\/style') + '</style><body><div id="root"></div><script type="module">' + text('.js').replaceAll('</script', '<\\/script') + '</script></body></html>')
console.log(join(out, 'index.html'))
