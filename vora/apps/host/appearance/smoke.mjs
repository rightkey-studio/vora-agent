/** The packaged Host persists wallpaper settings in the original Hub and never reads external paths. */
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createSupervisor } from '../supervisor.mjs'

const runtime = realpathSync(process.argv[2])
const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-wallpaper-host-')))
const home = join(root, 'home')
mkdirSync(home)
for (const key of Object.keys(process.env)) if (!/^(PATH|SYSTEMROOT|WINDIR|PATHEXT|COMSPEC)$/iu.test(key)) delete process.env[key]
Object.assign(process.env, { HOME: root, USERPROFILE: root, APPDATA: root, LOCALAPPDATA: root,
  TMPDIR: root, TMP: root, TEMP: root, CODEX_HOME: join(root, 'codex'), DSH_HOME: home, DSH_PLUGINS_HOME: join(home, 'plugins') })
const host = createSupervisor({ runtime, home, testMode: true })
const call = (method, payload = {}) => host.request('appearance/' + method, payload)
try {
  await host.start()
  const { plugin, uploads } = await call('state')
  assert.equal(plugin.enabled, true)
  assert.deepEqual(uploads, [])
  const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII='
  const { id } = await call('upload', { base64 })
  assert.equal((await call('upload', { base64 })).id, id)
  const config = { wallpaper: 'custom:' + id, wallpaperVisibility: 66, wallpaperBlur: 13, wallpaperHue: 200, wallpaperSaturation: 80 }
  const updated = await call('configure', { config, revision: plugin.revision })
  assert.deepEqual(updated.plugin.config, config)
  await assert.rejects(call('configure', { config, revision: plugin.revision }), { code: 'conflict' })
  await host.stop()
  await host.start()
  const restored = await call('state')
  assert.deepEqual(restored.plugin.config, config)
  assert.deepEqual(await call('read', { id }), { base64, mime: 'image/png' })
  await call('configure', { config: { ...config, wallpaper: 'preset:coffee' }, revision: restored.plugin.revision })
  assert.deepEqual(await call('remove', { id }), { removed: true })
  assert.deepEqual((await call('state')).uploads, [])
  console.log('appearance: upload, duplicate, Hub revision, restart, read, selection and removal passed')
} finally {
  await host.stop()
  rmSync(root, { recursive: true, force: true })
}
