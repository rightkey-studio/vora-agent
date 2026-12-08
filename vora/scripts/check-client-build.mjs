import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { compile } from './build-clients.mjs'

const directory = await mkdtemp(join(tmpdir(), 'dsh-client-build-'))
try {
  const source = join(directory, 'fixture.js')
  await writeFile(source, [
    'export const sdp = `v=0\\r\no=- 123 2 IN IP4 127.0.0.1\\r\ns=-\\r\nt=0 0\\r\n`;',
    'export const text = `first  \n  second\t\n\nlast`;',
    'export const raw = String.raw`first\\n\n  second  \nlast`;',
  ].join('\n'))
  const code = await compile({ id: 'build-fixture', source })
  let registration
  runInNewContext(code, { window: { __ModuleLoader__: { load(value) { registration = value } } } })
  assert.equal(registration.id, 'build-fixture')
  const result = registration.factory(() => { throw new Error('unexpected dependency') })
  assert.equal(result.sdp, 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n')
  assert.equal(result.text, 'first  \n  second\t\n\nlast')
  assert.equal(result.raw, 'first\\n\n  second  \nlast')
  console.log('client build checks passed: multiline protocol, whitespace and tagged templates preserve runtime values')
} finally { await rm(directory, { recursive: true, force: true }) }
