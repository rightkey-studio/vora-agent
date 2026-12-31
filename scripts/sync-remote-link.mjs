#!/usr/bin/env node
/**
 * Copy the encrypted phone connection from its source, the private repository `vora-mobile` (packages/remote-link).
 *
 * Usage: node vora/scripts/sync-remote-link.mjs <vora-mobile checkout>
 *        node vora/scripts/sync-remote-link.mjs --check
 *
 * The desktop is packaged where that repository cannot be read, so it carries a copy. Change the source first and copy
 * again; `--check` fails when the copy no longer is what source.json says was copied.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const copy = resolve(import.meta.dirname, '../packages/remote-link')
// Stands in for the remote service in tests of what is built on the connection.
const relay = 'test/fake-relay.mjs'
const json = file => JSON.parse(readFileSync(file, 'utf8'))
// A checkout on Windows may have CRLF line ends.
const digests = () => Object.fromEntries([...readdirSync(join(copy, 'src')).sort().map(name => 'src/' + name), relay].map(name =>
  [name, createHash('sha256').update(readFileSync(join(copy, name), 'utf8').replaceAll('\r\n', '\n')).digest('hex')]))

const [argument] = process.argv.slice(2)
if (argument === '--check') {
  const { files, dependencies } = json(join(copy, 'source.json'))
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)
  if (!same(digests(), files) || !same(json(join(copy, 'package.json')).dependencies, dependencies)) {
    throw new Error('remote-link: the copy was edited here. Change vora-mobile/packages/remote-link and run sync-remote-link.mjs again')
  }
  console.log(`remote-link: ${Object.keys(files).length} files are the ones copied from vora-mobile`)
} else {
  if (!argument) throw new Error('remote-link: name the vora-mobile checkout')
  const source = resolve(argument, 'packages/remote-link')
  const git = (...args) => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8' }).trim()
  if (git('status', '--porcelain', '--', '.')) throw new Error('remote-link: the source has uncommitted changes')
  const { version, dependencies } = json(join(source, 'package.json'))
  rmSync(join(copy, 'src'), { recursive: true, force: true })
  cpSync(join(source, 'src'), join(copy, 'src'), { recursive: true })
  cpSync(join(source, relay), join(copy, relay))
  const write = (name, value) => writeFileSync(join(copy, name), JSON.stringify(value, null, 2) + '\n')
  write('package.json', {
    name: '@vora/remote-link', version, private: true, type: 'module',
    description: '手机和 Vora Agent 之间的加密连接，从 vora-mobile 复制，不在这里修改。',
    exports: { '.': './src/index.js', './package.json': './package.json' }, dependencies,
  })
  write('source.json', { commit: git('log', '-1', '--format=%H', '--', '.'), dependencies, files: digests() })
  console.log('remote-link: copied. Run npm install in vora/ if the dependencies changed')
}
