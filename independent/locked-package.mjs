/** Native npm packages of the platform being packaged, which npm leaves out when that is not the one it runs on. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

/**
 * Copy an installed package, or fetch the very file package-lock.json names.
 * @param {string} name
 * @param {{ os: 'darwin' | 'win32', arch: string }} platform
 * @param {string} destination
 * @returns {boolean} False when the package is for another platform.
 */
export function copyLockedPackage(name, { os, arch }, destination) {
  const locked = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages['node_modules/' + name]
  assert.ok(locked, `package: package-lock.json does not have ${name}`)
  if (!locked.os?.includes(os) || !locked.cpu?.includes(arch)) return false
  const installed = join(root, 'node_modules', name)
  if (existsSync(installed)) {
    assert.equal(JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8')).version, locked.version, `package: installed ${name} is not the locked version`)
    cpSync(installed, destination, { recursive: true })
    return true
  }
  const data = execFileSync('curl', ['--fail', '--silent', '--show-error', '--location', '--max-time', '180', locked.resolved], { maxBuffer: 256 * 1024 ** 2, windowsHide: true })
  assert.equal('sha512-' + createHash('sha512').update(data).digest('base64'), locked.integrity, `package: ${name} is not the locked file`)
  mkdirSync(destination, { recursive: true })
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar'
  execFileSync(tar, ['-xzf', '-', '--strip-components=1', '-C', destination], { input: data, windowsHide: true })
  return true
}
