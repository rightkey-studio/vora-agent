/** The speech.cpp program that says the partners' voice messages, put beside `packages/speech` in the app. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { extractArchive, httpGet } from '../packages/app-win-aigc/uv.js'

const VERSION = '0.20.3'
// speech.cpp publishes no build for Macs with an Intel processor; there the partners send no voice messages.
const ARCHIVES = {
  'mac-arm64': { name: `speech-${VERSION}-macos-arm64-metal.zip`, sha256: '5e572f8b8fa0c000ada1bebea43a8afb4155fc99d570368375d26d4fe4d8ed22', takes: name => name === 'speech' },
  'win-x64': { name: `speech-${VERSION}-windows-x64-vulkan.zip`, sha256: 'e4e7c6d9d8e4d136f0dd5227088a5bcbe2f360810c33c42697c047a409d72089', takes: name => /\.(?:exe|dll)$/u.test(name) },
}
const CACHE = resolve(import.meta.dirname, '..', '.build', 'speech')
const hash = data => createHash('sha256').update(data).digest('hex')

/** @returns {string | null} The program's path in the app, or null where there is none for `target`. */
export const speechProgramOf = target => ARCHIVES[target] ? `packages/speech/bin/${target === 'win-x64' ? 'speech.exe' : 'speech'}` : null

async function archiveOf({ name, sha256 }) {
  const file = join(CACHE, name)
  if (existsSync(file) && hash(readFileSync(file)) === sha256) return file
  const parts = []
  for await (const part of await httpGet(`https://github.com/nyosegawa/speech.cpp/releases/download/v${VERSION}/${name}`)) parts.push(part)
  const data = Buffer.concat(parts)
  assert.equal(hash(data), sha256, `package: ${name} is not the file it should be`)
  mkdirSync(CACHE, { recursive: true })
  writeFileSync(file, data)
  return file
}

/**
 * @param {string} appDir The staged `app/` directory.
 * @param {string} target Target identifier.
 */
export async function stageSpeechProgram(appDir, target) {
  const archive = ARCHIVES[target]
  if (!archive) return
  const unpacked = join(CACHE, target), bin = join(appDir, 'packages', 'speech', 'bin')
  rmSync(unpacked, { recursive: true, force: true })
  await extractArchive(await archiveOf(archive), unpacked)
  mkdirSync(bin, { recursive: true })
  for (const name of readdirSync(unpacked).filter(archive.takes)) {
    copyFileSync(join(unpacked, name), join(bin, name))
    chmodSync(join(bin, name), 0o755)
  }
  rmSync(unpacked, { recursive: true, force: true })
  assert.ok(existsSync(join(appDir, speechProgramOf(target))), `package: ${archive.name} has no speech program`)
}
