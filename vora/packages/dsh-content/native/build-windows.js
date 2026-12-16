// Compile a .NET Framework WinExe with the local .NET SDK. The runtime needs only Windows and Evergreen WebView2.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { BUNDLES, WIRE_PROTOCOL, hash } from '../dsh/social-browser.js'

const version = '1.0.3537.50'
const digest = '5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa'
const cache = resolve(import.meta.dirname, '../../../.build/webview-sdk')
const zip = join(cache, 'sdk.zip')
const directory = join(BUNDLES, 'win32-x64')
const source = join(import.meta.dirname, 'SocialBrowser.cs')
const framework = join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319')
const sdk = execFileSync('dotnet', ['--list-sdks'], { encoding: 'utf8' }).trim().split(/\r?\n/).at(-1).match(/^(\S+) \[(.+)\]$/)
const compiler = join(sdk[2], sdk[1], 'Roslyn/bincore/csc.dll')
mkdirSync(cache, { recursive: true })
if (!existsSync(zip)) {
  const url = 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/' + version + '/microsoft.web.webview2.' + version + '.nupkg'
  const response = await fetch(url)
  if (!response.ok) throw Error('WebView2 SDK download failed: ' + response.status)
  const data = Buffer.from(await response.arrayBuffer())
  if (hash(data) !== digest) throw Error('WebView2 SDK checksum mismatch')
  writeFileSync(zip, data)
}
if (hash(readFileSync(zip)) !== digest) throw Error('WebView2 SDK checksum mismatch')
execFileSync('tar.exe', ['-xf', zip, '-C', cache])
mkdirSync(directory, { recursive: true })
const core = 'Microsoft.Web.WebView2.Core.dll'
const loader = 'WebView2Loader.dll'
const exe = 'DSHContentBrowser.exe'
copyFileSync(join(cache, 'lib/net462', core), join(directory, core))
copyFileSync(join(cache, 'runtimes/win-x64/native', loader), join(directory, loader))
for (const name of ['LICENSE.txt', 'NOTICE.txt']) writeFileSync(join(directory, name), readFileSync(join(cache, name), 'utf8').replace(/[ \t]*\r?\n/g, '\n').trimEnd() + '\n')
const references = ['mscorlib', 'System', 'System.Core', 'System.Drawing', 'System.Windows.Forms', 'System.Web.Extensions']
execFileSync('dotnet', [compiler, '/nologo', '/nostdlib', '/deterministic', '/target:winexe', '/platform:x64', '/optimize+',
  ...references.map(name => '/reference:' + join(framework, name + '.dll')), '/reference:' + join(directory, core),
  '/out:' + join(directory, exe), source], { stdio: 'inherit' })
const files = Object.fromEntries([exe, core, loader].map(name => [name, hash(readFileSync(join(directory, name)))]))
const manifest = { protocol: WIRE_PROTOCOL, arch: 'x64', sdk: version, sourceHash: hash(readFileSync(source)), files }
writeFileSync(join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
