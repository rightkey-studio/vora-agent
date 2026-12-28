/**
 * The recognizer's library, built without the speech synthesis of sherpa-onnx.
 *
 * The files sherpa-onnx publishes on npm have espeak-ng linked in, which only that synthesis uses and which is GPL-3.0.
 * This builds the same version with the synthesis left out and puts it in place of the published library. The rest of the
 * npm package stays: the library keeps every name its Node addon asks for, and is linked against the same ONNX Runtime.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join, resolve } from 'node:path'

const VERSION = '1.13.8'
// Of the tag v1.13.8. sherpa-onnx's build pins the SHA-256 of everything it downloads.
const COMMIT = '11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf'
const SOURCE = 'https://github.com/k2-fsa/sherpa-onnx.git'
const LIBRARY = 'libsherpa-onnx-c-api.dylib'
// The other targets are not packaged now; `verifySpeechEngine` refuses them until they are built here as well.
const TARGETS = { 'mac-arm64': { native: 'sherpa-onnx-darwin-arm64', arch: 'arm64' } }
const CACHE = resolve(import.meta.dirname, '..', '.build', 'speech')

const run = (command, ...args) => execFileSync(command, args, { stdio: ['ignore', 'inherit', 'inherit'] })

function build({ arch }) {
  const built = join(CACHE, `sherpa-onnx-${VERSION}-no-tts-${arch}.dylib`)
  if (existsSync(built)) return built
  const work = join(CACHE, `sherpa-onnx-${arch}`), source = join(work, 'source'), output = join(work, 'build')
  rmSync(work, { recursive: true, force: true })
  mkdirSync(source, { recursive: true })
  run('git', 'init', '--quiet', source)
  run('git', '-C', source, 'fetch', '--quiet', '--depth', '1', SOURCE, COMMIT)
  run('git', '-C', source, '-c', 'advice.detachedHead=false', 'checkout', '--quiet', COMMIT)
  run('cmake', '-S', source, '-B', output, '-DCMAKE_BUILD_TYPE=Release', '-DBUILD_SHARED_LIBS=ON',
    `-DCMAKE_OSX_ARCHITECTURES=${arch}`, '-DCMAKE_OSX_DEPLOYMENT_TARGET=13.0',
    // The library finds ONNX Runtime beside it, without a path of the computer that built it.
    '-DCMAKE_BUILD_WITH_INSTALL_RPATH=ON', '-DCMAKE_INSTALL_RPATH=@loader_path',
    ...['TTS', 'BINARY', 'PORTAUDIO', 'PYTHON', 'TESTS', 'WEBSOCKET'].map(part => `-DSHERPA_ONNX_ENABLE_${part}=OFF`))
  run('cmake', '--build', output, '--target', 'sherpa-onnx-c-api', '--parallel', String(availableParallelism()))
  const library = join(output, 'lib', LIBRARY)
  assert.ok(!readFileSync(library).includes('espeak-ng'), 'package: the recognizer was built with espeak-ng')
  copyFileSync(library, `${built}.next`)
  renameSync(`${built}.next`, built)
  rmSync(work, { recursive: true, force: true })
  return built
}

/**
 * @param {string} appDir The staged `app/` directory, with its dependencies.
 * @param {string} target Target identifier.
 */
export function stageSpeechLibrary(appDir, target) {
  const wanted = TARGETS[target]
  if (!wanted) return
  const modules = join(appDir, 'node_modules'), native = join(modules, wanted.native)
  assert.equal(JSON.parse(readFileSync(join(native, 'package.json'), 'utf8')).version, VERSION, `package: ${wanted.native} is not the version the recognizer is built from`)
  copyFileSync(build(wanted), join(native, LIBRARY))
  // Loading it needs every name the addon asks for.
  if (target === `mac-${process.arch}` && process.platform === 'darwin') {
    execFileSync(process.execPath, ['-e', 'require(process.argv[1])', join(modules, 'sherpa-onnx-node')], { stdio: ['ignore', 'inherit', 'inherit'] })
  }
}
