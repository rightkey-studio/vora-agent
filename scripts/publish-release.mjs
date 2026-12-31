#!/usr/bin/env node
/**
 * Publish a Vora Agent release from vora/.build/artifacts/ and advance the update feed.
 *
 * Usage: node vora/scripts/publish-release.mjs <draft | stage <directory…> | finish> [--repo owner/name] [--dry-run]
 *
 * The packaged files go straight from the machine that built them to a draft release; CI never carries
 * them between jobs as workflow artifacts, whose storage quota a single installer already fills.
 * - draft: opens the draft release v<version>. Run it once, before any stage: drafts are not unique by tag,
 *   so parallel jobs that each created one would publish into different drafts.
 * - stage: uploads installer target directories (such as mac-arm64) to the draft. Each file is uploaded on its
 *   own with retries (large uploads to GitHub can be reset mid-way); a file already there at its full size is
 *   skipped and a partial one replaced, so a failed stage is rerun as it is. A target's feed files (its update
 *   manifest and legacy channel files) are uploaded under `<target>.<file>` for finish to rewrite.
 * - finish: reads the staged feed files back from the draft, checks that every file they name was uploaded at
 *   its full size, and then
 *   1. rewrites each update manifest (manifest-<platform>-<arch>.json, read by apps/desktop/updater.mjs) so its
 *      files point at the release's assets by absolute URL, stamps the release moment, adds the latest changelog
 *      entries and the version's highlight clip for the update card, and signs it;
 *   2. rewrites the legacy channel files the same way and merges the two macOS architectures into one
 *      nightly-mac.yml: copies at 0.1.8 and earlier find new versions only through electron-updater;
 *   3. sets the notes (the version's changelog entry first), removes the staged feed files and publishes the
 *      draft as a pre-release;
 *   4. uploads the feed files to the rolling `update-feed` release that PRODUCT_UPDATE_FEED_URL names.
 * Requires the gh CLI authenticated with contents: write, and VORA_UPDATE_SIGNING_KEY (scripts/update-signing-key.mjs)
 * for draft and finish.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { PRODUCT_UPDATE_FEED_URL, PRODUCT_UPDATE_PUBLIC_KEY } from '../independent/brand.mjs'
import { parseUpdateManifest, signUpdateManifest, verifyUpdateManifest } from '../apps/desktop/update-manifest.mjs'
import { releaseChanges, releaseMedia, releaseNotes } from './changelog.mjs'
import { checkedRelease } from './release-rules.mjs'

const release = checkedRelease()
const PRODUCT_VERSION = release.version

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const ARTIFACTS = join(ROOT, 'vora', '.build', 'artifacts')
const FEED_TAG = 'update-feed'
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { repo: { type: 'string' }, 'dry-run': { type: 'boolean', default: false } },
})
const [command, ...directories] = positionals
const feedMatch = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/$/u.exec(PRODUCT_UPDATE_FEED_URL)
if (feedMatch === null || feedMatch[2] !== FEED_TAG) throw new Error('publish: PRODUCT_UPDATE_FEED_URL must name a GitHub release download base')
const repo = values.repo ?? feedMatch[1]
const tag = `v${PRODUCT_VERSION}`
const gh = (...args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
const assetUrl = (file) => `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(file)}`
const FEED_FILE = /^(?<target>[^.]+)\.(?<file>nightly(?:-mac)?\.yml|manifest-[a-z0-9]+-[a-z0-9]+\.json)$/u

const listReleases = () => JSON.parse(gh('api', `repos/${repo}/releases?per_page=100`))
/** The one draft of this version; finish and stage refuse to guess between several. */
function draftRelease() {
  const matching = listReleases().filter(entry => entry.tag_name === tag)
  if (matching.some(entry => !entry.draft)) throw new Error(`publish: ${tag} is already published; a published version is never reused`)
  if (matching.length !== 1) throw new Error(`publish: expected one draft of ${tag}, found ${matching.length}; run draft first, or delete the extra drafts`)
  return matching[0]
}

/**
 * Upload one file, retrying resets; --clobber replaces a partial upload left by an earlier attempt.
 * With `resume`, a file already uploaded at full size is skipped; feed files always replace the old ones.
 */
function upload(release, file, { resume }) {
  const name = basename(file)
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

/** Sign a manifest for the feed and check it as an installed copy will. */
function signed(manifest) {
  const key = process.env.VORA_UPDATE_SIGNING_KEY
  if (!key) throw new Error('publish: VORA_UPDATE_SIGNING_KEY is not set; installed copies refuse an unsigned update manifest')
  const text = JSON.stringify(signUpdateManifest(manifest, key), null, 2) + '\n'
  verifyUpdateManifest(text, PRODUCT_UPDATE_PUBLIC_KEY)
  return text
}

function openDraft() {
  // A missing or wrong key must stop the release here, not after every target has been packaged.
  signed({ version: PRODUCT_VERSION })
  if (listReleases().some(entry => entry.tag_name === tag)) { draftRelease(); return }
  // The draft's tag is created on publication; pin it to the commit the artifacts are built from.
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()
  gh('release', 'create', tag, '--repo', repo, '--draft', '--prerelease', '--target', commit,
    '--title', `Vora Agent ${PRODUCT_VERSION}`, '--notes', '发布中。')
}

function stage(names) {
  if (names.length === 0) throw new Error('publish: stage needs the installer target directories to upload, such as mac-arm64')
  draftRelease()
  const channels = join(ROOT, 'vora', '.build', 'staged-channels')
  rmSync(channels, { recursive: true, force: true })
  mkdirSync(channels, { recursive: true })
  for (const name of names) {
    const directory = join(ARTIFACTS, name)
    if (!existsSync(directory)) throw new Error(`publish: ${directory} is missing; run package.mjs ${name} first`)
    for (const file of readdirSync(directory)) {
      const path = join(directory, file)
      if (!FEED_FILE.test(`${name}.${file}`)) { upload(tag, path, { resume: true }); continue }
      const staged = join(channels, `${name}.${file}`)
      writeFileSync(staged, readFileSync(path))
      upload(tag, staged, { resume: false })
    }
  }
}

function finish() {
  const yaml = createRequire(join(ROOT, 'vora', 'package.json'))('js-yaml')
  const draft = draftRelease()
  const uploaded = new Map(draft.assets.filter(asset => asset.state === 'uploaded').map(asset => [asset.name, asset.size]))
  const work = join(ROOT, 'vora', '.build', 'release')
  rmSync(work, { recursive: true, force: true })
  const download = (pattern, directory) => gh('release', 'download', tag, '--repo', repo, '--pattern', pattern, '--dir', directory, '--clobber')
  const staged = draft.assets.map(asset => asset.name).filter(name => FEED_FILE.test(name))
  const targets = new Set(staged.map(name => FEED_FILE.exec(name).groups.target))
  if (targets.size === 0) throw new Error(`publish: the draft of ${tag} holds no update feed files; stage the installer targets first`)
  for (const target of targets) {
    const kinds = staged.filter(name => name.startsWith(`${target}.`)).map(name => FEED_FILE.exec(name).groups.file)
    if (!kinds.some(file => file.endsWith('.json')) || !kinds.some(file => file.endsWith('.yml'))) {
      throw new Error(`publish: ${target} staged ${kinds.join(', ')}; it needs its update manifest and its channel file`)
    }
  }
  const channels = join(work, 'channels')
  mkdirSync(channels, { recursive: true })
  for (const name of staged) download(name, channels)
  const held = (source, file, size) => {
    if (uploaded.get(file) !== size) throw new Error(`publish: ${source} names ${file}, which the draft does not hold at ${size} bytes`)
  }

  const clip = releaseMedia()
  const highlight = clip && join(work, `highlight-${PRODUCT_VERSION}.${clip.extension}`)
  if (clip) copyFileSync(clip.path, highlight)
  const shown = {
    changes: releaseChanges(),
    ...(clip && { media: { url: assetUrl(basename(highlight)), type: clip.type, size: clip.size,
      sha256: createHash('sha256').update(readFileSync(highlight)).digest('hex') } }),
  }
  const releasedAt = new Date().toISOString()
  const manifests = new Map()
  const feeds = new Map()
  for (const name of staged) {
    const { target, file } = FEED_FILE.exec(name).groups
    const text = readFileSync(join(channels, name), 'utf8')
    if (file.endsWith('.json')) {
      const manifest = parseUpdateManifest(text)
      if (manifest.version !== PRODUCT_VERSION) throw new Error(`publish: ${target}/${file} describes ${manifest.version}, not ${PRODUCT_VERSION}`)
      if (manifest.minimumVersion !== release.minimumVersion) throw new Error(`publish: ${target}/${file} sets minimumVersion ${manifest.minimumVersion}, not release.json's ${release.minimumVersion}`)
      if (manifests.has(file)) throw new Error(`publish: two targets staged ${file}`)
      const absolute = entry => { held(`${target}/${file}`, entry.url, entry.size); return { ...entry, url: assetUrl(entry.url) } }
      const { version, minimumVersion } = manifest
      manifests.set(file, { version, minimumVersion, releasedAt, package: absolute(manifest.package), installer: absolute(manifest.installer), ...shown })
      continue
    }
    const info = yaml.load(text)
    if (info.version !== PRODUCT_VERSION) throw new Error(`publish: ${target}/${file} describes ${info.version}, not ${PRODUCT_VERSION}`)
    for (const entry of info.files) held(`${target}/${file}`, entry.url, entry.size)
    const files = info.files.map(entry => ({ ...entry, url: assetUrl(entry.url) }))
    const merged = feeds.get(file)
    feeds.set(file, merged === undefined
      ? { ...info, files, ...(info.path === undefined ? {} : { path: assetUrl(info.path) }) }
      : { ...merged, files: [...merged.files, ...files] })
  }
  const feedDirectory = join(work, 'feed')
  mkdirSync(feedDirectory, { recursive: true })
  const feedFiles = [...feeds].map(([file, info]) => {
    const path = join(feedDirectory, file)
    writeFileSync(path, yaml.dump(info, { lineWidth: -1, noRefs: true }))
    return path
  })
  for (const [file, manifest] of manifests) {
    const text = signed(manifest)
    parseUpdateManifest(text)
    const path = join(feedDirectory, file)
    writeFileSync(path, text)
    feedFiles.push(path)
  }

  const previous = gh('release', 'list', '--repo', repo, '--limit', '100', '--exclude-drafts', '--json', 'tagName', '--jq', '.[].tagName')
    .split('\n').filter(name => /^v\d/u.test(name) && name !== tag)[0]
  const generated = values['dry-run'] ? '' : JSON.parse(gh('api', `repos/${repo}/releases/generate-notes`, '-f', `tag_name=${tag}`,
    ...(previous === undefined ? [] : ['-f', `previous_tag_name=${previous}`]))).body
  const notes = `${releaseNotes()}\n`
    + `基于 DeepSeek Harness ${release.upstream.tag}（commit ${release.upstream.commit.slice(0, 7)}）。\n\n`
    + (release.minimumVersionReason === undefined ? ''
      : `${release.minimumVersion} 以前的版本已停止支持，打开后会先更新：${release.minimumVersionReason}\n\n`)
    + (draft.assets.some(asset => asset.name.endsWith('-unsigned.dmg')) ? 'macOS 安装包未签名，首次打开需在「系统设置 → 隐私与安全性」中允许。' : '')
    + (targets.has('win-x64') ? 'Windows 安装包未签名，会出现 SmartScreen 提示。\n\n' : '这一版没有 Windows 安装包。\n\n')
    + generated
  const notesPath = join(work, 'notes.md')
  writeFileSync(notesPath, notes)

  const published = draft.assets.length - staged.length
  console.log(`publish: ${tag} (minimumVersion ${release.minimumVersion}) to ${repo}\n  assets: ${published}\n  feed: ${feedFiles.map(file => basename(file)).join(', ')}`)
  if (values['dry-run']) return
  if (highlight) upload(tag, highlight, { resume: true })
  for (const name of staged) gh('release', 'delete-asset', tag, name, '--repo', repo, '--yes')
  gh('release', 'edit', tag, '--repo', repo, '--notes-file', notesPath, '--draft=false', '--prerelease')
  if (!listReleases().some(entry => entry.tag_name === FEED_TAG)) {
    gh('release', 'create', FEED_TAG, '--repo', repo, '--prerelease', '--title', 'Update feed',
      '--notes', '自动更新使用的渠道文件，由发布流程覆盖；请从版本 release 下载安装包。')
  }
  for (const file of feedFiles) upload(FEED_TAG, file, { resume: false })
  console.log(`publish: ${tag} released; ${FEED_TAG} now serves ${PRODUCT_VERSION}`)
}

if (command === 'draft') openDraft()
else if (command === 'stage') stage(directories)
else if (command === 'finish') finish()
else throw new Error('publish: usage: publish-release.mjs <draft | stage <directory…> | finish> [--repo owner/name] [--dry-run]')
