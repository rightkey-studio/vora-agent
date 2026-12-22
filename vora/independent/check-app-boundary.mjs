#!/usr/bin/env node
/**
 * Build boundary gate: Vora built-in Apps (`vora/packages/app-*`) must NEVER
 * import Cordis, DSH services, or legacy Cordis plugins. Only the Vora Host /
 * runtime-adapter layer may touch DSH.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const VORA_ROOT = resolve(import.meta.dirname, '..')
const SOURCE_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx'])
const SKIP_DIRS = new Set(['node_modules', '.git', 'binaries', 'content-parse', 'resolver'])

const FORBIDDEN_PACKAGE_RE = /^(?:cordis(?:\/|$)|@deepseek-ai\/(?:cordis|dsh)(?:[-/]|$)|@dsh-plugins\/)/u
const FORBIDDEN_RELATIVE_RE = /(?:^|\/)(?:runtime-adapter|dsh-(?:assistant|call|content|hub|news|theme|vora|workbench))(?:\/|$)/u

const IMPORT_PATTERNS = [
  // Static import / export ... from '...'
  { rule: 'static-import', re: /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gu },
  // Dynamic import('...') or import(`...`)
  { rule: 'dynamic-import', re: /\bimport\s*\(\s*['"`]([^'"`${}]+)['"`]\s*\)/gu },
  // CommonJS require('...') / require.resolve('...') / createRequire(...)('...')
  { rule: 'cjs-require', re: /\b(?:require(?:\.resolve)?|createRequire\s*\([^)]*\))\s*\(\s*['"`]([^'"`${}]+)['"`]\s*\)/gu },
]

const FORBIDDEN_CORDIS_CALL_RE = /\b(?:ctx\.(?:inject|provide|connection|webServer|llm)\b|assistantMain\b)/gu

/**
 * Strip JS/TS single-line and block comments while preserving string literals
 * so prose comments do not cause false positives.
 * @param {string} source
 * @returns {string}
 */
function stripComments(source) {
  let out = ''
  let i = 0
  const len = source.length
  while (i < len) {
    const ch = source[i]
    const next = source[i + 1]
    if (ch === '/' && next === '/') {
      i += 2
      while (i < len && source[i] !== '\n') i++
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n'
        i++
      }
      i += 2
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch
      out += ch
      i++
      while (i < len) {
        const c = source[i]
        out += c
        i++
        if (c === '\\' && i < len) {
          out += source[i]
          i++
          continue
        }
        if (c === quote) break
      }
      continue
    }
    out += ch
    i++
  }
  return out
}

/**
 * List the literal module specifiers a JavaScript or TypeScript source refers to, ignoring comments.
 * @param {string} source
 * @returns {Array<{ rule: 'static-import' | 'dynamic-import' | 'cjs-require', specifier: string }>}
 */
export function moduleSpecifiers(source) {
  const code = stripComments(source)
  return IMPORT_PATTERNS.flatMap(({ rule, re }) => [...code.matchAll(re)].map(match => ({ rule, specifier: match[1] })))
}

function isForbiddenSpecifier(specifier) {
  return FORBIDDEN_PACKAGE_RE.test(specifier) || FORBIDDEN_RELATIVE_RE.test(specifier)
}

function checkManifest(filePath, rootForDisplay, violations) {
  let pkg
  try {
    pkg = JSON.parse(readFileSync(filePath, 'utf8'))
  } catch {
    return
  }
  const rel = relative(rootForDisplay, filePath).replaceAll('\\', '/')
  for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const dep of Object.keys(pkg[field] ?? {})) {
      if (FORBIDDEN_PACKAGE_RE.test(dep)) {
        violations.push({ file: rel, rule: `manifest-${field}`, detail: dep })
      }
    }
  }
}

function checkSourceFile(filePath, rootForDisplay, violations) {
  const raw = readFileSync(filePath, 'utf8')
  const code = stripComments(raw)
  const rel = relative(rootForDisplay, filePath).replaceAll('\\', '/')

  for (const { rule, specifier } of moduleSpecifiers(raw)) {
    if (isForbiddenSpecifier(specifier)) violations.push({ file: rel, rule, detail: specifier })
  }

  FORBIDDEN_CORDIS_CALL_RE.lastIndex = 0
  for (const match of code.matchAll(FORBIDDEN_CORDIS_CALL_RE)) {
    violations.push({ file: rel, rule: 'cordis-service-call', detail: match[0] })
  }
}

function walkDir(dir, rootForDisplay, violations, state) {
  if (!existsSync(dir)) return
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      walkDir(full, rootForDisplay, violations, state)
    } else if (entry.isFile()) {
      if (entry.name === 'package.json') {
        checkManifest(full, rootForDisplay, violations)
        state.checkedFiles += 1
      } else if (SOURCE_EXTENSIONS.has(extname(entry.name))) {
        checkSourceFile(full, rootForDisplay, violations)
        state.checkedFiles += 1
      }
    }
  }
}

/**
 * Verify that Vora built-in App directories contain zero Cordis or DSH imports.
 * @param {{ voraRoot?: string, dirs?: string[] }} [options]
 * @returns {{ ok: true, checkedFiles: number, dirs: string[] }}
 */
export function checkAppBoundary({ voraRoot = VORA_ROOT, dirs } = {}) {
  const packagesDir = join(voraRoot, 'packages')
  const coreNeutral = new Set(['account', 'theme', 'partners'])
  const targets = dirs ?? (existsSync(packagesDir)
    ? readdirSync(packagesDir, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && (entry.name.startsWith('app-') || coreNeutral.has(entry.name)))
        .map(entry => join(packagesDir, entry.name))
        .sort()
    : [])

  const violations = []
  const state = { checkedFiles: 0 }
  for (const dir of targets) {
    walkDir(resolve(dir), voraRoot, violations, state)
  }

  if (violations.length > 0) {
    const lines = violations.map(v => `  - [${v.rule}] ${v.file}: ${v.detail}`)
    const error = new Error(`App boundary violation(s) detected:\n${lines.join('\n')}`)
    error.violations = violations
    throw error
  }
  return { ok: true, checkedFiles: state.checkedFiles, dirs: targets }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = checkAppBoundary()
  console.log(`check-app-boundary: ok (${result.dirs.length} app dirs, ${result.checkedFiles} files)`)
}
