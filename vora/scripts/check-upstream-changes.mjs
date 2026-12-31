#!/usr/bin/env node
/**
 * Keep vora/UPSTREAM_CHANGES.md, the VORA-PATCH markers, and the real diff against
 * the upstream base in agreement. Fails when:
 * - a marker names an id the registry lacks, or a registered id has no marker and no listed file;
 * - a file outside the Vora-owned paths differs from the upstream tag but no registry row lists it.
 * `--staged` looks at what is about to be committed; without it, at the working tree.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const STAGED = process.argv.includes('--staged')
const OWNED = [/^vora\//u, /^AGENTS\.md$/u, /^lefthook\.yml$/u, /^\.github\/(README|README\.en|CONTRIBUTING|CONTRIBUTING\.en|AGENTS|pull_request_template)\.md$/u,
  /^\.github\/ISSUE_TEMPLATE\//u, /^\.github\/workflows\/vora-[^/]+\.yml$/u, /^\.github\/release\.yml$/u]
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

const { upstream } = JSON.parse(readFileSync(join(ROOT, 'vora', 'release.json'), 'utf8'))
const registry = readFileSync(join(ROOT, 'vora', 'UPSTREAM_CHANGES.md'), 'utf8')
const rows = new Map()
for (const line of registry.split('\n')) {
  const cells = line.split('|').map(cell => cell.trim())
  if (cells.length < 4 || cells[1] === 'id' || !/^[a-z][a-z0-9-]*$/u.test(cells[1])) continue
  rows.set(cells[1], cells[2])
}

const listed = (path) => {
  const base = path.split('/').pop()
  return [...rows.values()].some(files => files.includes(`\`${path}\``)
    || (files.includes(`\`${base}\``) && files.includes(path.slice(0, path.lastIndexOf('/'))))
    || files.split('`').some(entry => entry.endsWith('/*.png') && path.startsWith(entry.slice(0, -'*.png'.length)) && path.endsWith('.png')))
}

const problems = []
const changed = git('diff', ...STAGED ? ['--cached'] : [], '--name-only', '--no-renames', upstream.commit, '--', '.').split('\n').filter(Boolean)
  .concat(STAGED ? [] : git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean))
const markers = new Map()
for (const path of new Set(changed)) {
  if (OWNED.some(pattern => pattern.test(path))) continue
  if (!listed(path)) problems.push(`${path}: changed from ${upstream.tag} but not listed in vora/UPSTREAM_CHANGES.md`)
  let text
  try { text = readFileSync(join(ROOT, path), 'utf8') } catch { continue }
  for (const match of text.matchAll(/VORA-PATCH\(([a-z0-9-]+)\)/gu)) {
    if (!rows.has(match[1])) problems.push(`${path}: marker VORA-PATCH(${match[1]}) is not registered`)
    markers.set(match[1], [...markers.get(match[1]) ?? [], path])
  }
}
for (const [id, files] of rows) {
  if (!markers.has(id) && !files.includes('（无标记）')) problems.push(`registry ${id}: no VORA-PATCH(${id}) marker remains`)
}

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`upstream changes: ${rows.size} registered ids cover every change from ${upstream.tag}`)
