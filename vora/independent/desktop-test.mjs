/** Launch only the staged executable. Isolate Electron, DSH, providers and system preferences. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const installation = resolve(process.argv[2])
const binary = join(installation, process.platform === 'darwin' ? 'Vora Agent.app/Contents/MacOS/Vora Agent' : 'Vora Agent.exe')
const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'vora-window-')))
const data = join(root, 'data')
mkdirSync(data)
mkdirSync(join(root, 'codex'))
try {
  const env = { VORA_NODE_BINARY: process.execPath, VORA_DESKTOP_TEST: data, HOME: root, USERPROFILE: root, CODEX_HOME: join(root, 'codex'),
    APPDATA: join(root, 'appdata'), LOCALAPPDATA: join(root, 'local'), TEMP: root, TMP: root, TMPDIR: root }
  for (const key of ['VORA_NATIVE_CI', 'PATH', 'SystemRoot', 'ComSpec', 'PATHEXT', 'WINDIR', 'ProgramFiles', 'ProgramFiles(x86)', 'LANG']) {
    if (process.env[key]) env[key] = process.env[key]
  }
  const result = spawnSync(binary, [], { env, cwd: root, timeout: 120000, killSignal: 'SIGKILL', encoding: 'utf8' })
  if (result.error) throw result.error
  assert.equal(result.signal, null)
  const report = JSON.parse(readFileSync(join(data, 'desktop.json')))
  console.log(report)
  if (result.status !== 0) console.error(result.stderr)
  assert.equal(result.status, 0)
  assert.equal(report.ok, true)
  assert.equal(report.phase, 'closed')
} finally { rmSync(root, { recursive: true, force: true, maxRetries: 5 }) }
