import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { NewsStore } from '../packages/dsh-news/dsh/store.js'
import { NewsEngine } from '../packages/dsh-news/dsh/engine.js'
import { NewsDomain } from '../packages/dsh-news/dsh/domain.js'
import { createSettingsStore } from '../packages/dsh-news/dsh/settings-store.js'

// Isolated browser acceptance: the real Assistant app service, the generated news client and the real RPC domain,
// with no worker, collection or model call. Data is a private copy, never ~/.dsh-plugins.
//   --db <file>   copy that SQLite file (read-only backup, safe while the Host writes it); without it, seed sources only
//   --tokens <file>  JSON { light, dark } of --dsw-*/--sdsh-* values read from an official Host with dsh-theme (KB-171);
//                    without it the page shows the plugin's own fallbacks
//   ?theme=dark   dark color scheme (default light)
const option = (name) => { const at = process.argv.indexOf(name); return at === -1 ? null : resolve(process.argv[at + 1]) }
const tokens = option('--tokens') === null ? null : JSON.parse(readFileSync(option('--tokens'), 'utf8'))
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'news-preview-')))
const file = join(dir, 'news.sqlite')
if (option('--db') !== null) execFileSync('sqlite3', ['-readonly', option('--db'), `.backup '${file}'`])
const store = new NewsStore(file)
const settingsStore = createSettingsStore(join(dir, 'config.json'))
const engine = new NewsEngine({}, store, { settings: () => settingsStore.read('dsh-news').value, model: { close() {} } })
engine.tick = () => {}
engine.wake = () => {}
const domain = new NewsDomain(engine, { settingsStore })
// Paid or collecting endpoints never run in a preview; reading, bookmarks and reversible settings do.
const refused = /collect|generate|reprocess|evaluations\/create|sources\/probe|tasks\/retry|receipt\/retry|content\/import/

// Read on every page load so a rebuilt client shows after a reload.
const generated = (name) => JSON.stringify(readFileSync(new URL(`../packages/${name}/dsh/client.js`, import.meta.url), 'utf8'))
const bootstrap = () => `import * as React from 'react'; import * as ReactDOM from 'react-dom'; import * as JSX from 'react/jsx-runtime'; import { createRoot } from 'react-dom/client';
const modules = { react: React, 'react-dom': ReactDOM, 'react/jsx-runtime': JSX };
const require = (name) => { if (name in modules) return modules[name]; throw new Error('Cannot find module ' + name) };
const root = createRoot(document.getElementById('app'));
let definition, apps;
window.__ModuleLoader__ = { load(value) { definition = value } };
new Function('window', ${generated('dsh-assistant')})(window);
definition.factory((name) => { const dependency = { react: React, 'react-dom': ReactDOM, 'react/jsx-runtime': JSX, '@deepseek-ai/dsh-client-ui-primitives': {} }[name]; if (dependency === undefined) throw new Error('Unexpected dependency ' + name); return dependency }).apply({ provide(name, value) { if (name === 'assistantApps') apps = value }, inject() {} });
new Function('window', ${generated('dsh-news')})(window);
const rpc = { async call(channel, endpoint, payload, signal) { const response = await fetch('/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel, endpoint, payload }), signal }); return response.json() } };
definition.factory(require).apply({ inject(_, setup) { setup({ connection: { rpc }, assistantApps: { ...apps, register(app) { root.render(React.createElement('section', { 'data-assistant-app-active': 'true', 'data-dshp-ui-effect': 'glass', style: { position: 'absolute', inset: 0 } }, React.createElement(app.component, { active: true }))); return () => root.unmount() } }, effect(run) { run() } }) } });`

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' })
  res.end(typeof body === 'string' ? body : JSON.stringify(body))
}

async function body(req) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > 1_000_000) throw new Error('request too large')
  }
  return text === '' ? {} : JSON.parse(text)
}

const server = createServer(async (req, res) => {
  try {
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return send(res, 403, {})
    const url = new URL(req.url, 'http://127.0.0.1')
    if (req.method === 'POST' && url.pathname === '/rpc') {
      const { channel, endpoint, payload } = await body(req)
      if (channel !== '/dsh-news') return send(res, 404, {})
      if (refused.test(endpoint)) return send(res, 200, { ok: false, error: { message: '隔离预览不执行采集、生成或模型任务' } })
      try {
        return send(res, 200, { ok: true, value: await domain.dispatch(endpoint, payload) })
      } catch (error) {
        return send(res, 200, { ok: false, error: { message: error.message } })
      }
    }
    if (req.method !== 'GET') return send(res, 405, {})
    if (url.pathname === '/') {
      const scheme = url.searchParams.get('theme') === 'dark' ? 'dark' : 'light'
      // The Assistant app surface paints the page material under the plugin root, as in the Host.
      const theme = tokens === null ? '' : `body{${Object.entries(tokens[scheme]).map(([name, value]) => `${name}:${value}`).join(';')}}#app{background:var(--sdsh-page-surface)}`
      return send(res, 200, `<!doctype html><html lang="zh-CN" style="color-scheme:${scheme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>资讯预览</title><style>html,body{margin:0;height:100%;background:light-dark(#f5f6f8,#111418)}#app{position:relative;height:100%;overflow:hidden}${theme}</style></head><body><div id="app"></div><script type="module" src="/client.js"></script></body></html>`, 'text/html;charset=utf-8')
    }
    if (url.pathname === '/client.js') {
      const result = await build({ stdin: { contents: bootstrap(), resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', define: { 'process.env.NODE_ENV': '"development"' } })
      return send(res, 200, result.outputFiles[0].text, 'text/javascript')
    }
    return send(res, 404, {})
  } catch (error) {
    send(res, 500, { error: error.message })
  }
})

const port = Number(process.env.NEWS_PREVIEW_PORT || 3095)
server.listen(port, '127.0.0.1', () => console.log(`Isolated news preview: http://127.0.0.1:${port}`))
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(async () => {
    await engine.close()
    store.close()
    rmSync(dir, { recursive: true, force: true })
    process.exit(0)
  }))
}
