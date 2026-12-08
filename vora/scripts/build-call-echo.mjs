import { readFile, readdir, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { AEC_REVISION, AEC_ARCHIVE_SHA256 } from '../packages/dsh-call/dsh/native-build.js'

export async function buildCallEcho(directory, run, archive) {
  const packed = archive || join(directory, 'aec3.tar.gz')
  if (!archive) await run('curl', ['--fail', '--location', '--silent', '--show-error', '--max-time', '180', `https://codeload.github.com/Enaium/webrtc-aec3/tar.gz/${AEC_REVISION}`, '--output', packed], { timeout: 190000 })
  if (createHash('sha256').update(await readFile(packed)).digest('hex') !== AEC_ARCHIVE_SHA256) throw Error('回声消除源码校验失败，未安装')
  const source = join(directory, 'aec3'), objects = join(directory, 'aec-objects')
  await mkdir(source); await mkdir(objects)
  await run('tar', ['-xzf', packed, '-C', source, '--strip-components=1'])
  const paths = (await readdir(join(source, 'src'), { recursive: true })).filter(path => /\.(cc|c|cpp)$/.test(path)).filter(path => process.arch === 'arm64' ? !/_(avx2|sse2|sse)\.cc$/.test(path) : !/_neon\.cc$/.test(path)).sort()
  const includes = ['', 'base', 'base/rtc_base', 'base/system_wrappers/include', 'base/jsoncpp/include', 'api', 'audio_processing', 'audio_processing/aec3', 'audio_processing/include', 'audio_processing/logging', 'audio_processing/resampler', 'audio_processing/utility', 'absl', 'rtc_base/experiments', 'common_audio', 'common_audio/third_party/ooura/fft_size_128'].flatMap(path => ['-I', join(source, 'src', path)])
  const binaries = paths.map((_, index) => join(objects, index + '.o'))
  let next = 0
  const results = await Promise.allSettled(Array.from({ length: 4 }, async () => {
    while (next < paths.length) {
      const index = next++
      const compiler = paths[index].endsWith('.c') ? ['clang', '-std=c11'] : ['clang++', '-std=c++20']
      await run('xcrun', [...compiler, '-O2', '-DNDEBUG', '-DWEBRTC_MAC', '-DWEBRTC_POSIX', '-Wno-deprecated', ...includes, '-c', join(source, 'src', paths[index]), '-o', binaries[index]], { timeout: 60000, maxBuffer: 1024 * 1024 })
    }
  }))
  for (const result of results) if (result.status === 'rejected') throw result.reason
  const wrapper = join(objects, 'bridge.o')
  await run('xcrun', ['clang++', '-std=c++20', '-O2', '-DNDEBUG', '-DWEBRTC_MAC', '-DWEBRTC_POSIX', ...includes, '-c', join(directory, 'echo-cancellation.cc'), '-o', wrapper], { timeout: 60000, maxBuffer: 1024 * 1024 })
  const library = join(directory, 'libdsh-echo.a')
  await run('xcrun', ['libtool', '-static', '-o', library, ...binaries, wrapper], { timeout: 60000, maxBuffer: 1024 * 1024 })
  return library
}
