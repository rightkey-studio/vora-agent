// The same Windows publications as the publishers' installers. Only metadata and
// binaries cross the network. Never run a downloaded installer or a shell.
import { Agent, get } from 'node:https'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { resolveCodexProxyEnv } from '../codex/proxy.js'
import { versionAtLeast } from './program-cli.js'

const GOOGLE_UPDATER = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app'
const RELEASES = { opencode: 'anomalyco/opencode', pi: 'earendil-works/pi' }
const VERSION = /^\d+\.\d+\.\d+$/
const MAX_BYTES = 512 * 1024 * 1024

/** The only sources that can supply a managed Windows program. */
export function windowsRelease(id, arch, minimum) {
  if (!['x64', 'arm64'].includes(arch)) throw new Error('此处理器暂不支持自动安装')
  const google = id === 'antigravity'
  const repo = RELEASES[id]
  if (!google && !repo) throw new Error('未知的安装程序')
  const manifest = google ? `${GOOGLE_UPDATER}/manifests/windows_${arch === 'x64' ? 'amd64' : arch}.json`
    : `https://api.github.com/repos/${repo}/releases/latest`
  // Baseline runs on both AVX2 and earlier x64 CPUs.
  const asset = `${id}-windows-${id === 'opencode' && arch === 'x64' ? 'x64-baseline' : arch}.zip`
  return {
    manifest,
    binary: google ? 'agy.exe' : `${id}.exe`,
    read(data) {
      const version = google ? data?.version : /^v(\d+\.\d+\.\d+)$/.exec(data?.tag_name)?.[1]
      if (typeof version !== 'string' || !VERSION.test(version) || !versionAtLeast(version, minimum)) throw new Error('官方版本不可用或过旧，请稍后重试')
      if (google) {
        const path = /^https:\/\/storage\.googleapis\.com\/antigravity-public\/antigravity-cli\/([\d.]+)-\d+\/windows-(x64|arm)\/cli_windows_(x64|arm64)\.exe$/.exec(data.url)
        if (path?.[1] === version && path[2] === (arch === 'x64' ? 'x64' : 'arm') && path[3] === arch && /^[a-f0-9]{128}$/.test(data.sha512)) {
          return { version, url: data.url, algorithm: 'sha512', hash: data.sha512 }
        }
      } else {
        const file = Array.isArray(data.assets) && data.assets.find(item => item?.name === asset)
        const url = `https://github.com/${repo}/releases/download/v${version}/${asset}`
        if (!data.prerelease && !data.draft && file?.browser_download_url === url && /^sha256:[a-f0-9]{64}$/.test(file.digest)
          && Number.isSafeInteger(file.size) && file.size > 0 && file.size <= MAX_BYTES) {
          return { version, url, algorithm: 'sha256', hash: file.digest.slice(7), size: file.size }
        }
      }
      throw new Error('官方安装包地址或校验信息不符合预期')
    },
  }
}

function request(url, agent, signal, redirect) {
  return new Promise((resolve, reject) => {
    const req = get(url, { agent, signal, headers: { 'user-agent': 'Vora-Agent' } }, res => {
      if (res.statusCode === 200) return resolve(res)
      res.destroy()
      if (redirect && [301, 302, 303, 307, 308].includes(res.statusCode)
        && /^https:\/\/release-assets\.githubusercontent\.com\//.test(res.headers.location)) {
        return resolve(request(res.headers.location, agent, signal, false))
      }
      reject(new Error(`下载失败（HTTP ${res.statusCode}），请稍后重试`))
    })
    req.setTimeout(45_000, () => req.destroy(new Error('下载超时，请检查网络后重试')))
    req.on('error', error => reject(error.code ? new Error('无法连接官方下载地址，请检查网络或代理后重试') : error))
  })
}

/** Download to an exclusive file. A GitHub asset may redirect to its signed CDN URL once. */
export async function downloadRelease({ release, file, env, signal, onStep }) {
  const proxyEnv = resolveCodexProxyEnv(env)
  const agent = new Agent({ proxyEnv: { ...proxyEnv, HTTPS_PROXY: proxyEnv.HTTPS_PROXY || proxyEnv.https_proxy || proxyEnv.ALL_PROXY || proxyEnv.all_proxy || proxyEnv.HTTP_PROXY } })
  try {
    const metadata = await request(release.manifest, agent, signal, false)
    const chunks = []
    let bytes = 0
    for await (const chunk of metadata) {
      bytes += chunk.length
      if (bytes > 2 * 1024 * 1024) throw new Error('官方版本清单过大')
      chunks.push(chunk)
    }
    const { version, url, algorithm, hash, size } = release.read(JSON.parse(Buffer.concat(chunks).toString()))
    onStep('下载中')
    const source = await request(url, agent, signal, url.startsWith('https://github.com/'))
    const digest = createHash(algorithm)
    let received = 0
    await pipeline(source, async function* (stream) {
      for await (const chunk of stream) {
        received += chunk.length
        if (received > (size ?? MAX_BYTES)) throw new Error('安装包超过预期大小')
        digest.update(chunk)
        yield chunk
      }
    }, createWriteStream(file, { flags: 'wx' }), { signal })
    onStep('校验中')
    if ((size && received !== size) || digest.digest('hex') !== hash) throw new Error('安装包校验失败，请重新下载')
    return version
  } finally {
    agent.destroy()
  }
}
