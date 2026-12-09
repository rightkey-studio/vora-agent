#!/usr/bin/env node
/**
 * Publish vora/.build/artifacts/<target>/ as a GitHub pre-release and advance the update feed.
 *
 * Usage: node vora/scripts/publish-release.mjs [--repo owner/name] [--dry-run]
 *
 * 1. Creates release v<version> (pre-release) with every installer, update archive and blockmap, and the
 *    plugin tarballs. The notes start with the version's changelog entry.
 * 2. Rewrites the channel files so each entry points at that release's assets by absolute URL,
 *    merges the two macOS architectures into one nightly-mac.yml (electron-updater picks the
 *    file whose name matches the running architecture), and uploads them to the rolling
 *    `update-feed` release that PRODUCT_UPDATE_FEED_URL names.
 * 3. Writes plugins.json, the plugin set's feed (vora/docs/dsh-plugin/updates.md), to the same release.
 * A plugins-only release (release.json `shell` older than `version`) publishes the tarballs and plugins.json
 * alone; the installer channel files keep naming the installer it runs on.
 * Resumable: the release is created as a draft, every file is uploaded on its own with retries
 * (large uploads to GitHub can be reset mid-way), and only then is the draft published. Rerun the
 * script after a failure: it reuses the draft, skips files already uploaded at their full size and
 * replaces partial ones.
 * Requires the gh CLI authenticated with contents: write.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { PRODUCT_UPDATE_FEED_URL } from '../../apps/desktop/src/product-brand.ts'
import { PRODUCT_UPSTREAM, PRODUCT_VERSION } from '../../apps/desktop/scripts/product-release.mjs'
import { releaseNotes } from './changelog.mjs'
import { PLUGIN_ARTIFACTS, pluginFeed, productRelease } from './plugin-release.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const yaml = createRequire(join(ROOT, 'apps', 'desktop', 'package.json'))('js-yaml')
const ARTIFACTS = join(ROOT, 'vora', '.build', 'artifacts')
const FEED_TAG = 'update-feed'
const { values } = parseArgs({ options: { repo: { type: 'string' }, 'dry-run': { type: 'boolean', default: false } } })
const feedMatch = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/$/u.exec(PRODUCT_UPDATE_FEED_URL)
if (feedMatch === null || feedMatch[2] !== FEED_TAG) throw new Error('publish: PRODUCT_UPDATE_FEED_URL must name a GitHub release download base')
const repo = values.repo ?? feedMatch[1]
const tag = `v${PRODUCT_VERSION}`
const gh = (...args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
const assetUrl = (file) => `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(file)}`

const release = productRelease()
if (!existsSync(PLUGIN_ARTIFACTS)) throw new Error(`publish: ${PLUGIN_ARTIFACTS} is missing; run package.mjs first`)
// A plugins-only release leaves the installers of older versions where they are, unpublished.
const targets = release.kind === 'plugins' ? [] : readdirSync(ARTIFACTS, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && entry.name !== 'plugins').map(entry => entry.name)
if (release.kind === 'installer' && targets.length === 0) throw new Error(`publish: ${ARTIFACTS} holds no packaged installer targets`)
const assets = readdirSync(PLUGIN_ARTIFACTS).map(file => join(PLUGIN_ARTIFACTS, file))
const feeds = new Map()
for (const target of targets) {
  for (const file of readdirSync(join(ARTIFACTS, target))) {
    const path = join(ARTIFACTS, target, file)
    if (!file.endsWith('.yml')) { assets.push(path); continue }
    const info = yaml.load(readFileSync(path, 'utf8'))
    if (info.version !== PRODUCT_VERSION) throw new Error(`publish: ${target}/${file} describes ${info.version}, not ${PRODUCT_VERSION}`)
    const files = info.files.map(entry => ({ ...entry, url: assetUrl(entry.url) }))
    const merged = feeds.get(file)
    feeds.set(file, merged === undefined
      ? { ...info, files, ...(info.path === undefined ? {} : { path: assetUrl(info.path) }) }
      : { ...merged, files: [...merged.files, ...files] })
  }
}
if (release.kind === 'installer' && feeds.size === 0) throw new Error('publish: no update channel files were packaged')

const feedDirectory = join(ROOT, 'vora', '.build', 'feed')
mkdirSync(feedDirectory, { recursive: true })
const feedFiles = [...feeds].map(([file, info]) => {
  const path = join(feedDirectory, file)
  writeFileSync(path, yaml.dump(info, { lineWidth: -1, noRefs: true }))
  return path
})
const pluginFeedPath = join(feedDirectory, 'plugins.json')
writeFileSync(pluginFeedPath, JSON.stringify(pluginFeed(PLUGIN_ARTIFACTS, assetUrl), null, 2) + '\n')
feedFiles.push(pluginFeedPath)

const previous = gh('release', 'list', '--repo', repo, '--limit', '100', '--exclude-drafts', '--json', 'tagName', '--jq', '.[].tagName')
  .split('\n').filter(name => /^v\d/u.test(name) && name !== tag)[0]
const generated = values['dry-run'] ? '' : JSON.parse(gh('api', `repos/${repo}/releases/generate-notes`, '-f', `tag_name=${tag}`,
  ...(previous === undefined ? [] : ['-f', `previous_tag_name=${previous}`]))).body
const notes = `${releaseNotes()}\n`
  + (release.kind === 'plugins'
    ? `插件更新：已安装 ${release.shell} 及以后版本的 Vora Agent 会自动下载，重启后生效；这一版没有新的安装包。\n\n`
    : `基于 DeepSeek Harness ${PRODUCT_UPSTREAM.tag}（commit ${PRODUCT_UPSTREAM.commit.slice(0, 7)}）。\n\n`
      + '安装包未签名：macOS 首次打开需在「系统设置 → 隐私与安全性」中允许；Windows 会出现 SmartScreen 提示。\n\n')
  + generated
const notesPath = join(feedDirectory, 'notes.md')
writeFileSync(notesPath, notes)

console.log(`publish: ${tag} (${release.kind}) to ${repo}\n  assets: ${assets.length}\n  feed: ${feedFiles.map(file => file.split('/').pop()).join(', ')}`)
if (values['dry-run']) process.exit(0)

const listReleases = () => JSON.parse(gh('api', `repos/${repo}/releases?per_page=100`))
const releases = () => listReleases().map(release => release.tag_name)
/**
 * Upload one file, retrying resets; --clobber replaces a partial upload left by an earlier attempt.
 * Versioned assets already uploaded at full size are skipped; feed files always replace the old ones.
 */
function upload(release, file, { resume }) {
  const name = file.split('/').pop()
  const existing = listReleases().find(entry => entry.tag_name === release)?.assets.find(asset => asset.name === name)
  if (resume && existing?.state === 'uploaded' && existing.size === statSync(file).size) return
  for (let attempt = 1; ; attempt++) {
    try { gh('release', 'upload', release, '--repo', repo, '--clobber', file); return }
    catch (error) {
      if (attempt === 4) throw error
      console.warn(`publish: retrying ${name} (attempt ${attempt} failed)`)
    }
  }
}

if (!releases().includes(tag)) {
  // The draft's tag is created on publication; pin it to the commit the artifacts were built from.
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()
  gh('release', 'create', tag, '--repo', repo, '--draft', '--prerelease', '--target', commit,
    '--title', `Vora Agent ${PRODUCT_VERSION}`, '--notes-file', notesPath)
}
for (const asset of assets) upload(tag, asset, { resume: true })
gh('release', 'edit', tag, '--repo', repo, '--draft=false', '--prerelease')
if (!releases().includes(FEED_TAG)) {
  gh('release', 'create', FEED_TAG, '--repo', repo, '--prerelease', '--title', 'Update feed',
    '--notes', '自动更新使用的渠道文件，由发布流程覆盖；请从版本 release 下载安装包。')
}
for (const file of feedFiles) upload(FEED_TAG, file, { resume: false })
console.log(`publish: ${tag} released; ${FEED_TAG} now serves ${PRODUCT_VERSION}`)
