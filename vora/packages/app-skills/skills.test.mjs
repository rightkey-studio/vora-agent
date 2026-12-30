/** Skills are found where agents, partners and projects keep them; only a found one can be read or saved. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { LocalSkills, createSkillTools } from './index.mjs'

function machine(t) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'local-skills-')))
  t.after(() => rmSync(root, { recursive: true }))
  const put = (path, description, body = 'Do it.') => {
    mkdirSync(join(root, path), { recursive: true })
    writeFileSync(join(root, path, 'SKILL.md'), `---\nname: x\n${description ? `description: ${description}\n` : ''}---\n\n${body}\n`)
  }
  put('shared/pdf', 'Read PDF files')
  put('codex/upscale', 'Make pictures larger')
  const linkType = process.platform === 'win32' ? 'junction' : 'dir'
  symlinkSync(join(root, 'shared/pdf'), join(root, 'codex/pdf'), linkType)
  symlinkSync(join(root, 'gone'), join(root, 'codex/lost'), linkType)
  put('kai/upscale', 'Make pictures smaller')
  put('site/.agents/skills/new-page', '')
  put('site/node_modules/dep/skill', 'Not one of ours')
  put('shipped/design', 'Look first')
  const home = (id, kind, dir = id, more) => ({ id, kind, name: id, dir: join(root, dir), ...more })
  const skills = new LocalSkills(() => [home('shared', 'agent'), home('codex', 'agent'), home('kai', 'partner'), home('site', 'project'), home('absent', 'agent'), home('app', 'app', 'shipped', { only: [join(root, 'shipped/design')] })])
  return { root, skills }
}

test('each folder lists its skills, and says what is wrong with them', async t => {
  const { root, skills } = machine(t)
  const homes = await skills.scan()
  assert.deepEqual(homes.map(home => [home.id, home.skills.map(skill => [skill.name, skill.problems, skill.others])]), [
    ['shared', [['pdf', [], []]]],
    ['codex', [['pdf', [], []], ['upscale', ['differs'], ['kai']]]],
    ['kai', [['upscale', ['differs'], ['codex']]]],
    ['site', [['new-page', ['undescribed'], []]]],
    ['app', [['design', [], []]]],
  ])
  const [, codex] = homes
  assert.equal(codex.skills[0].real, join(root, 'shared/pdf'), 'a link says where it leads')
  assert.deepEqual(codex.broken.map(row => row.name), ['lost'])
})

test('a text is saved over the one that was read, never over a newer one', async t => {
  const { root, skills } = machine(t), dir = join(root, 'codex/pdf'), file = join(root, 'shared/pdf/SKILL.md')
  const read = await skills.read(dir)
  const saved = await skills.save(dir, read.text + 'More.\n', read.revision)
  assert.ok(readFileSync(file, 'utf8').endsWith('More.\n'), 'through the link')
  await assert.rejects(skills.save(dir, 'old', read.revision), { code: 'conflict' })
  assert.equal((await skills.read(dir)).revision, saved.revision)
})

test('nothing outside the found skills is read, and what came with the app is not written', async t => {
  const { root, skills } = machine(t)
  await assert.rejects(skills.read(join(root, 'site/node_modules/dep/skill')), { code: 'not-found' })
  await assert.rejects(skills.read(join(root, 'shared')), { code: 'not-found' })
  const design = join(root, 'shipped/design'), { text, revision } = await skills.read(design)
  await assert.rejects(skills.save(design, text, revision), { code: 'access-denied' })
})

test('the partners can look a skill up', async t => {
  const { skills } = machine(t), call = { signal: new AbortController().signal }
  const [search, get] = createSkillTools(skills)
  assert.deepEqual(await search.execute({ query: 'pictures' }, call), { total: 1, skills: [{ name: 'upscale', description: 'Make pictures larger', places: ['codex', 'kai自己的'], problems: ['别处有同名但内容不同的'] }] })
  assert.deepEqual((await search.execute({ onlyProblems: true }, call)).skills.map(skill => skill.name), ['upscale', 'new-page'])
  assert.equal((await get.execute({ name: 'PDF' }, call)).copies.length, 2)
  await assert.rejects(get.execute({ name: 'nope' }, call), /local_skills_search/)
})
