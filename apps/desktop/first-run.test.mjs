/** The one delivery of the first-run answers. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createSurvey } from './first-run.mjs'

const answers = { job: ['dev'], want: ['code', 'docs'] }
function survey(t, options) {
  const root = mkdtempSync(join(tmpdir(), 'vora-survey-')), file = join(root, 'survey.json'), calls = []
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const state = { status: 200 }
  const make = () => createSurvey({ file, origin: 'https://vora.example', version: '1.2.3', fetch: async (url, init) => {
    calls.push({ url: String(url), ...init, body: JSON.parse(init.body) })
    if (state.status === 0) throw new Error('offline')
    return { ok: state.status < 300, status: state.status }
  }, ...options })
  return { file, calls, state, make }
}

test('Answers go out once, with nothing that names the user', async t => {
  const { file, calls, make } = survey(t), own = make()
  assert.equal(own.submit({ version: 1, answers, lang: 'zh' }), true)
  await own.flush()
  assert.equal(calls.length, 1)
  const [{ url, body, headers, credentials }] = calls
  assert.equal(url, 'https://vora.example/api/v1/vora/onboarding-surveys')
  assert.deepEqual(headers, { 'Content-Type': 'application/json' })
  assert.equal(credentials, 'omit')
  assert.deepEqual(Object.keys(body), ['submission_id', 'survey_version', 'answers', 'app_version', 'os', 'lang'])
  assert.match(body.submission_id, /^[0-9a-f]{32}$/u)
  assert.deepEqual(body.answers, answers)
  assert.equal(existsSync(file), false)
  await make().flush()
  assert.equal(calls.length, 1)
})

test('What did not arrive is tried again at the next start under the same number; what is refused is not', async t => {
  const { file, calls, state, make } = survey(t), own = make()
  state.status = 0
  own.submit({ version: 1, answers, lang: 'en' })
  await own.flush()
  state.status = 404
  await make().flush()
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).submission_id, calls[0].body.submission_id)
  state.status = 400
  await make().flush()
  assert.equal(existsSync(file), false)
  assert.deepEqual(new Set(calls.map(call => call.body.submission_id)).size, 1)
})

test('Only answers are taken, and a development app keeps them to itself', async t => {
  const { file, calls, make } = survey(t, { enabled: false }), own = make()
  assert.equal(own.submit({ version: 1, answers, lang: 'zh' }), true)
  await own.flush()
  assert.equal(calls.length, 0)
  assert.equal(existsSync(file), false)
  for (const wrong of [{ version: 1, answers }, { version: '1', answers, lang: 'zh' }, { version: 1, answers: { job: [] }, lang: 'zh' }, { version: 1, answers: { job: ['some words'] }, lang: 'zh' }, { version: 1, answers, lang: 'zh', email: 'a@b.c' }]) assert.equal(own.submit(wrong), false)
})
