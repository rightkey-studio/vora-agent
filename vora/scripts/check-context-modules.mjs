import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { applyConfigPatch } from '../apps/host/plugins/config-patch.mjs'
import { buildContextModules, contextFields } from './build-context-modules.mjs'

const temporary = await mkdtemp(join(tmpdir(), 'context-modules-'))
const root = join(temporary, 'packages')
const directory = join(root, 'partners')
const readJSON = async file => JSON.parse(await readFile(file, 'utf8'))
const json = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n')
try {
  await mkdir(join(directory, 'prompts'), { recursive: true })
  for (const file of ['data-home/package.json', 'data-home/index.mjs', '../independent/brand.mjs']) {
    await mkdir(join(root, file, '..'), { recursive: true })
    await copyFile(new URL('../packages/' + file, import.meta.url), join(root, file))
  }
  for (const file of ['package.json', 'prompts/rules.json', 'context.js', 'config.js', 'session-events.js']) {
    await copyFile(new URL('../packages/partners/' + file, import.meta.url), join(directory, file))
  }
  const manifestFile = join(directory, 'package.json'), rulesFile = join(directory, 'prompts/rules.json')
  const rows = [...await readJSON(rulesFile), { key: 'testNewContext', type: 'rule', label: '新模块样本', slot: 'main.rules', maxLength: 80, text: '仅用于隔离验证的新增上下文。' }]
  await json(rulesFile, rows)
  console.log('isolated test: the following stale-declaration rejection is expected')
  await assert.rejects(buildContextModules({ packages: root, check: true }), /不一致/)
  const unchanged = await readFile(manifestFile, 'utf8')
  await json(rulesFile, [...rows, rows[0]])
  await assert.rejects(buildContextModules({ packages: root }), /重复或非法/)
  assert.equal(await readFile(manifestFile, 'utf8'), unchanged, 'an invalid declaration generates nothing')
  await json(rulesFile, rows)
  await buildContextModules({ packages: root })
  await buildContextModules({ packages: root, check: true })

  const { dsh: { meta } } = await readJSON(manifestFile)
  const { resolveAssistantSettings } = await import(pathToFileURL(join(directory, 'config.js')))
  const { assistantContext, assistantSlot, readAssistantRules } = await import(pathToFileURL(join(directory, 'context.js')))
  const settings = resolveAssistantSettings({ assistant: { partnerPersona: '已有身份', testNewContext: 'Main 用户覆盖。' } })
  const main = assistantContext(settings)
  assert.equal(assistantSlot(settings, 'partner.persona'), '已有身份')
  assert.throws(() => assistantSlot(settings, 'main.persona'), /位置无效/, 'Vora\'s SOUL is hers, not a rule position')
  assert.equal(assistantSlot(settings, 'main.rules'), main.preview.blocks.filter(b => b.slot === 'main.rules').map(b => b.text).join('\n'))
  assert.match(assistantSlot(settings, 'main.rules'), /Main 用户覆盖/)
  assert.throws(() => assistantSlot(settings, 'main.ruels'), /位置无效/)
  assert.equal(meta.configSchema.fields.find(field => field.key === 'testNewContext').label, '新模块样本')
  const config = { [meta.id]: { unrelated: '保留', testNewContext: '原覆盖' } }
  applyConfigPatch({ id: meta.id, schema: meta.configSchema }, { testNewContext: '' }, config)
  assert.deepEqual(config[meta.id], { unrelated: '保留' }, 'an emptied rule returns to the shipped text')

  const active = readAssistantRules()
  await json(rulesFile, rows.filter(row => row.key !== 'partnerPersona'))
  assert.deepEqual(readAssistantRules(), active, 'partial structural edits cannot stop the running Main')
  assert.throws(() => assistantContext(settings), /规则文件无效/, 'preview must expose rejected edits')
  const cold = await import(pathToFileURL(join(directory, 'context.js')).href + '?cold')
  assert.throws(() => cold.readAssistantRules(), /规则文件无效/, 'a cold generation cannot invent a valid baseline')
  await writeFile(rulesFile, '{unfinished')
  assert.deepEqual(readAssistantRules(), active, 'incomplete JSON cannot replace the active generation')
  await rm(rulesFile)
  assert.deepEqual(readAssistantRules(), active, 'a missing file cannot erase active rules')
  const persona = text => rows.map(row => row.key === 'partnerPersona' ? { ...row, text } : row)
  await json(rulesFile, persona('\u0000'))
  assert.deepEqual(readAssistantRules(), active, 'invalid text is rejected as a whole')
  await json(rulesFile, persona('恢复后的合法人格。'))
  assert.equal(readAssistantRules().find(row => row.key === 'partnerPersona').text, '恢复后的合法人格。', 'valid text updates recover without restarting')
  await buildContextModules({ packages: root, check: true })
  assert.equal(resolveAssistantSettings({}).partnerPersona, '恢复后的合法人格。')
  assert.equal(resolveAssistantSettings({ assistant: { partnerPersona: '显式覆盖', userProfile: '旧配置不得注入' } }).partnerPersona, '显式覆盖')
  assert.equal(assistantSlot(resolveAssistantSettings({}), 'partner.persona'), '恢复后的合法人格。')
  assert.throws(() => assistantSlot(settings, 'main.profile'), /位置无效/)
  assert.equal(assistantContext(resolveAssistantSettings({})).preview.blocks.some(b => b.key === 'userProfile'), false)
  // The partner clock is runtime context: previewed read-only, never a rule position.
  const clock = assistantContext(resolveAssistantSettings({})).preview.blocks.filter(b => b.slot === 'partner.time')
  assert.deepEqual(clock.map(b => [b.id, b.type, b.editable, b.key]), [['timeContext', 'runtime', false, undefined]])
  assert.throws(() => assistantSlot(settings, 'partner.time'), /位置无效/)

  const invalid = change => { const changed = structuredClone(rows); change(changed); assert.throws(() => contextFields(changed, meta), /上下文声明无效/) }
  invalid(list => { list.push({ ...list[0] }) })
  invalid(list => { list.push({ key: 'clockRule', label: '时间', type: 'rule', slot: 'partner.time', maxLength: 100, text: '现在几点' }) })
  invalid(list => { list.at(-1).slot = 'main.ruels' })
  invalid(list => { list.at(-1).slot = 'partner.persona' })
  invalid(list => { list.at(-1).key = 'apiKey' })
  invalid(list => { delete list.at(-1).key })
  invalid(list => { list.at(-1).maxLength = 7000 })
  invalid(list => { list.at(-1).text = '\u0000' })
  invalid(list => { list.at(-1).type = 'tools' })
  invalid(list => { list.at(-1).field = 'system' })
  assert.throws(() => contextFields(rows.filter(row => row.key !== 'partnerPersona'), meta), /缺少身份模块/)
  assert.throws(() => contextFields(rows, { ...meta, contextSchemaVersion: 2 }), /contextSchemaVersion/)
  for (const block of main.preview.blocks) {
    assert.ok(['rule', 'inherited', 'runtime', 'tools'].includes(block.type))
    assert.equal(typeof block.slot, 'string'); assert.equal(typeof block.source, 'string')
  }
  console.log('context modules passed: one declaration generates the settings and the placement, overrides, default reload, unknown slots, collisions, drift and version checks')
} finally { await rm(temporary, { recursive: true, force: true }) }
