/** Start the packaged plugin and native parser in a disposable profile, without submitting any social links. */
import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createSupervisor } from '../supervisor.mjs'
import { contentMedia } from '../../desktop/content-media.mjs'

const runtime = realpathSync(process.argv[2])
const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-content-host-')))
const home = join(root, 'home')
for (const key of Object.keys(process.env)) if (!/^(PATH|SYSTEMROOT|WINDIR|PATHEXT|COMSPEC)$/iu.test(key)) delete process.env[key]
Object.assign(process.env, { HOME: root, USERPROFILE: root, APPDATA: root, LOCALAPPDATA: root,
  TMPDIR: root, TMP: root, TEMP: root, CODEX_HOME: join(root, 'codex'), DSH_HOME: home, DSH_PLUGINS_HOME: join(home, 'plugins') })
const host = createSupervisor({ runtime, home, testMode: true })
try {
  await host.start()
  const status = await host.request('content/social/status')
  assert.equal(status.ok, true)
  assert.equal(status.value.find(item => item.platform === 'douyin').state, 'disconnected')
  assert.equal(status.value.find(item => item.platform === 'xiaohongshu').open, false)
  assert.ok(status.value.every(item => !item.account && !item.hasSavedSession))
  const records = await host.request('content/parse/records')
  assert.equal(records.ok, true, records.error?.code)
  assert.deepEqual(records.value.records, [])
  const shell = await host.request('dsh-organizer/shell/get')
  assert.ok(Array.isArray(shell.spaces))
  const missing = new Request('vora-ui://app/dsh-content/media/' + 'a'.repeat(64))
  assert.equal((await contentMedia(missing, host)).status, 404)
  console.log('content: isolated session, native records, workbench and media route passed')
} finally {
  await host.stop()
  rmSync(root, { recursive: true, force: true })
}
