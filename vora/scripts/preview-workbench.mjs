import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { createRpcHandler } from '../packages/dsh-workbench/dsh/rpc.js'
import { createWorkbenchFixture } from './workbench-fixture.mjs'

// Isolated browser acceptance: the real Assistant app service, the real
// workbench client and RPC over an in-memory database, never ~/.dsh-plugins.
//   --empty       no spaces or work items
//   --model-down  the motto stays absent and 今日建议 fails retryably
//   ?theme=dark   dark color scheme (default light)
//   POST /fixture/external applies an Vora change without reloading the page.
const fixture = await createWorkbenchFixture({ empty: process.argv.includes('--empty'), modelDown: process.argv.includes('--model-down') })
const handle = createRpcHandler(fixture.rpc)
const assistantClient = await readFile(new URL('../packages/dsh-assistant/dsh/client.js', import.meta.url), 'utf8')
const bootstrap = `import * as React from 'react'; import * as ReactDOM from 'react-dom'; import * as JSX from 'react/jsx-runtime'; import { createRoot } from 'react-dom/client'; import { apply } from './packages/dsh-workbench/dsh/client.source.js';
const root = createRoot(document.getElementById('app'));
let assistantDefinition, apps;
window.__ModuleLoader__ = { load(definition) { assistantDefinition = definition } };
new Function('window', ${JSON.stringify(assistantClient)})(window);
assistantDefinition.factory((name) => { const dependency = { react: React, 'react-dom': ReactDOM, 'react/jsx-runtime': JSX, '@deepseek-ai/dsh-client-ui-primitives': {} }[name]; if (dependency === undefined) throw new Error('Unexpected dependency ' + name); return dependency }).apply({ provide(name, value) { if (name === 'assistantApps') apps = value }, inject() {} });
const rpc = { async call(channel, endpoint, payload, signal) { const response = await fetch('/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel, endpoint, payload }), signal }); return response.json() } };
apply({ inject(_, setup) { setup({ connection: { rpc }, assistantApps: { ...apps, register(app) { root.render(React.createElement('section', { 'data-assistant-app-active': 'true', 'data-dshp-ui-effect': 'glass', style: { position: 'absolute', inset: 0 } }, React.createElement(app.component, { active: true }))); return () => root.unmount() } }, effect(run) { run() } }) } });`

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' })
  res.end(typeof body === 'string' ? body : JSON.stringify(body))
}

async function body(req) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > 100_000) throw new Error('request too large')
  }
  return text === '' ? {} : JSON.parse(text)
}

const server = createServer(async (req, res) => {
  try {
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return send(res, 403, {})
    const url = new URL(req.url, 'http://127.0.0.1')
    if (req.method === 'POST' && url.pathname === '/rpc') {
      const { channel, endpoint, payload } = await body(req)
      if (channel !== '/dsh-organizer') return send(res, 404, {})
      return send(res, 200, await handle(endpoint, payload))
    }
    if (req.method === 'POST' && url.pathname === '/fixture/external') {
      if (fixture.items === null) return send(res, 409, { error: 'the empty fixture has nothing to change' })
      return send(res, 200, fixture.external())
    }
    if (req.method !== 'GET') return send(res, 405, {})
    if (url.pathname === '/') {
      const scheme = url.searchParams.get('theme') === 'dark' ? 'dark' : 'light'
      return send(res, 200, `<!doctype html><html lang="zh-CN" style="color-scheme:${scheme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>工作台预览</title><style>html,body{margin:0;height:100%;background:light-dark(#f5f6f8,#111418)}#app{position:relative;height:100%;overflow:hidden}</style></head><body><div id="app"></div><script type="module" src="/client.js"></script></body></html>`, 'text/html;charset=utf-8')
    }
    if (url.pathname === '/client.js') {
      const result = await build({ stdin: { contents: bootstrap, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', define: { 'process.env.NODE_ENV': '"development"' } })
      return send(res, 200, result.outputFiles[0].text, 'text/javascript')
    }
    return send(res, 404, {})
  } catch (error) {
    send(res, 500, { error: error.message })
  }
})

const port = Number(process.env.WORKBENCH_PREVIEW_PORT || 3092)
server.listen(port, '127.0.0.1', () => console.log(`Isolated workbench preview: http://127.0.0.1:${port}`))
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(async () => {
    await fixture.close()
    process.exit(0)
  }))
}
