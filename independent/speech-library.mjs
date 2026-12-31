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
const TARGETS = {
  'mac-arm64': {
    native: 'sherpa-onnx-darwin-arm64', host: 'darwin-arm64', library: 'libsherpa-onnx-c-api.dylib',
    output: 'lib', configure: ['-DCMAKE_OSX_ARCHITECTURES=arm64', '-DCMAKE_OSX_DEPLOYMENT_TARGET=13.0',
      '-DCMAKE_BUILD_WITH_INSTALL_RPATH=ON', '-DCMAKE_INSTALL_RPATH=@loader_path'],
  },
  'win-x64': {
    native: 'sherpa-onnx-win-x64', host: 'win32-x64', library: 'sherpa-onnx-c-api.dll',
    output: 'bin/Release', configure: ['-G', 'Visual Studio 17 2022', '-A', 'x64'],
  },
}
const CACHE = resolve(import.meta.dirname, '..', '.build', 'speech')

const run = (command, ...args) => execFileSync(command, args, { stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true })

function build({ host, library, configure, output: folder }) {
  const built = join(CACHE, `${VERSION}-no-tts-${host}-${library}`)
  if (existsSync(built)) {
    assert.ok(!readFileSync(built).includes('espeak-ng'), 'package: cached recognizer contains espeak-ng')
    return built
  }
  assert.ok(host !== 'win32-x64' || process.platform === 'win32', 'package: build the Windows recognizer on Windows with Visual Studio 2022')
  const work = join(CACHE, `sherpa-onnx-${host}`), source = join(work, 'source'), output = join(work, 'build')
  rmSync(work, { recursive: true, force: true, maxRetries: 4 })
  mkdirSync(source, { recursive: true })
  run('git', 'init', '--quiet', source)
  run('git', '-C', source, 'fetch', '--quiet', '--depth', '1', SOURCE, COMMIT)
  run('git', '-C', source, '-c', 'advice.detachedHead=false', 'checkout', '--quiet', COMMIT)
  run('cmake', '-S', source, '-B', output, '-DCMAKE_BUILD_TYPE=Release', '-DBUILD_SHARED_LIBS=ON',
    ...configure,
    ...['TTS', 'BINARY', 'PORTAUDIO', 'PYTHON', 'TESTS', 'WEBSOCKET'].map(part => `-DSHERPA_ONNX_ENABLE_${part}=OFF`))
  run('cmake', '--build', output, '--config', 'Release', '--target', 'sherpa-onnx-c-api', '--parallel', String(availableParallelism()))
  const file = join(output, folder, library)
  assert.ok(!readFileSync(file).includes('espeak-ng'), 'package: the recognizer was built with espeak-ng')
  copyFileSync(file, `${built}.next`)
  renameSync(`${built}.next`, built)
  rmSync(work, { recursive: true, force: true, maxRetries: 4 })
  return built
}

/**
 * @param {string} appDir The staged `app/` directory, with its dependencies.
 * @param {string} target Target identifier.
 */
export function stageSpeechLibrary(appDir, target) {
  const wanted = TARGETS[target]
  if (!wanted) return
  const modules = resolve(appDir, 'node_modules'), native = join(modules, wanted.native)
  assert.equal(JSON.parse(readFileSync(join(native, 'package.json'), 'utf8')).version, VERSION, `package: ${wanted.native} is not the version the recognizer is built from`)
  copyFileSync(build(wanted), join(native, wanted.library))
  // Loading it needs every name the addon asks for.
  if (wanted.host === `${process.platform}-${process.arch}`) {
    run(process.execPath, '-e', 'require(process.argv[1])', join(modules, 'sherpa-onnx-node'))
  }
}
