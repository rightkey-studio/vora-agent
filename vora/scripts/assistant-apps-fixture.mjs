import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

// Exercise the production assistantApps service without mounting the full DSH shell. The bundle loads React when it
// is defined, so it gets the real React; the official primitives are only read inside the shell and stay absent.
export async function assistantAppsFixture(window) {
  let definition, service
  const loader = window.__ModuleLoader__
  window.__ModuleLoader__ = { load(value) { definition = value } }
  try {
    new Function('window', await readFile(new URL('../packages/dsh-assistant/dsh/client.js', import.meta.url), 'utf8'))(window)
  } finally { window.__ModuleLoader__ = loader }
  definition.factory(name => (name === '@deepseek-ai/dsh-client-ui-primitives' ? {} : require(name))).apply({
    provide(name, value) { if (name === 'assistantApps') service = value },
    inject() {},
  })
  return service
}
