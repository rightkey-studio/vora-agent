/** Discover newer upstream DSH rc/stable tags and classify whether changes affect Vora Host runtime. */
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import semver from 'semver'
import { DSH_REMOTE, UPSTREAM_TAG_PATTERN, engineHistory, engineRepository } from '../engine-source.mjs'
import { DEFAULT_LOCK_PATH, readRuntimeLock } from './lock.mjs'

const HOST_CLIENT_TRANSPORT_PREFIXES = [
  'packages/client/connection/',
  'packages/client/file-upload/',
]

const NON_HOST_PATH_PREFIXES = [
  'packages/client/',
  'apps/web/',
  'apps/desktop/',
  'packages/host/frontend-static/',
  'packages/host/directory-picker-browse/',
  'packages/host/directory-picker-auto/',
  'packages/extensions/cordis-client-runner/',
  'docs/',
  'website/',
  'snapshots/',
  'benchmarks/',
  'python/',
  '.github/',
  '.agents/',
]

const NON_HOST_EXACT_FILES = new Set([
  'README.md',
  'README.zh.md',
  'README.i18n.yaml',
  'CHANGELOG.md',
  'AGENTS.md',
  'CLAUDE.md',
  '.gitignore',
  '.editorconfig',
])

const SECURITY_SUBJECT_RE = /\b(security|cve-\d{4}-\d+|vuln(?:erability)?|xss|csrf|ssrf|rce|sandbox\s+escape|auth\s+bypass|privilege\s+escalation)\b/i

/**
 * Determine whether a repository-relative path is outside Vora Host runtime scope.
 * `packages/client/connection/` and `packages/client/file-upload/` are Host transport dependencies,
 * so they remain inside Host runtime scope.
 * @param {string} filePath POSIX-style repo-relative file path.
 * @returns {boolean} True when strictly outside Host runtime scope.
 */
export function isNonHostPath(filePath) {
  const normalized = filePath.replaceAll('\\', '/')
  if (HOST_CLIENT_TRANSPORT_PREFIXES.some(prefix => normalized.startsWith(prefix))) return false
  if (NON_HOST_EXACT_FILES.has(normalized)) return true
  if (NON_HOST_PATH_PREFIXES.some(prefix => normalized.startsWith(prefix))) return true
  if (/^packages\/[^/]+\/[^/]+\/(?:README(?:\.zh)?\.md|README\.i18n\.yaml|CHANGELOG\.md)$/.test(normalized)) return true
  return false
}

/**
 * Classify a list of changed file paths (and optional commit subjects) into M7 upgrade categories.
 * @param {string[]} files Repo-relative changed file paths.
 * @param {string[]} [commitSubjects] Optional commit subject lines between base and candidate.
 * @returns {{
 *   hostImpacting: boolean,
 *   primaryCategory: string,
 *   categories: string[],
 *   recommendation: 'skip'|'evaluate',
 *   reason: string,
 *   counts: {total: number, hostImpacting: number, nonHost: number},
 *   sampleHostFiles: string[],
 *   sampleNonHostFiles: string[],
 * }}
 */
export function classifyChangedFiles(files, commitSubjects = []) {
  const normalizedFiles = files.map(f => f.replaceAll('\\', '/')).filter(Boolean)
  const hostFiles = []
  const nonHostFiles = []
  const categories = new Set()

  for (const file of normalizedFiles) {
    if (isNonHostPath(file)) {
      nonHostFiles.push(file)
      continue
    }
    hostFiles.push(file)
    if (
      file.startsWith('packages/session/') ||
      file.startsWith('packages/core/session/') ||
      file.startsWith('packages/storage/')
    ) {
      categories.add('data-format')
    }
    if (
      file.startsWith('native/') ||
      file === 'pnpm-lock.yaml' ||
      /(?:node-pty|koffi|sharp|libreoffice-kit|ripgrep|node-addon-system)/.test(file)
    ) {
      categories.add('native-deps')
    }
    if (
      file.startsWith('packages/bundle/web-app/presets/') ||
      file === 'packages/bundle/web-app/cordis.patch.yml' ||
      file.startsWith('packages/bundle/base/') ||
      file.startsWith('packages/preset/')
    ) {
      categories.add('presets-config')
    }
    if (
      file.startsWith('packages/sandbox/') ||
      file.startsWith('packages/credentials/') ||
      file.startsWith('packages/guard/')
    ) {
      categories.add('security-fix')
    }
  }

  if (hostFiles.length > 0 && commitSubjects.some(subject => SECURITY_SUBJECT_RE.test(subject))) {
    categories.add('security-fix')
  }

  if (hostFiles.length === 0) {
    return {
      hostImpacting: false,
      primaryCategory: 'official-ui-only',
      categories: ['official-ui-only'],
      recommendation: 'skip',
      reason: normalizedFiles.length === 0
        ? 'No file differences between base and candidate.'
        : `All ${normalizedFiles.length} changed file(s) are outside Vora Host runtime scope (official UI, docs, snapshots, or non-Host apps).`,
      counts: {
        total: normalizedFiles.length,
        hostImpacting: 0,
        nonHost: nonHostFiles.length,
      },
      sampleHostFiles: [],
      sampleNonHostFiles: nonHostFiles.slice(0, 10),
    }
  }

  categories.add('host-runtime')
  const priority = ['security-fix', 'data-format', 'native-deps', 'presets-config', 'host-runtime']
  const ordered = priority.filter(cat => categories.has(cat))
  const primaryCategory = ordered[0]

  return {
    hostImpacting: true,
    primaryCategory,
    categories: ordered,
    recommendation: 'evaluate',
    reason: `${hostFiles.length} of ${normalizedFiles.length} changed file(s) affect Vora Host runtime (${ordered.join(', ')}).`,
    counts: {
      total: normalizedFiles.length,
      hostImpacting: hostFiles.length,
      nonHost: nonHostFiles.length,
    },
    sampleHostFiles: hostFiles.slice(0, 15),
    sampleNonHostFiles: nonHostFiles.slice(0, 10),
  }
}

/**
 * Filter and sort upstream candidate tags (`dsh-v*` rc/stable only, never alpha/beta)
 * that are strictly newer than `baseTag`.
 * @param {Array<{tag: string, commit: string}>} tags Candidate tag entries.
 * @param {string} baseTag Approved baseline tag (e.g. `dsh-v0.2.2-rc.5`).
 * @returns {Array<{tag: string, version: string, commit: string}>} Ascending semver list.
 */
export function filterNewerReleaseTags(tags, baseTag) {
  const baseVersion = semver.parse(baseTag.replace(/^dsh-v/, ''))
  if (!baseVersion) throw new Error(`Invalid base tag: ${baseTag}`)
  const filtered = []
  for (const entry of tags) {
    if (!UPSTREAM_TAG_PATTERN.test(entry.tag)) continue
    const version = semver.parse(entry.tag.replace(/^dsh-v/, ''))
    if (!version) continue
    if (semver.gt(version, baseVersion)) {
      filtered.push({ tag: entry.tag, version: version.version, commit: entry.commit })
    }
  }
  filtered.sort((a, b) => semver.compare(a.version, b.version))
  return filtered
}

function runGit(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 ** 2 })
}

function hasLocalCommit(commit, cwd) {
  try {
    execFileSync('git', ['cat-file', '-e', `${commit}^{commit}`], { cwd, stdio: 'ignore' })
    return true
  } catch (error) {
    // Missing local git object means the tag has not been fetched yet.
    void error
    return false
  }
}

/**
 * List the `dsh-v*` tags already downloaded and their peeled commit SHAs.
 * @param {string} [repository] Git repository to read; the local DSH source by default.
 * @returns {Array<{tag: string, commit: string}>}
 */
export function listLocalTags(repository = engineRepository()) {
  const out = runGit(['tag', '-l', 'dsh-v*'], repository)
  const tags = out.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const results = []
  for (const tag of tags) {
    if (!UPSTREAM_TAG_PATTERN.test(tag)) continue
    const commit = runGit(['rev-parse', `${tag}^{commit}`], repository).trim()
    results.push({ tag, commit })
  }
  return results
}

/**
 * List remote `dsh-v*` tags via `git ls-remote`, resolving annotated tag peelings (`^{}`).
 * @param {string} [remote] Repository URL.
 * @returns {Array<{tag: string, commit: string}>}
 */
export function listRemoteTags(remote = DSH_REMOTE) {
  const out = runGit(['ls-remote', '--tags', remote, 'refs/tags/dsh-v*'])
  const direct = new Map()
  const peeled = new Map()
  for (const line of out.split(/\r?\n/)) {
    if (!line.trim()) continue
    const [sha, ref] = line.trim().split(/\s+/)
    if (!sha || !ref || !ref.startsWith('refs/tags/')) continue
    const rawName = ref.slice('refs/tags/'.length)
    if (rawName.endsWith('^{}')) {
      const tag = rawName.slice(0, -3)
      if (UPSTREAM_TAG_PATTERN.test(tag)) peeled.set(tag, sha)
    } else if (UPSTREAM_TAG_PATTERN.test(rawName)) {
      direct.set(rawName, sha)
    }
  }
  const results = []
  for (const [tag, sha] of direct) {
    results.push({ tag, commit: peeled.get(tag) ?? sha })
  }
  return results
}

/**
 * Classify a DSH commit or tag against a base commit.
 * @param {string} baseCommit Base commit SHA.
 * @param {string} candidateRef Candidate commit SHA or tag.
 * @param {string} [repository] Git repository with both and the history between them; downloaded by default.
 */
export function classifyGitDiff(baseCommit, candidateRef, repository) {
  const source = repository ?? engineRepository(baseCommit, candidateRef)
  const history = repository ?? engineHistory(baseCommit, candidateRef)
  const resolvedCandidate = runGit(['rev-parse', `${candidateRef}^{commit}`], source).trim()
  const filesOut = runGit(['diff', '--no-renames', '--name-only', `${baseCommit}..${resolvedCandidate}`], source)
  const files = filesOut.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const subjectsOut = runGit(['log', '--format=%s', `${baseCommit}..${resolvedCandidate}`], history)
  const subjects = subjectsOut.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  return {
    commit: resolvedCandidate,
    ...classifyChangedFiles(files, subjects),
  }
}

/**
 * Discover newer upstream candidates and classify each one.
 * @param {object} [options]
 * @param {string} [options.repository] Git repository with DSH commits and history; downloaded by default.
 * @param {string} [options.lockPath]
 * @param {string} [options.baseTag]
 * @param {string} [options.baseCommit]
 * @param {boolean} [options.local]
 * @param {string} [options.remote]
 * @param {string} [options.candidate] Classify this tag or commit only, downloading it when needed.
 * @returns {object} Structured discovery report.
 */
export function discoverCandidates({
  repository,
  lockPath = DEFAULT_LOCK_PATH,
  baseTag,
  baseCommit,
  local = false,
  remote = DSH_REMOTE,
  candidate,
} = {}) {
  let resolvedBaseTag = baseTag
  let resolvedBaseCommit = baseCommit
  if (!resolvedBaseTag || !resolvedBaseCommit) {
    const lock = readRuntimeLock(lockPath)
    resolvedBaseTag = resolvedBaseTag ?? lock.upstream.tag
    resolvedBaseCommit = resolvedBaseCommit ?? lock.upstream.commit
  }

  if (candidate) {
    const diff = classifyGitDiff(resolvedBaseCommit, candidate, repository)
    const entry = {
      tag: candidate,
      version: UPSTREAM_TAG_PATTERN.test(candidate) ? candidate.replace(/^dsh-v/, '') : null,
      commit: diff.commit,
      fetched: true,
      hostImpacting: diff.hostImpacting,
      primaryCategory: diff.primaryCategory,
      categories: diff.categories,
      recommendation: diff.recommendation,
      reason: diff.reason,
      counts: diff.counts,
      sampleHostFiles: diff.sampleHostFiles,
      sampleNonHostFiles: diff.sampleNonHostFiles,
    }
    return {
      schemaVersion: 1,
      source: 'explicit',
      base: { tag: resolvedBaseTag, commit: resolvedBaseCommit },
      candidates: [entry],
      latest: entry,
    }
  }

  let source = local ? 'local' : `remote:${remote}`
  let rawTags
  if (local) {
    rawTags = listLocalTags(repository)
  } else {
    try {
      rawTags = listRemoteTags(remote)
    } catch (error) {
      // Fallback to local tags when remote is unreachable (e.g. offline/sandboxed).
      void error
      source = 'local-fallback'
      rawTags = listLocalTags(repository)
    }
  }

  const newer = filterNewerReleaseTags(rawTags, resolvedBaseTag)
  const candidates = newer.map(entry => {
    const fetched = hasLocalCommit(entry.commit, repository ?? engineRepository())
    if (!fetched) {
      return {
        ...entry,
        fetched: false,
        hostImpacting: null,
        primaryCategory: 'unfetched',
        categories: [],
        recommendation: 'fetch-required',
        reason: `Candidate commit ${entry.commit} is not downloaded; run discover.mjs --candidate ${entry.tag} to classify it.`,
        counts: null,
        sampleHostFiles: [],
        sampleNonHostFiles: [],
      }
    }
    const diff = classifyGitDiff(resolvedBaseCommit, entry.commit, repository)
    return {
      ...entry,
      fetched: true,
      hostImpacting: diff.hostImpacting,
      primaryCategory: diff.primaryCategory,
      categories: diff.categories,
      recommendation: diff.recommendation,
      reason: diff.reason,
      counts: diff.counts,
      sampleHostFiles: diff.sampleHostFiles,
      sampleNonHostFiles: diff.sampleNonHostFiles,
    }
  })

  return {
    schemaVersion: 1,
    source,
    base: { tag: resolvedBaseTag, commit: resolvedBaseCommit },
    candidates,
    latest: candidates.at(-1) ?? null,
  }
}

function writeGitHubOutput(outputPath, report) {
  const latest = report.latest
  const lines = [
    `has_candidates=${report.candidates.length > 0}`,
    `candidate_count=${report.candidates.length}`,
    `base_tag=${report.base.tag}`,
    `base_commit=${report.base.commit}`,
    `latest_tag=${latest?.tag ?? ''}`,
    `latest_commit=${latest?.commit ?? ''}`,
    `latest_category=${latest?.primaryCategory ?? ''}`,
    `latest_recommendation=${latest?.recommendation ?? ''}`,
  ]
  appendFileSync(outputPath, lines.join('\n') + '\n', 'utf8')
}

function parseArgs(argv) {
  const opts = {
    local: false,
    remote: DSH_REMOTE,
    json: false,
    githubOutput: null,
    lockPath: DEFAULT_LOCK_PATH,
    repository: undefined,
    baseTag: undefined,
    baseCommit: undefined,
    candidate: undefined,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--local') opts.local = true
    else if (arg === '--remote') opts.remote = argv[++i]
    else if (arg === '--json') opts.json = true
    else if (arg === '--github-output') {
      const next = argv[i + 1]
      if (next && !next.startsWith('--')) opts.githubOutput = resolve(argv[++i])
      else opts.githubOutput = process.env.GITHUB_OUTPUT || null
    }
    else if (arg === '--lock') opts.lockPath = resolve(argv[++i])
    else if (arg === '--repo') opts.repository = resolve(argv[++i])
    else if (arg === '--base-tag') opts.baseTag = argv[++i]
    else if (arg === '--base-commit') opts.baseCommit = argv[++i]
    else if (arg === '--candidate') opts.candidate = argv[++i]
    else throw new Error(`Unknown argument: ${arg}`)
  }
  return opts
}

if (import.meta.main) {
  const opts = parseArgs(process.argv.slice(2))
  const report = discoverCandidates(opts)
  if (opts.githubOutput) writeGitHubOutput(opts.githubOutput, report)
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    console.log(`Base: ${report.base.tag} (${report.base.commit.slice(0, 12)}) [source=${report.source}]`)
    if (report.candidates.length === 0) {
      console.log('No newer rc/stable DSH candidates found.')
    } else {
      for (const c of report.candidates) {
        console.log(`- ${c.tag} (${c.commit.slice(0, 12)}): recommendation=${c.recommendation} category=${c.primaryCategory} — ${c.reason}`)
      }
    }
  }
}
