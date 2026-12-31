import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Attribution of work derived from Cindy (Apache-2.0, partners-plan §12): the
// root NOTICE names Cindy, its copyright and license, and every tracked source
// file that carries Cindy's copyright line says it is modified and is listed
// in NOTICE.
const repository = resolve(import.meta.dirname, '..')
const notice = readFileSync(resolve(repository, 'NOTICE'), 'utf8')
for (const line of ['Cindy', 'Copyright 2026 XD Inc.', 'Licensed under the Apache License, Version 2.0']) assert.ok(notice.includes(line), `NOTICE names ${line}`)
const files = execFileSync('git', ['grep', '-l', 'XD Inc\\.', '--', 'packages', 'scripts', ':!scripts/check-notice.mjs'], { cwd: repository, encoding: 'utf8' }).trim().split('\n').filter(Boolean)
assert.ok(files.length > 0, 'the Cindy-derived files are found')
for (const file of files) {
  // A comment wrapped over several lines reads as one sentence.
  const text = readFileSync(resolve(repository, file), 'utf8').replace(/\n\s*\/\/\s*/g, ' ')
  assert.ok(/Modified from Cindy's [^(]+\(Apache-2\.0, Copyright 2026 XD Inc\.; see NOTICE\)/.test(text), `${file} says it is modified from Cindy`)
  assert.ok(notice.includes(file), `NOTICE lists ${file}`)
}
console.log(`notice: NOTICE names Cindy (Apache-2.0, Copyright 2026 XD Inc.); ${files.length} derived files say they are modified and are listed`)
