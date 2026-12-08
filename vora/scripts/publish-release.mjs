#!/usr/bin/env node
/**
 * Publish vora/.build/artifacts/<target>/ as a GitHub pre-release and advance the update feed.
 *
 * Usage: node vora/scripts/publish-release.mjs [--repo owner/name] [--dry-run]
 *
 * 1. Creates release v<version> (pre-release) with every installer, update archive and blockmap.
 *    The notes are GitHub's PR-based notes since the previous tag, headed by the upstream base.
 * 2. Rewrites the channel files so each entry points at that release's assets by absolute URL,
 *    merges the two macOS architectures into one nightly-mac.yml (electron-updater picks the
 *    file whose name matches the running architecture), and uploads them to the rolling
 *    `update-feed` release that PRODUCT_UPDATE_FEED_URL names.
 * Requires the gh CLI authenticated with contents: write.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { PRODUCT_UPDATE_FEED_URL } from '../../apps/desktop/src/product-brand.ts'
import { PRODUCT_UPSTREAM, PRODUCT_VERSION } from '../../apps/desktop/scripts/product-release.mjs'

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

const targets = existsSync(ARTIFACTS) ? readdirSync(ARTIFACTS) : []
if (targets.length === 0) throw new Error(`publish: ${ARTIFACTS} holds no packaged targets`)
const assets = []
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
if (feeds.size === 0) throw new Error('publish: no update channel files were packaged')

const feedDirectory = join(ROOT, 'vora', '.build', 'feed')
mkdirSync(feedDirectory, { recursive: true })
const feedFiles = [...feeds].map(([file, info]) => {
  const path = join(feedDirectory, file)
  writeFileSync(path, yaml.dump(info, { lineWidth: -1, noRefs: true }))
  return path
})

const previous = gh('release', 'list', '--repo', repo, '--limit', '100', '--json', 'tagName', '--jq', '.[].tagName')
  .split('\n').filter(name => /^v\d/u.test(name) && name !== tag)[0]
const generated = values['dry-run'] ? '' : JSON.parse(gh('api', `repos/${repo}/releases/generate-notes`, '-f', `tag_name=${tag}`,
  ...(previous === undefined ? [] : ['-f', `previous_tag_name=${previous}`]))).body
const notes = `基于 DeepSeek Harness ${PRODUCT_UPSTREAM.tag}（commit ${PRODUCT_UPSTREAM.commit.slice(0, 7)}）。\n\n`
  + '安装包未签名：macOS 首次打开需在「系统设置 → 隐私与安全性」中允许；Windows 会出现 SmartScreen 提示。\n\n'
  + generated
const notesPath = join(feedDirectory, 'notes.md')
writeFileSync(notesPath, notes)

console.log(`publish: ${tag} to ${repo}\n  assets: ${assets.length}\n  feed: ${feedFiles.map(file => file.split('/').pop()).join(', ')}`)
if (values['dry-run']) process.exit(0)

gh('release', 'create', tag, '--repo', repo, '--prerelease', '--title', `Vora Agent ${PRODUCT_VERSION}`, '--notes-file', notesPath, ...assets)
const feedExists = gh('release', 'list', '--repo', repo, '--limit', '100', '--json', 'tagName', '--jq', '.[].tagName').split('\n').includes(FEED_TAG)
if (!feedExists) {
  gh('release', 'create', FEED_TAG, '--repo', repo, '--prerelease', '--title', 'Update feed',
    '--notes', '自动更新使用的渠道文件，由发布流程覆盖；请从版本 release 下载安装包。')
}
gh('release', 'upload', FEED_TAG, '--repo', repo, '--clobber', ...feedFiles)
console.log(`publish: ${tag} released; ${FEED_TAG} now serves ${PRODUCT_VERSION}`)
