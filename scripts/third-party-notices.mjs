/**
 * THIRD_PARTY_NOTICES.md: what others wrote and the installed application contains. The page 「开源许可」 of every released
 * version opens this file on GitHub, so it stays where it is.
 *
 * Usage: node scripts/third-party-notices.mjs [--runtime <directory>]   writes the file
 *        node scripts/third-party-notices.mjs --check                   fails when it is out of date
 *
 * The packages of the engine are read from a packaged runtime (`.build/independent/<target>/runtime`) and are needed
 * again only when `runtime-lock.json` pins other ones; otherwise that part is kept as it is.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { findPackageJSON } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { buildClient } from '../independent/client.mjs'
import { DSH_REMOTE } from '../independent/engine-source.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const FILE = join(ROOT, 'THIRD_PARTY_NOTICES.md')
const { values } = parseArgs({ options: { check: { type: 'boolean' }, runtime: { type: 'string' } } })
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const lock = json(join(ROOT, 'independent/runtime-lock.json'))
const { tag, commit } = lock.upstream, harness = DSH_REMOTE.replace(/\.git$/u, '')

/** Sources, pictures and fonts kept in this repository: what, whose, licence, the file with its text. */
const INCLUDED = [
  ['Cindy', null, '伙伴系统的部分规则和代码 · Parts of the partner system', 'Apache-2.0', 'NOTICE'],
  ['React Bits', 'https://github.com/DavidHDev/react-bits', '部分动效组件 · Some animated components', 'MIT + Commons Clause', 'packages/ui/ReactBits-LICENSE.md'],
  ['Hugeicons', 'https://github.com/hugeicons', '图标 · Icons', 'MIT', 'packages/icons/Hugeicons-LICENSE.md'],
  ['live2d-studio', null, '形象的渲染引擎 · Rendering engine of the figure', 'MIT', 'packages/theme/live2d/LICENSE'],
  ['MOSS-Live', null, '语音通话的连接 · Connection of voice calls', 'MIT', 'packages/moss-live/LICENSE'],
  ['Google Sans Flex', 'https://github.com/googlefonts/googlesans-flex', '字体 · Font', 'OFL-1.1', 'packages/design-tokens/fonts/GoogleSansFlex-OFL.txt'],
  ['IBM Plex Mono', 'https://github.com/IBM/plex', '字体 · Font', 'OFL-1.1', 'packages/design-tokens/fonts/IBMPlexMono-OFL.txt'],
]
/** Programs in the installer, and where the installed application keeps their licences. */
const PROGRAMS = [
  ['Electron', 'https://github.com/electron/electron', 'MIT', '`LICENSE.electron.txt`'],
  ['Chromium', 'https://www.chromium.org/', 'BSD-3-Clause 等 · and others', '`LICENSES.chromium.html`'],
  ['LibreOffice', 'https://github.com/deepseek-ai/dsh-libreoffice-kit', 'MPL-2.0', '`@deepseek-ai/libreoffice-kit-*/licenses/`'],
  ['libvips', 'https://github.com/lovell/sharp-libvips', 'LGPL-3.0-or-later', '[sharp-libvips](https://github.com/lovell/sharp-libvips/blob/main/THIRD-PARTY-NOTICES.md)'],
  ['ripgrep', 'https://github.com/BurntSushi/ripgrep', 'MIT OR Unlicense', '[ripgrep](https://github.com/BurntSushi/ripgrep/blob/master/COPYING)'],
  ['sherpa-onnx', 'https://github.com/k2-fsa/sherpa-onnx', 'Apache-2.0', '[Apache-2.0.txt](independent/Apache-2.0.txt)'],
  ['ONNX Runtime', 'https://github.com/microsoft/onnxruntime', 'MIT', '[onnxruntime-LICENSE.txt](packages/speech/onnxruntime-LICENSE.txt)'],
  ['speech.cpp、ggml、cpp-httplib、miniaudio', 'https://github.com/nyosegawa/speech.cpp', 'MIT 等 · and others', '[speech.cpp-LICENSE.txt](packages/speech/speech.cpp-LICENSE.txt)'],
  ['Go', 'https://go.dev/', 'BSD-3-Clause', '`content-parse/THIRD_PARTY_NOTICES.txt`'],
]
/** Licences of the modules the content service is linked from; `go.mod` says which ones and their versions. */
const GO_LICENSES = {
  'github.com/chromedp/cdproto': 'MIT', 'github.com/chromedp/chromedp': 'MIT', 'github.com/chromedp/sysutil': 'MIT', 'github.com/go-json-experiment/json': 'BSD-3-Clause',
  'github.com/gobwas/httphead': 'MIT', 'github.com/gobwas/pool': 'MIT', 'github.com/gobwas/ws': 'MIT', 'golang.org/x/sys': 'BSD-3-Clause',
}

const order = (left, right) => left < right ? -1 : left > right ? 1 : 0
const table = (heads, rows) => [heads, heads.map(() => '---'), ...rows].map(row => `| ${row.join(' | ')} |`).join('\n')
const link = (name, url) => url ? `[${name}](${url})` : name
const npm = (name, version) => `[\`${name}\`](https://www.npmjs.com/package/${name}/v/${version})`
const packages = found => table(['包 · Package', '版本 · Version', '许可 · License'], [...found.values()]
  .sort((left, right) => order(left.name, right.name) || order(left.version, right.version)).map(({ name, version, license }) => [npm(name, version), version, license]))

/** @param {string} folder @returns The package installed there. */
function installed(folder) {
  const { name, version, license } = json(join(folder, 'package.json'))
  assert.equal(typeof license, 'string', `${name} names no licence`)
  return { name, version, license, folder }
}

/** What esbuild put into the pages. */
async function interfacePackages() {
  const found = new Map()
  for (const path of await buildClient()) {
    const folder = /^.*node_modules\/(?:@[^/]+\/)?[^/]+/u.exec(path.replaceAll('\\', '/'))?.[0]
    if (folder && !found.has(folder)) found.set(folder, installed(join(ROOT, folder)))
  }
  return found
}

/** What the packages of the application need besides the pages, as independent/package.mjs copies it. */
function applicationPackages() {
  const found = new Map(), { packages: locked } = json(join(ROOT, 'package-lock.json'))
  const add = (name, importer) => {
    if (found.has(name)) return
    const manifest = findPackageJSON(name, pathToFileURL(importer)), { dependencies = {}, optionalDependencies = {} } = json(manifest)
    const one = installed(dirname(manifest))
    found.set(name, one)
    for (const dependency of Object.keys(dependencies)) add(dependency, manifest)
    // Native files for one platform each; only this computer's are installed.
    for (const dependency of Object.keys(optionalDependencies)) {
      if (/-(?:darwin-arm64|win-x64)$/u.test(dependency)) found.set(dependency, { name: dependency, version: locked['node_modules/' + dependency].version, license: one.license })
    }
  }
  for (const name of readdirSync(join(ROOT, 'packages'))) {
    const manifest = join(ROOT, 'packages', name, 'package.json')
    if (existsSync(manifest)) for (const dependency of Object.keys(json(manifest).dependencies ?? {})) add(dependency, manifest)
  }
  return found
}

/** The engine's packages by others. A package for one platform stands for the same one of the other platform. */
function enginePackages(directory) {
  const runtime = json(join(directory, 'runtime.json'))
  assert.equal(runtime.lock, lock.pnpmLockSha256, `${directory} is not the runtime of runtime-lock.json`)
  const found = new Map()
  for (const [path, { version, license }] of Object.entries(runtime.packages)) {
    const name = path.replace(/^.*node_modules\//u, '')
    if (name.startsWith('@deepseek-ai/') && !name.startsWith('@deepseek-ai/libreoffice-kit')) continue
    assert.ok(license, `${name} names no licence`)
    found.set(name + '@' + version, { name, version, license })
  }
  return packages(found)
}

const goModules = () => [...readFileSync(join(ROOT, 'packages/app-content/resolver/go.mod'), 'utf8').matchAll(/^\t(\S+) (v\S+)/gmu)].map(([, name, version]) => {
  assert.ok(GO_LICENSES[name], `${name} needs its licence in GO_LICENSES`)
  return [link(name, `https://pkg.go.dev/${name}@${version}`), version, GO_LICENSES[name]]
})

/** The licence texts of the pages' packages: bundling leaves their own files behind. The same text is printed once. */
function texts(found) {
  const read = ({ name, folder }) => {
    const file = readdirSync(folder).find(entry => /^licen[cs]e/iu.test(entry))
    if (file) return readFileSync(join(folder, file), 'utf8').replaceAll('\r\n', '\n').replace(/[ \t]+$/gmu, '').trim()
    // A Tiptap extension without a file of its own has the core's.
    return name.startsWith('@tiptap/') ? read({ name: '@tiptap/core', folder: join(ROOT, 'node_modules/@tiptap/core') }) : null
  }
  const byText = new Map(), without = []
  for (const one of [...found.values()].sort((left, right) => order(left.name, right.name))) {
    const text = read(one)
    if (text === null) without.push(one)
    else byText.set(text, new Set([...byText.get(text) ?? [], one.name]))
  }
  const author = ({ folder }) => { const { author } = json(join(folder, 'package.json')); return (author?.name ?? author ?? '').replace(/\s*<.*$/u, '') }
  return [...[...byText].map(([text, names]) => `**${[...names].join('、')}**\n\n\`\`\`text\n${text}\n\`\`\``),
    ...without.map(one => `**${one.name}**\n\n包里没有许可文件，它的 \`package.json\` 写明许可是 ${one.license}，作者 ${author(one)}。The package has no license file; its \`package.json\` states ${one.license}, by ${author(one)}.`)].join('\n\n')
}

/** @param {string} engine The table of the engine's packages. */
async function notices(engine) {
  const pages = await interfacePackages()
  for (const [name, , , , file] of INCLUDED) assert.ok(existsSync(join(ROOT, file)), `${name}: ${file} is missing`)
  return `<!-- 由 scripts/third-party-notices.mjs 生成，不要手改。Generated; do not edit. engine ${lock.pnpmLockSha256} ${lock.profileSha256} -->

# 第三方声明 · Third-Party Notices

Vora Agent 以 [MIT](LICENSE) 许可发布，里面包含下列第三方软件和素材。它们各自按自己的许可提供，本文不改变这些许可。

Vora Agent is released under the [MIT license](LICENSE) and contains the third-party software and assets below. Each remains under its own license; nothing here changes those terms.

## 执行引擎 · Engine

Vora Agent 内置 [DeepSeek Harness](${harness}/tree/${commit})（${tag}），Copyright (c) 2026 DeepSeek，MIT 许可。它自己的第三方声明见[该版本的原文](${harness}/blob/${commit}/THIRD_PARTY_NOTICES.md)。安装后，许可原文在 \`runtime/LICENSE.dsh\` 和 \`runtime/LICENSE.system\`。

Vora Agent embeds DeepSeek Harness, MIT licensed, Copyright (c) 2026 DeepSeek. Its own third-party notices are linked above; the license texts are installed beside it.

## 源码和素材 · Included source and assets

其他来源和说明见 [NOTICE](NOTICE)。More attributions are in [NOTICE](NOTICE).

${table(['名称 · Name', '用途 · Used for', '许可 · License', '原文 · Text'], INCLUDED.map(([name, url, use, license, file]) => [link(name, url), use, license, link(file.split('/').at(-1), file)]))}

## 程序和运行库 · Programs and native libraries

代码样式的路径在安装好的应用里。Paths in code style are inside the installed application.

${table(['名称 · Name', '许可 · License', '原文 · Text'], PROGRAMS.map(([name, url, license, text]) => [link(name, url), license, text]))}

内容解析服务还包含这些 Go 模块。The content service also links these Go modules.

${table(['模块 · Module', '版本 · Version', '许可 · License'], goModules())}

## 界面 · Interface packages

这些包编译进了界面，许可原文在[文末](#许可原文--license-texts)。These packages are bundled into the pages; their license texts are [at the end](#许可原文--license-texts).

${packages(pages)}

## 桌面端和本地服务 · Desktop and local service packages

${packages(applicationPackages())}

## 引擎的依赖 · Engine packages

安装后每个包保留自己的文件和许可。平台专用的包按 macOS 列出，Windows 版换成同名的 \`win32-x64\` 包，许可相同；其中 \`@img/sharp-win32-x64\` 自带 libvips，许可是 Apache-2.0 AND LGPL-3.0-or-later。

Each package keeps its own files and license when installed. Platform packages are listed for macOS; Windows has the \`win32-x64\` ones under the same licenses, where \`@img/sharp-win32-x64\` includes libvips (Apache-2.0 AND LGPL-3.0-or-later).

<!-- engine packages -->
${engine}
<!-- /engine packages -->

## 不随安装包提供的内容 · Not included

语音识别和语音合成的模型由用户自己下载，许可见 [NOTICE](NOTICE)。Windows 本地创作用到的模型和工具也由用户选择后从发布者下载，许可和限制见[单独的声明](packages/app-win-aigc/THIRD_PARTY_NOTICES.md)。Codex、OpenCode 等其他引擎由用户自行安装，遵循各自的条款。

Speech models are downloaded by the user; see [NOTICE](NOTICE). Models and tools for local creation on Windows come from their publishers when the user chooses them; see [their notices](packages/app-win-aigc/THIRD_PARTY_NOTICES.md). Other engines, such as Codex and OpenCode, are installed by the user under their own terms.

## 许可原文 · License texts

${texts(pages)}
`
}

const present = readFileSync(FILE, 'utf8')
const same = present.includes(`engine ${lock.pnpmLockSha256} ${lock.profileSha256} -->`)
const kept = /<!-- engine packages -->\n([\s\S]*?)\n<!-- \/engine packages -->/u.exec(present)?.[1]
if (!values.runtime && !(same && kept)) {
  throw Error('THIRD_PARTY_NOTICES.md: the engine changed. Package the application, then run node scripts/third-party-notices.mjs --runtime .build/independent/<target>/runtime')
}
const next = await notices(values.runtime ? enginePackages(resolve(values.runtime)) : kept)
if (values.check) {
  if (next !== present.replaceAll('\r\n', '\n')) throw Error('THIRD_PARTY_NOTICES.md is out of date: run node scripts/third-party-notices.mjs and commit it')
  console.log('third-party notices: up to date')
} else {
  writeFileSync(FILE, next)
  console.log('third-party notices: written')
}
