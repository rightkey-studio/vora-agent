import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { PARSE_BUNDLES, verifyParseBundle } from '../dsh/parse-service.js'

const execute = promisify(execFile)
const RESOLVER = fileURLToPath(new URL('../resolver/', import.meta.url))
// Every platform the plugin set ships to, as Node names them and as Go does.
export const PARSE_TARGETS = { 'darwin-arm64': ['darwin', 'arm64'], 'darwin-x64': ['darwin', 'amd64'], 'win32-x64': ['windows', 'amd64'] }

async function sourceHash() {
  const files = []
  const walk = async directory => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) await walk(path)
      else files.push(path)
    }
  }
  await walk(RESOLVER)
  const digest = createHash('sha256')
  for (const path of files.map(file => relative(RESOLVER, file).split('\\').join('/')).sort()) digest.update(path + '\0').update(await readFile(join(RESOLVER, path))).update('\0')
  return digest.digest('hex')
}

// The binary links the Go runtime and the modules below statically, so their notices travel beside it.
async function writeNotices(output, targets) {
  const env = { ...process.env, GOFLAGS: '-mod=readonly' }
  const { stdout: root } = await execute('go', ['env', 'GOROOT'], { cwd: RESOLVER, env })
  const lines = new Set()
  for (const target of targets) {
    const [goos, goarch] = PARSE_TARGETS[target]
    const { stdout } = await execute('go', ['list', '-deps', '-f', '{{with .Module}}{{if not .Main}}{{.Path}}@{{.Version}}\t{{.Dir}}{{end}}{{end}}', './cmd/content-parse'], { cwd: RESOLVER, env: { ...env, GOOS: goos, GOARCH: goarch, CGO_ENABLED: '0' }, maxBuffer: 16 * 1024 * 1024 })
    for (const line of stdout.split('\n')) if (line) lines.add(line)
  }
  const modules = [...lines].sort().map(line => line.split('\t'))
  const sections = []
  for (const [name, directory] of [['Go (standard library and runtime)', root.trim()], ...modules]) {
    const license = (await readdir(directory)).find(file => /^(licen[cs]e|copying)(\.|$)/iu.test(file))
    if (!license) throw Error('内容解析服务的依赖缺少许可证文件：' + name)
    sections.push(name + '\n' + '='.repeat(name.length) + '\n\n' + (await readFile(join(directory, license), 'utf8')).trim() + '\n')
  }
  await mkdir(output, { recursive: true })
  await writeFile(join(output, 'THIRD_PARTY_NOTICES.txt'), 'content-parse includes the following software.\n\n' + sections.join('\n\n'))
}

// Builds the resolver for each target into `output` (the plugin's native/content-parse by default). A target whose
// manifest already matches the sources is kept. The binaries are build output: they are not committed, and the
// independent packager builds the one its target needs.
export async function buildParseBinaries({ targets = Object.keys(PARSE_TARGETS), output = PARSE_BUNDLES } = {}) {
  const source = await sourceHash()
  await writeNotices(output, targets)
  for (const target of targets) {
    const directory = join(output, target)
    try {
      const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
      if (manifest.sourceHash === source) { await verifyParseBundle(directory, target); continue }
    } catch {}
    const [goos, goarch] = PARSE_TARGETS[target]
    const binary = goos === 'windows' ? 'content-parse.exe' : 'content-parse'
    const stage = await mkdtemp(join(tmpdir(), 'dsh-content-parse-'))
    try {
      await execute('go', ['build', '-trimpath', '-buildvcs=false', '-ldflags', '-s -w', '-o', join(stage, binary), './cmd/content-parse'],
        { cwd: RESOLVER, env: { ...process.env, GOOS: goos, GOARCH: goarch, CGO_ENABLED: '0', GOFLAGS: '-mod=readonly' }, maxBuffer: 16 * 1024 * 1024 })
        .catch(error => { throw Error('内容解析服务编译失败（需要 Go，版本见 resolver/go.mod）：' + (error.stderr || error.message)) })
      const bytes = await readFile(join(stage, binary))
      await writeFile(join(stage, 'manifest.json'), JSON.stringify({ target, sourceHash: source, binaryHash: createHash('sha256').update(bytes).digest('hex') }, null, 2) + '\n')
      await mkdir(directory, { recursive: true })
      for (const name of [binary, 'manifest.json']) {
        const candidate = join(directory, name + '.next')
        await writeFile(candidate, await readFile(join(stage, name)), { mode: name === binary ? 0o755 : 0o644 })
        await rename(candidate, join(directory, name))
      }
      await verifyParseBundle(directory, target)
      console.log('built content parse service: ' + target)
    } finally { await rm(stage, { recursive: true, force: true }) }
  }
}
