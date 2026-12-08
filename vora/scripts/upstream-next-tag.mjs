#!/usr/bin/env node
/**
 * Print `tag=` and `commit=` (GitHub output format) for the DeepSeek Harness tag the next
 * upstream sync should merge, or `tag=` alone when vora/release.json is already current.
 *
 * Usage: node vora/scripts/upstream-next-tag.mjs [requested-tag]
 * Only rc and stable `dsh-v*` tags qualify; alpha and beta tags never do.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const UPSTREAM = 'https://github.com/deepseek-ai/deepseek-harness.git'
const TAG = /^dsh-v(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/u

/** Order tags as semver does: a stable release ranks above its release candidates. */
function rank(tag) {
  const match = TAG.exec(tag)
  if (match === null) return undefined
  const [, major, minor, patch, rc] = match
  return [Number(major), Number(minor), Number(patch), rc === undefined ? Infinity : Number(rc)]
}
function compare(left, right) {
  for (let index = 0; index < left.length; index++) {
    if (left[index] !== right[index]) return left[index] < right[index] ? -1 : 1
  }
  return 0
}

const current = JSON.parse(readFileSync(join(ROOT, 'vora', 'release.json'), 'utf8')).upstream.tag
const remote = execFileSync('git', ['ls-remote', '--tags', UPSTREAM, 'refs/tags/dsh-v*'], { encoding: 'utf8' })
const tags = new Map()
for (const line of remote.trim().split('\n')) {
  const [commit, ref] = line.split('\t')
  const name = ref.replace(/^refs\/tags\//u, '').replace(/\^\{\}$/u, '')
  if (ref.endsWith('^{}') || !tags.has(name)) tags.set(name, commit)
}
const requested = process.argv[2]?.trim()
const candidates = [...tags.keys()].filter(tag => rank(tag) !== undefined && compare(rank(tag), rank(current)) > 0)
  .sort((left, right) => compare(rank(right), rank(left)))
const next = requested || candidates[0]
if (next === undefined) {
  console.log('tag=')
} else {
  if (!tags.has(next)) throw new Error(`upstream-next-tag: ${next} is not an upstream tag`)
  console.log(`tag=${next}\ncommit=${tags.get(next)}`)
}
