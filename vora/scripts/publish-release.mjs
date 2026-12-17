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
 * - stage: uploads artifact directories (a target such as mac-arm64, or plugins) to the draft. Each file is
 *   uploaded on its own with retries (large uploads to GitHub can be reset mid-way); a file already there at
 *   its full size is skipped and a partial one replaced, so a failed stage is rerun as it is. A target's
 *   update channel files are uploaded under `<target>.<file>` for finish to merge.
 * - finish: reads the staged channel files and plugin tarballs back from the draft, checks that every file
 *   they name was uploaded at its full size, and then
 *   1. rewrites the channel files so each entry points at the release's assets by absolute URL and merges
 *      the two macOS architectures into one nightly-mac.yml (electron-updater picks the file whose name
 *      matches the running architecture);
 *   2. writes plugins.json, the plugin set's feed (vora/docs/dsh-plugin/updates.md);
 *   3. sets the notes (the version's changelog entry first), removes the staged channel files and
 *      publishes the draft as a pre-release;
 *   4. uploads the channel files and plugins.json to the rolling `update-feed` release that
 *      PRODUCT_UPDATE_FEED_URL names.
 * A plugins-only release (release.json `installers` false) stages the tarballs alone; the installer
 * channel files keep naming the installer it runs on.
 * Requires the gh CLI authenticated with contents: write.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { PRODUCT_UPDATE_FEED_URL } from '../independent/brand.mjs'
import releaseManifest from '../release.json' with { type: 'json' }
import { releaseNotes } from './changelog.mjs'
import { pluginFeed, productRelease } from './plugin-release.mjs'

const PRODUCT_VERSION = releaseManifest.version
const PRODUCT_UPSTREAM = releaseManifest.upstream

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
const CHANNEL = /^(?<target>[^.]+)\.(?<file>[^/]+\.yml)$/u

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

function openDraft() {
  if (listReleases().some(entry => entry.tag_name === tag)) { draftRelease(); return }
  // The draft's tag is created on publication; pin it to the commit the artifacts are built from.
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()
  gh('release', 'create', tag, '--repo', repo, '--draft', '--prerelease', '--target', commit,
    '--title', `Vora Agent ${PRODUCT_VERSION}`, '--notes', '发布中。')
}

function stage(names) {
  if (names.length === 0) throw new Error('publish: stage needs the artifact directories to upload, such as mac-arm64 or plugins')
  draftRelease()
  const channels = join(ROOT, 'vora', '.build', 'staged-channels')
  rmSync(channels, { recursive: true, force: true })
  mkdirSync(channels, { recursive: true })
  for (const name of names) {
    const directory = join(ARTIFACTS, name)
    if (!existsSync(directory)) throw new Error(`publish: ${directory} is missing; run package.mjs ${name} first`)
    for (const file of readdirSync(directory)) {
      const path = join(directory, file)
      if (!file.endsWith('.yml')) { upload(tag, path, { resume: true }); continue }
      const staged = join(channels, `${name}.${file}`)
      writeFileSync(staged, readFileSync(path))
      upload(tag, staged, { resume: false })
    }
  }
}

function finish() {
  const yaml = createRequire(join(ROOT, 'vora', 'package.json'))('js-yaml')
  const release = productRelease()
  const draft = draftRelease()
  const uploaded = new Map(draft.assets.filter(asset => asset.state === 'uploaded').map(asset => [asset.name, asset.size]))
  const work = join(ROOT, 'vora', '.build', 'release')
  rmSync(work, { recursive: true, force: true })
  const plugins = join(work, 'plugins')
  mkdirSync(plugins, { recursive: true })
  const download = (pattern, directory) => gh('release', 'download', tag, '--repo', repo, '--pattern', pattern, '--dir', directory, '--clobber')
  if (![...uploaded.keys()].some(name => name.endsWith('.tgz'))) throw new Error(`publish: the draft of ${tag} holds no plugin tarballs; stage plugins first`)
  download('*.tgz', plugins)
  const staged = draft.assets.map(asset => asset.name).filter(name => CHANNEL.test(name))
  if (release.kind === 'installer' && staged.length === 0) throw new Error(`publish: the draft of ${tag} holds no update channel files; stage the installer targets first`)
  if (release.kind === 'plugins' && staged.length > 0) throw new Error(`publish: ${tag} is a plugins-only release, but installer channel files were staged: ${staged.join(', ')}`)
  const channels = join(work, 'channels')
  mkdirSync(channels, { recursive: true })
  for (const name of staged) download(name, channels)

  const feeds = new Map()
  for (const name of staged) {
    const { target, file } = CHANNEL.exec(name).groups
    const info = yaml.load(readFileSync(join(channels, name), 'utf8'))
    if (info.version !== PRODUCT_VERSION) throw new Error(`publish: ${target}/${file} describes ${info.version}, not ${PRODUCT_VERSION}`)
    for (const entry of info.files) {
      if (uploaded.get(entry.url) !== entry.size) throw new Error(`publish: ${target}/${file} names ${entry.url}, which the draft does not hold at ${entry.size} bytes`)
    }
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
  const pluginFeedPath = join(feedDirectory, 'plugins.json')
  writeFileSync(pluginFeedPath, JSON.stringify(pluginFeed(plugins, assetUrl), null, 2) + '\n')
  feedFiles.push(pluginFeedPath)

  const previous = gh('release', 'list', '--repo', repo, '--limit', '100', '--exclude-drafts', '--json', 'tagName', '--jq', '.[].tagName')
    .split('\n').filter(name => /^v\d/u.test(name) && name !== tag)[0]
  const generated = values['dry-run'] ? '' : JSON.parse(gh('api', `repos/${repo}/releases/generate-notes`, '-f', `tag_name=${tag}`,
    ...(previous === undefined ? [] : ['-f', `previous_tag_name=${previous}`]))).body
  const notes = `${releaseNotes()}\n`
    + (release.kind === 'plugins'
      ? `插件更新：已安装 ${release.shell} 及以后版本的 Vora Agent 会自动下载，重启后生效；这一版没有新的安装包。\n\n`
      : `基于 DeepSeek Harness ${PRODUCT_UPSTREAM.tag}（commit ${PRODUCT_UPSTREAM.commit.slice(0, 7)}）。\n\n`
        + (release.shell === release.version ? ''
          : `已安装 ${release.shell} 及以后版本的 Vora Agent 会自动下载插件更新，重启后生效，不必重装安装包。\n\n`)
        + '安装包未签名：macOS 首次打开需在「系统设置 → 隐私与安全性」中允许；Windows 会出现 SmartScreen 提示。\n\n')
    + generated
  const notesPath = join(work, 'notes.md')
  writeFileSync(notesPath, notes)

  const published = draft.assets.length - staged.length
  console.log(`publish: ${tag} (${release.kind}) to ${repo}\n  assets: ${published}\n  feed: ${feedFiles.map(file => basename(file)).join(', ')}`)
  if (values['dry-run']) return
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
