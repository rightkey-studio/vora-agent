import { partnerSpeaker } from '../packages/partners/core/engine/capabilities.js'
import { partnerTools } from '../packages/partners/core/engine/tools.js'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import { join } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { PNG, PNG_2, scriptedEngine, settingsRuntime, until } from './partner-settings-fixture.mjs'

const md5 = path => createHash('md5').update(fs.readFileSync(path)).digest('hex')

// Files a linked project may hold that are not regular files: a FIFO, a link
// to it and a Unix socket. While they exist a watchdog opens the FIFO for
// writing every 3 seconds, so a reader stuck opening it is let go and the
// check fails instead of hanging.
async function specialFiles(directory) {
  execFileSync('mkfifo', [join(directory, 'hx-pipe')])
  fs.symlinkSync('hx-pipe', join(directory, 'hx-pipe-link'))
  // A socket path is limited to about 100 bytes, so the socket is bound relative to the project.
  const socket = net.createServer()
  const cwd = process.cwd()
  process.chdir(directory)
  try { await new Promise((resolve, reject) => socket.once('error', reject).listen('hx.sock', resolve)) } finally { process.chdir(cwd) }
  const watchdog = spawn(process.execPath, ['-e', "const fs = require('node:fs'); setInterval(() => { try { fs.closeSync(fs.openSync(process.argv[1], 'w')) } catch {} }, 3000)", join(directory, 'hx-pipe')], { stdio: 'ignore' })
  return {
    names: ['hx-pipe', 'hx-pipe-link', 'hx.sock'],
    close() {
      watchdog.kill('SIGKILL')
      socket.close()
      for (const name of ['hx-pipe', 'hx-pipe-link']) fs.rmSync(join(directory, name))
    },
  }
}

// What the settings change and how the Host refuses what it must not take,
// through the RPC the browser uses, on a scripted engine.
export async function checkSettingsContracts() {
  const isolation = createCheckEnvironment('check-partner-settings-contracts')
  const runtime = await settingsRuntime(join(isolation.dataHome, 'assistant'))
  const { registry, conductor, engine, registered, rpc } = runtime
  try {
    // Creation: a name is all it takes; a name another partner holds is refused however it is spelled.
    const eva = registry.create({ name: 'Vora', kind: 'default' })
    for (const name of [' vora', 'ＶＯＲＡ', 'Vora​']) await assert.rejects(rpc('partners/create', { name }), { code: 'duplicate-name', message: /已有同名伙伴「Vora」/ }, name)
    await assert.rejects(rpc('partners/create', { name: '   ' }), /不能为空/)
    await assert.rejects(rpc('partners/create', { name: 'x', color: 'y' }), /不接受参数 color/)
    const created = await rpc('partners/create', { name: 'hx-test-新' })
    assert.equal(created.name, 'hx-test-新')
    // It answers right away from the start, however it was made.
    assert.equal((await rpc('partners/quick-model', { partnerId: created.id })).enabled, true)
    const answering = { engine: engine.id, provider: 'hx-source', model: 'hx-model-a' }
    await assert.rejects(rpc('partners/create', { name: 'hx-方式', model: { ...answering, preset: 'hx-gone' } }), { code: 'invalid-route' })
    assert.ok(!registry.list().some(row => row.name === 'hx-方式'), 'a way of working that is gone creates nothing')
    assert.deepEqual((await rpc('partners/list', {})).partners.map(row => row.name), ['Vora', 'hx-test-新'])
    const id = created.id
    const home = registry.home(id).root
    assert.equal(fs.readFileSync(join(home, 'SOUL.md'), 'utf8'), fs.readFileSync(new URL('../packages/partners/core/partners/default-soul.md', import.meta.url), 'utf8'))

    // Profile edits name the version they were made against; each change is one version more.
    let profile = await rpc('partners/profile', { partnerId: id })
    assert.equal(profile.version, 1)
    profile = await rpc('partners/profile/update', { partnerId: id, expectedVersion: 1, jobTitle: ' hx 测试工程师 ', description: 'hx 职责' })
    assert.deepEqual([profile.version, profile.jobTitle, profile.description], [2, 'hx 测试工程师', 'hx 职责'])
    assert.equal(registry.version(id, 2).jobTitle, 'hx 测试工程师')
    for (const jobTitle of ['两\n行', '长'.repeat(41)]) await assert.rejects(rpc('partners/profile/update', { partnerId: id, expectedVersion: 2, jobTitle }), { code: 'invalid-profile', message: /^岗位/ })
    await assert.rejects(rpc('partners/profile/update', { partnerId: id, expectedVersion: 1, name: 'hx-test-旧版' }), { code: 'version-conflict' })
    await assert.rejects(rpc('partners/profile/update', { partnerId: id, expectedVersion: 2, name: 'vora' }), { code: 'duplicate-name' })
    await assert.rejects(rpc('partners/profile/update', { partnerId: id, expectedVersion: 2, color: 'x' }), /不接受参数 color/)
    profile = await rpc('partners/profile/update', { partnerId: id, expectedVersion: 2, soul: 'hx-性格：慢慢说。' })
    assert.deepEqual([profile.version, profile.soul, fs.readFileSync(join(home, 'SOUL.md'), 'utf8')], [3, 'hx-性格：慢慢说。', 'hx-性格：慢慢说。'])
    assert.equal(registry.version(id, 3).soul, 'hx-性格：慢慢说。')

    // Avatars: a gallery face is a value; an upload lives in the partner home under avatars/, only the current one kept.
    profile = await rpc('partners/profile/update', { partnerId: id, expectedVersion: 3, avatar: 'gallery:mochi' })
    assert.equal(profile.avatar, 'gallery:mochi')
    for (const avatar of ['gallery:../x', 'https://x/a.png', `upload:${'0'.repeat(64)}.png`]) {
      await assert.rejects(rpc('partners/profile/update', { partnerId: id, expectedVersion: profile.version, avatar }), /头像/, avatar)
    }
    await assert.rejects(rpc('partners/avatar/upload', { partnerId: id, expectedVersion: profile.version, mediaType: 'image/gif', data: PNG }), /PNG、JPEG 与 WebP/)
    await assert.rejects(rpc('partners/avatar/upload', { partnerId: id, expectedVersion: profile.version, mediaType: 'image/png', data: '@@' }), /base64/)
    // The voice goes with a gallery face; an upload does not say whose it is, so it keeps the voice there was.
    const speaks = () => partnerSpeaker(registry.capabilities(id), registry.get(id).avatar)
    profile = await rpc('partners/profile/update', { partnerId: id, expectedVersion: profile.version, avatar: 'gallery:theo' })
    assert.equal(speaks(), 'ryan')
    profile = await rpc('partners/avatar/upload', { partnerId: id, expectedVersion: profile.version, mediaType: 'image/png', data: PNG })
    assert.equal(speaks(), 'ryan')
    const firstUpload = profile.avatar.slice('upload:'.length)
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [firstUpload], 'the upload is kept in the partner home')
    assert.equal((await rpc('partners/avatar', { partnerId: id })).data, PNG)
    profile = await rpc('partners/avatar/upload', { partnerId: id, expectedVersion: profile.version, mediaType: 'image/png', data: PNG_2 })
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [profile.avatar.slice('upload:'.length)], 'a replaced upload is removed')
    await assert.rejects(rpc('partners/avatar/upload', { partnerId: id, expectedVersion: 1, mediaType: 'image/png', data: PNG }), { code: 'version-conflict' })
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [profile.avatar.slice('upload:'.length)], 'a refused upload leaves no file behind')
    profile = await rpc('partners/profile/update', { partnerId: id, expectedVersion: profile.version, avatar: '' })
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [], 'going back to the default look removes the upload')

    // Memory: entries edited against their revision. What the user says of themself is no partner's, but everyone's.
    const memory = registry.memory(id)
    memory.write({ type: 'user', name: 'tea', title: 'hx-喜欢茶', body: '用户喜欢喝茶。' })
    memory.write({ type: 'feedback', name: 'brief', title: 'hx-回答简短', body: '回答要简短。' })
    await rpc('partners/user/set', { about: 'hx-用户资料：住在上海。' })
    assert.deepEqual(await rpc('partners/user/set', { name: 'hx-小周' }), { name: 'hx-小周', about: 'hx-用户资料：住在上海。', accountName: '', learned: { enabled: true, items: [] } })
    assert.deepEqual(await rpc('partners/user', {}), { name: 'hx-小周', about: 'hx-用户资料：住在上海。', accountName: '', learned: { enabled: true, items: [] } })
    await assert.rejects(rpc('partners/user/set', { partnerId: id, name: 'x' }), { code: 'bad-request' })
    let page = await rpc('partners/memory', { partnerId: id })
    assert.deepEqual(page.entries.map(entry => entry.filename), ['user_tea.md', 'feedback_brief.md'])
    const tea = page.entries[0]
    const { entry: edited } = await rpc('partners/memory/update', { partnerId: id, filename: 'user_tea.md', expectedUpdatedAt: tea.updatedAt, body: '用户喜欢喝乌龙茶。' })
    assert.match(fs.readFileSync(join(home, 'memories/user_tea.md'), 'utf8'), /用户喜欢喝乌龙茶。/)
    assert.ok(memory.index().includes('[user_tea.md] hx-喜欢茶'))
    await assert.rejects(rpc('partners/memory/update', { partnerId: id, filename: 'user_tea.md', expectedUpdatedAt: tea.updatedAt, body: '旧页面的改动' }), { code: 'version-conflict' })
    await assert.rejects(rpc('partners/memory/update', { partnerId: id, filename: '../x/user_tea.md', expectedUpdatedAt: edited.updatedAt, body: 'x' }), /记忆只能按本伙伴记忆目录里的文件名读写/)
    page = await rpc('partners/memory/remove', { partnerId: id, filename: 'feedback_brief.md', expectedUpdatedAt: page.entries[1].updatedAt })
    assert.deepEqual(page.entries.map(entry => entry.filename), ['user_tea.md'])
    // No clear-all (Cindy); the memory switch is one version, keeps the files, and off leaves the index and the memory tools out.
    await assert.rejects(rpc('partners/memory/clear', { partnerId: id }), TypeError)
    const memoryVersion = registry.get(id).version
    page = await rpc('partners/memory/enabled', { partnerId: id, enabled: false })
    assert.deepEqual([page.enabled, page.entries.map(entry => entry.filename), registry.get(id).version], [false, ['user_tea.md'], memoryVersion + 1])
    assert.ok(!conductor.prompt(id).memory.includes('<memory-index>') && conductor.prompt(id).memory.includes('hx-用户资料：住在上海。'))
    const offTools = partnerTools(registry, id, () => {}).map(tool => tool.name)
    assert.ok(!offTools.some(name => name.startsWith('memory_')) && offTools.includes('skill_save') && offTools.includes('history_search'), offTools.join(','))
    page = await rpc('partners/memory/enabled', { partnerId: id, enabled: true })
    assert.equal(page.enabled, true)
    assert.ok(conductor.prompt(id).memory.includes('[user_tea.md] hx-喜欢茶'))

    // Its own skills: saved from chat by skill_save into skills/, listed as its own, deleted from the settings.
    let refreshed = 0
    const saveTool = partnerTools(registry, id, () => { refreshed += 1 }).find(tool => tool.name === 'skill_save')
    assert.deepEqual(await saveTool.execute({ name: 'hx-weekly', description: 'hx-写周报的做法', content: '1. 先列成果' }), { saved: { name: 'hx-weekly', description: 'hx-写周报的做法' } })
    assert.equal(refreshed, 1)
    assert.match(fs.readFileSync(join(home, 'skills/hx-weekly/SKILL.md'), 'utf8'), /^---\nname: "hx-weekly"/)
    assert.throws(() => registry.home(id).ownSkills.save({ name: '../x', description: 'd', content: 'c' }), { code: 'invalid-skill' })
    assert.ok((await rpc('partners/skills', { chatId: id })).skills.some(skill => skill.name === 'hx-weekly' && skill.origin === 'own'))
    const afterRemove = await rpc('partners/skills/remove', { partnerId: id, name: 'hx-weekly' })
    assert.ok(!afterRemove.skills.some(skill => skill.name === 'hx-weekly') && !fs.existsSync(join(home, 'skills/hx-weekly')))
    await assert.rejects(rpc('partners/skills/remove', { partnerId: id, name: 'hx-weekly' }), { code: 'not-found' })

    // Model: only the engine's routes; the next request reads the chosen model; a work mode rebuilds, the canonical stays.
    await conductor.send(id, { text: 'hx-第一轮', clientId: 'hx-c1' })
    await until(() => engine.handles.length === 1 && engine.handles[0].sent.length === 1, 'the first turn')
    const first = engine.handles[0]
    first.finish()
    const model = await rpc('partners/model', { chatId: id })
    assert.deepEqual(model.catalog.sources.map(source => source.id), ['hx-source'])
    assert.deepEqual(model.route, { engine: 'hx-scripted', preset: 'standard' })
    await assert.rejects(rpc('partners/model/set', { chatId: id, provider: 'hx-other', model: 'hx-model-a' }), /当前不可用/)
    await assert.rejects(rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-a', reasoningEffort: 'high' }), /思考档位/)
    const notes = () => registry.messages(registry.get(id).canonicalSessionId).filter(row => row.content.kind === 'model-change')
    assert.equal(registry.session(registry.get(id).canonicalSessionId).route.model, undefined, 'the session answers with the engine default')
    await rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-a' })
    assert.equal(notes().length, 0, 'choosing the default it already answers with notes nothing (B-009)')
    const versionBeforeModel = registry.get(id).version
    assert.deepEqual((await rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-b', reasoningEffort: 'high' })).route, { engine: 'hx-scripted', preset: 'standard', provider: 'hx-source', model: 'hx-model-b', reasoningEffort: 'high' })
    assert.equal(first.spec.currentRoute().model, 'hx-model-b', 'the live session reads the new model before its next request')
    assert.equal(registry.get(id).version, versionBeforeModel + 1)
    assert.equal(engine.handles.length, 1, 'a model change keeps the native session')
    assert.deepEqual(notes().map(row => [row.role, row.source, row.content]), [['notice', 'host', { kind: 'model-change', provider: 'hx-source', model: 'hx-model-b', modelName: '桩模型乙', reasoningEffort: 'high', effortName: '高' }]], 'the timeline notes who answers from now on, in display names')
    assert.deepEqual((await rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-b' })).route.reasoningEffort, undefined, 'no effort is the model default')
    assert.deepEqual(notes().at(-1).content, { kind: 'model-change', provider: 'hx-source', model: 'hx-model-b', modelName: '桩模型乙' }, 'back to the default effort is noted too')
    await rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-b' })
    assert.equal(notes().length, 2, 'choosing the current route notes nothing; a refused one neither')

    // Permission modes: only what the engine offers is taken; the route keeps its model, `ask` is stored as no mode,
    // the timeline notes each change by name, and the live session is told at once.
    const permissionNotes = () => registry.messages(registry.get(id).canonicalSessionId).filter(row => row.content.kind === 'permission-change').map(row => row.content)
    assert.deepEqual((await rpc('partners/model', { chatId: id })).permissionModes, { current: 'ask', options: [{ id: 'ask', name: '请求批准', description: '工作区内可读写，越界的操作先问你' }, { id: 'full', name: '完全访问', description: '可改任意文件、联网执行命令，不再询问' }] })
    await assert.rejects(rpc('partners/permission/set', { chatId: id, mode: 'auto' }), /当前不可用/, 'a mode the engine does not offer')
    await assert.rejects(rpc('partners/permission/set', { chatId: id, mode: 'hx-root' }), /当前不可用/)
    await assert.rejects(rpc('partners/permission/set', { chatId: id }), /缺少参数 mode/)
    await assert.rejects(rpc('partners/permission/set', { chatId: id, mode: 'full', extra: 1 }), /extra/)
    assert.deepEqual(permissionNotes(), [], 'a refused mode notes nothing')
    const full = await rpc('partners/permission/set', { chatId: id, mode: 'full' })
    assert.deepEqual([full.route, full.permissionModes.current], [{ engine: 'hx-scripted', preset: 'standard', provider: 'hx-source', model: 'hx-model-b', permission: 'full' }, 'full'])
    assert.equal(first.spec.currentRoute().permission, 'full', 'the live session reads the mode')
    assert.equal(engine.handles.length, 1, 'a permission mode keeps the native session')
    assert.deepEqual(permissionNotes(), [{ kind: 'permission-change', permission: 'full', permissionName: '完全访问' }])
    await rpc('partners/permission/set', { chatId: id, mode: 'full' })
    assert.equal(permissionNotes().length, 1, 'choosing the current mode notes nothing')
    const asked = await rpc('partners/permission/set', { chatId: id, mode: 'ask' })
    assert.deepEqual([asked.route, asked.permissionModes.current], [{ engine: 'hx-scripted', preset: 'standard', provider: 'hx-source', model: 'hx-model-b' }, 'ask'])
    assert.deepEqual(permissionNotes().at(-1), { kind: 'permission-change', permission: 'ask', permissionName: '请求批准' })
    assert.equal(notes().length, 2, 'a permission mode is no model change')
    await assert.rejects(rpc('partners/work-mode/set', { partnerId: id, preset: 'hx-missing' }), /工作方式当前不可用/)
    const canonicalId = registry.get(id).canonicalSessionId
    await rpc('partners/work-mode/set', { partnerId: id, preset: 'hx-mode' })
    assert.equal(notes().length, 2, 'a work mode change is told by its divider, not as a model change')
    assert.equal(engine.handles.length, 2, 'a new work mode starts a new native session')
    assert.deepEqual([engine.handles[1].spec.route.preset, registry.get(id).canonicalSessionId], ['hx-mode', canonicalId])
    assert.deepEqual([registry.messages(canonicalId).at(-1).role, registry.messages(canonicalId).at(-1).content.reason], ['agent_switch', 'preset-change'])
    assert.equal(registry.capabilities(id).models[0].preset, 'hx-mode')
    await rpc('partners/work-mode/set', { partnerId: id, preset: 'hx-mode' })
    assert.equal(engine.handles.length, 2, 'the same work mode rebuilds nothing')
    const fresh = await rpc('partners/create', { name: 'hx-test-未开始' })
    await rpc('partners/work-mode/set', { partnerId: fresh.id, preset: 'hx-mode' })
    assert.deepEqual([engine.handles.length, registry.session(fresh.canonicalSessionId ?? registry.get(fresh.id).canonicalSessionId).route.preset], [2, 'hx-mode'], 'a partner never started only records the work mode')

    // Skills: own and shared, each switchable; the live session is told to read them again.
    const own = join(registry.home(id).skills, 'hx-own-skill')
    fs.mkdirSync(own)
    fs.writeFileSync(join(own, 'SKILL.md'), '---\nname: hx-own-skill\ndescription: 自己的技能\n---\n正文\n')
    fs.mkdirSync(join(registry.home(id).skills, 'Bad_Name'))
    fs.mkdirSync(join(registry.home(id).skills, 'hx-no-description'))
    fs.writeFileSync(join(registry.home(id).skills, 'hx-no-description/SKILL.md'), '---\nname: hx-no-description\n---\n正文\n')
    let skills = (await rpc('partners/skills', { chatId: id })).skills
    assert.deepEqual(skills.map(skill => [skill.name, skill.origin, skill.enabled]), [['hx-own-skill', 'own', true], ['hx-shared-skill', 'shared', true]])
    const live = engine.handles[1]
    skills = (await rpc('partners/skills/set', { partnerId: id, names: ['hx-own-skill'], enabled: false })).skills
    assert.equal(skills.find(skill => skill.name === 'hx-own-skill').enabled, false)
    assert.deepEqual([live.refreshes, live.spec.skills().enabled, live.spec.skills().disabled], [1, [], ['hx-own-skill']])
    await rpc('partners/skills/set', { partnerId: id, names: ['hx-shared-skill'], enabled: false })
    await rpc('partners/skills/set', { partnerId: id, names: ['hx-own-skill'], enabled: true })
    assert.deepEqual([live.spec.skills().enabled.map(skill => skill.name), live.spec.skills().disabled], [['hx-own-skill'], ['hx-shared-skill']])
    // The built-in Apps: every partner has each one's tools and skills until the user switches it off for that partner.
    const productSkill = join(isolation.dataHome, 'hx-product/hx-product-skill')
    fs.mkdirSync(productSkill, { recursive: true })
    fs.writeFileSync(join(productSkill, 'SKILL.md'), '---\nname: hx-product-skill\ndescription: 产品带来的技能\n---\n正文\n')
    let refreshes = live.refreshes
    const withdrawProduct = conductor.products.provide('hx-产品', { id: 'hx-app', description: 'hx-说明', tools: [{ name: 'hx_product_tool', description: '产品工具。', parameters: { type: 'object', properties: {} }, execute: () => ({}) }], skills: [productSkill] })
    const app = enabled => ({ apps: [{ id: 'hx-app', name: 'hx-产品', description: 'hx-说明', enabled }] })
    const productTool = () => live.spec.tools().find(tool => tool.name === 'hx_product_tool')
    const productSkills = async chatId => (await rpc('partners/skills', { chatId })).skills.filter(skill => skill.origin === 'product').map(skill => [skill.name, skill.enabled])
    assert.equal(live.refreshes, ++refreshes, 'an App that arrives reaches the live session')
    assert.deepEqual([await rpc('partners/apps', {}), await rpc('partners/apps', { partnerId: id })], [app(true), app(true)])
    assert.deepEqual([await productSkills(id), live.spec.skills().enabled.map(skill => skill.name)], [[['hx-product-skill', true]], ['hx-own-skill', 'hx-product-skill']])
    const mounted = productTool()
    assert.deepEqual(await mounted.execute({}, { turn: () => ({}) }), {})
    assert.deepEqual(await rpc('partners/apps/set', { partnerId: id, apps: ['hx-app'], enabled: false }), app(false))
    assert.deepEqual([live.refreshes, productTool(), await productSkills(id), live.spec.skills().enabled.map(skill => skill.name)], [++refreshes, undefined, [], ['hx-own-skill']])
    await assert.rejects(mounted.execute({}, { turn: () => ({}) }), { code: 'app-disabled' }, 'a tool the engine still holds is refused')
    assert.deepEqual([await rpc('partners/apps', { partnerId: eva.id }), await productSkills(eva.id)], [app(true), [['hx-product-skill', true]]], 'another partner keeps it')
    await assert.rejects(rpc('partners/apps/set', { partnerId: id, apps: ['hx-unknown'], enabled: false }), /没有这个应用/)
    assert.throws(() => conductor.products.provide('hx-重名', { tools: [{ name: 'hx_product_tool', description: 'x', parameters: { type: 'object' }, execute() {} }] }), /重名/)
    assert.throws(() => conductor.products.provide('hx-再来一次', { id: 'hx-app' }), /已经登记过/)
    assert.throws(() => conductor.products.provide('hx-坏技能', { skills: [join(isolation.dataHome, 'hx-product/Bad_Name')] }), /不是有效的技能名/)
    // The connectors: the same switch, by connector, and only that partner loses the tools.
    const { connectors } = runtime
    const connectorTool = () => live.spec.tools().find(tool => tool.name === 'hx_notion__search')
    const states = async payload => (await rpc('partners/connectors', payload)).connectors.map(row => [row.id, row.enabled])
    assert.deepEqual([await states({}), await states({ partnerId: id })], [[['vora', true], ['hx-notion', true]], [['vora', true], ['hx-notion', true]]])
    assert.ok(connectorTool())
    refreshes = live.refreshes
    await rpc('partners/connectors/set', { partnerId: id, connectors: ['hx-notion'], enabled: false })
    assert.deepEqual([live.refreshes, connectorTool(), await states({ partnerId: id })], [refreshes + 1, undefined, [['vora', true], ['hx-notion', false]]])
    assert.deepEqual(await states({ partnerId: eva.id }), [['vora', true], ['hx-notion', true]], 'another partner keeps it')
    await assert.rejects(rpc('partners/connectors/set', { partnerId: id, connectors: ['hx-unknown'], enabled: false }), /没有这个连接器/)
    connectors.set(connectors.rows.filter(row => row.id !== 'hx-notion'))
    assert.deepEqual(await states({ partnerId: id }), [['vora', true]], 'a removed connector leaves the list')
    withdrawProduct()
    assert.deepEqual(await rpc('partners/apps', { partnerId: eva.id }), { apps: [] })
    await assert.rejects(rpc('partners/skills/set', { partnerId: id, names: ['hx-unknown'], enabled: false }), /没有这个技能/)
    await assert.rejects(rpc('partners/skills/set', { partnerId: id, names: ['hx-own-skill'], enabled: 'no' }), /布尔值/)

    // Linked projects (packages/partners/core/partners/projects.test.mjs covers both sides): the `@` picker opens nothing it lists.
    assert.deepEqual(await rpc('partners/folders/files', { chatId: id }), { files: [], truncated: false }, 'the @ picker lists nothing before a project is linked')
    await assert.rejects(rpc('partners/projects/set', { partnerId: id, projectId: 'hx-missing', linked: true }), /项目不存在/)
    const linked = await rpc('projects/create', { name: 'hx-项目甲', folders: [registered[0].path], partners: [id] })
    fs.symlinkSync(registered[1].path, join(registered[0].path, 'escape'), process.platform === 'win32' ? 'junction' : 'dir')
    const special = process.platform === 'win32' ? null : await specialFiles(registered[0].path)
    try {
      const started = performance.now()
      assert.deepEqual(await rpc('partners/folders/files', { chatId: id }), { files: [{ folder: 'hx-项目甲', path: 'README.md', kind: 'file', base: `${registered[0].path}/` }], truncated: false }, 'the @ picker lists regular files only, never a link, FIFO or socket')
      assert.ok(performance.now() - started < 1000, 'listing never opens what it skips')
    } finally { special?.close() }
    await rpc('partners/projects/set', { partnerId: id, projectId: linked.id, linked: false })

    // Context compaction (/compact): only between turns. An engine without its
    // own compaction has its context rebuilt from the timeline; the queue stays
    // held. A partner never started has nothing to compact.
    await conductor.resumeQueue(id)
    await conductor.send(id, { text: 'hx-在跑', clientId: 'hx-c2' })
    await until(() => live.sent.length === 1, 'a running turn')
    await conductor.send(id, { text: 'hx-排队', clientId: 'hx-c3' })
    await assert.rejects(rpc('partners/compact', { chatId: id }), error => error.code === 'busy' && /结束后再压缩/.test(error.message))
    assert.equal(engine.handles.length, 2, 'a refused compaction leaves the session alone')
    await rpc('partners/interrupt', { chatId: id })
    assert.equal(live.interrupts, 1)
    assert.deepEqual(await rpc('partners/compact', { chatId: id }), { compacted: true })
    assert.equal(engine.handles.length, 3)
    assert.deepEqual([conductor.queue(id).paused, conductor.queue(id).inputs.map(row => row.clientId)], [true, ['hx-c3']])
    assert.equal(registry.messages(canonicalId).at(-1).content.reason, 'compact')
    assert.deepEqual(await rpc('partners/compact', { chatId: fresh.id }), { compacted: false })
    const { isPartnerEndpoint } = await import('../packages/partners/partner-rpc.js')
    assert.deepEqual([isPartnerEndpoint('partners/compact'), isPartnerEndpoint('partners/restart')], [true, false], 'compaction replaced the restart')

    // Pause, hide, pin, delete.
    profile = await rpc('partners/pause', { partnerId: id, paused: true })
    assert.equal(profile.status, 'paused')
    await assert.rejects(conductor.send(id, { text: 'hx-暂停中' }), { code: 'partner-unavailable', message: /已暂停/ })
    await assert.rejects(conductor.resumeQueue(id), { code: 'partner-unavailable' })
    assert.equal(engine.handles[2].sent.length, 0, 'a paused partner dispatches nothing')
    profile = await rpc('partners/pause', { partnerId: id, paused: false })
    assert.equal(profile.status, 'active')
    assert.equal(conductor.queue(id).paused, true, 'what waited before the pause still waits for an explicit continue')
    await conductor.resumeQueue(id)
    await until(() => engine.handles[2].sent.length === 1, 'continuing dispatches the queue')
    engine.handles[2].finish()
    // An input held for an edit when the partner paused idle stays queued once the edit ends, until the partner is resumed.
    const held = await rpc('partners/create', { name: 'hx-test-暂停编辑' })
    await conductor.send(held.id, { text: 'hx-第一轮', clientId: 'hx-h0' })
    await until(() => engine.handles.at(-1).spec.partnerId === held.id && engine.handles.at(-1).sent.length === 1, 'the held partner runs')
    const heldHandle = engine.handles.at(-1)
    await conductor.send(held.id, { text: 'hx-编辑中的一条', clientId: 'hx-h1' })
    const [editing] = conductor.queue(held.id).inputs
    conductor.holdQueued(held.id, editing.id)
    heldHandle.finish()
    await rpc('partners/pause', { partnerId: held.id, paused: true })
    assert.equal(conductor.queue(held.id).paused, false, 'pausing an idle partner leaves the queue as it is')
    conductor.editQueued(held.id, editing.id, { text: 'hx-编辑后的一条' })
    await new Promise(resolve => setTimeout(resolve, 50))
    assert.equal(heldHandle.sent.length, 1, 'a paused partner sends nothing when the edit ends')
    await rpc('partners/pause', { partnerId: held.id, paused: false })
    await until(() => heldHandle.sent.length === 2 && heldHandle.sent[1].text === 'hx-编辑后的一条', 'resuming sends it')
    heldHandle.finish()

    await rpc('partners/hide', { partnerId: id, hidden: true })
    let roster = await rpc('partners/list', {})
    assert.deepEqual([roster.partners.some(row => row.id === id), roster.hidden.map(row => row.id)], [false, [id]])
    await rpc('partners/hide', { partnerId: id, hidden: false })
    await rpc('partners/pin', { partnerId: fresh.id, pinned: true })
    roster = await rpc('partners/list', {})
    assert.equal(roster.partners[0].id, fresh.id, 'a pinned partner comes first')
    await assert.rejects(rpc('partners/delete', { partnerId: eva.id }), { code: 'default-partner' })
    // As in Cindy, the default partner can be hidden and shown again.
    await rpc('partners/hide', { partnerId: eva.id, hidden: true })
    roster = await rpc('partners/list', {})
    assert.deepEqual([roster.partners.some(row => row.id === eva.id), roster.hidden.some(row => row.id === eva.id)], [false, true])
    await rpc('partners/hide', { partnerId: eva.id, hidden: false })
    assert.equal(registry.get(eva.id).hiddenAt, null)
    const nativeIds = registry.sessions(id).map(row => row.engineSessionId).filter(Boolean)
    assert.ok(nativeIds.length >= 3)
    // Starred and recently chosen models: one list for every partner, a model chosen again moves to the front, only listed models can be starred.
    const picksFile = join(registry.root, 'model-picks.json')
    fs.rmSync(picksFile, { force: true })
    const modelB = { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' }
    const modelA = { ...modelB, model: 'hx-model-a' }
    await assert.rejects(rpc('partners/model/set', { chatId: id, provider: 'hx-other', model: 'hx-model-a' }), /当前不可用/)
    assert.deepEqual((await rpc('partners/model', { chatId: id })).picks, { favorites: [], recent: [] }, 'a refused choice is not recent')
    await rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-b' })
    await rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-a' })
    await rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-b' })
    assert.deepEqual((await rpc('partners/model', { chatId: id })).picks.recent, [modelB, modelA], 'each model once, newest first')
    await assert.rejects(rpc('partners/model/favorite', { ...modelB, model: 'hx-missing', favorite: true }), /当前不可用/)
    await assert.rejects(rpc('partners/model/favorite', { ...modelB, favorite: 'yes' }), { code: 'bad-request' })
    assert.deepEqual((await rpc('partners/model/favorite', { ...modelA, favorite: true })).favorites, [modelA])
    assert.deepEqual((await rpc('partners/model/favorite', { ...modelB, favorite: true })).favorites, [modelB, modelA], 'a newly starred model comes first')
    assert.deepEqual((await rpc('partners/model/favorite', { ...modelA, favorite: false })).favorites, [modelB])
    assert.deepEqual((await rpc('partners/model', { chatId: eva.id })).picks, { favorites: [modelB], recent: [modelB, modelA] }, 'every partner reads the same picks')
    fs.writeFileSync(picksFile, '{ not json')
    assert.deepEqual((await rpc('partners/model', { chatId: id })).picks, { favorites: [], recent: [] }, 'a damaged file reads as empty')
    await rpc('partners/model/favorite', { ...modelB, favorite: true })
    assert.deepEqual(JSON.parse(fs.readFileSync(picksFile, 'utf8')), { favorites: [modelB], recent: [] }, 'the next change writes it whole again')

    await rpc('partners/delete', { partnerId: id })
    assert.equal(fs.existsSync(home), false)
    assert.throws(() => registry.get(id), /不存在/)
    assert.equal(registry.db.one('SELECT COUNT(*) AS n FROM partner_profile_versions WHERE partner_id = ?', id).n, 0)
    assert.equal(registry.db.one(`SELECT COUNT(*) AS n FROM sessions WHERE engine_session_id IN (${nativeIds.map(() => '?').join(',')})`, ...nativeIds).n, 0, 'the store forgets the native sessions; the engine keeps them')

    // A new conversation starts on the default model: the user's choice while it is listed, else the default engine's
    // own default or first model, else the first engine that has one. A draft somebody chose an engine or a model for stays.
    const other = Object.assign(scriptedEngine(), { id: 'hx-other' })
    conductor.attachEngine(other)
    const listing = { default: engine.catalog, other: other.catalog }
    const unlisted = async () => ({ sources: [], fallback: { provider: 'hx-signed-out', model: 'hx-model-a' }, failures: [] })
    const draft = await rpc('tasks/draft', {})
    // A task of no partner's knows the user too, and nothing else of the partners.
    assert.deepEqual(Object.keys(conductor.prompt(null, draft.id)), ['memory'])
    assert.match(conductor.prompt(null, draft.id).memory, /称呼用户为「hx-小周」。\nhx-用户资料：住在上海。/)
    assert.equal(draft.engine.id, engine.id, 'the default engine lists its default model')
    engine.catalog = unlisted
    assert.deepEqual([(await rpc('tasks/draft', {})).id, (await rpc('tasks/draft', {})).engine.id], [draft.id, other.id], 'the same draft moves to the engine that can answer')
    assert.equal((await rpc('partners/model', { chatId: draft.id })).catalog.fallback.model, 'hx-model-a')
    const proj0 = await rpc('projects/create', { name: registered[0].name, folders: [registered[0].path] })
    const proj1 = await rpc('projects/create', { name: registered[1].name, folders: [registered[1].path] })
    other.catalog = async () => { throw Error('hx down') }
    assert.equal((await rpc('tasks/draft', { projectId: proj0.id })).engine.id, engine.id, 'with no engine able to answer the draft stays on the default')
    other.catalog = listing.other
    assert.equal((await rpc('tasks/draft', { projectId: proj0.id, engine: engine.id })).engine.id, engine.id, 'an engine asked for is kept')
    assert.equal((await rpc('tasks/draft', { projectId: proj0.id })).engine.id, other.id)
    await rpc('partners/model/set', { chatId: draft.id, engine: other.id, provider: 'hx-source', model: 'hx-model-a' })
    engine.catalog = listing.default
    other.catalog = unlisted
    assert.equal((await rpc('tasks/draft', {})).engine.id, engine.id, 'while the chosen model is away a new conversation takes one that can answer')
    other.catalog = listing.other
    assert.deepEqual([(await rpc('tasks/draft', {})).engine.id, (await rpc('partners/model', { chatId: draft.id })).route.model], [other.id, 'hx-model-a'], 'and the chosen one again once it is back')
    assert.equal((await rpc('tasks/draft', { projectId: proj1.id })).engine.id, other.id)
    // The host's own default may be a model nobody can use yet; the engine then takes the first one it lists.
    const { settings } = runtime
    const adopted = []
    const bare = await engine.catalog()
    engine.catalog = async () => ({ ...bare, fallback: null })
    engine.setDefaultModel = async model => { adopted.push(model) }
    const onDefault = { engine: engine.id, provider: 'hx-source', model: 'hx-model-a' }
    assert.deepEqual(await settings.defaultModel(), { chosen: null, current: onDefault })
    assert.deepEqual(adopted, [{ provider: 'hx-source', model: 'hx-model-a' }], 'the engine runs routes without a model on the same one')
    engine.setDefaultModel = async () => { throw Error('hx read-only profile') }
    assert.deepEqual((await settings.defaultModel()).current, onDefault, 'a default that cannot be stored does not stop a new task')
    delete engine.setDefaultModel
    engine.catalog = listing.default
    // The user's choice wins on any engine, and is kept while its engine cannot run it.
    const onOther = { engine: other.id, provider: 'hx-source', model: 'hx-model-b' }
    await assert.rejects(settings.chooseDefaultModel({ ...onOther, model: 'hx-missing' }), { code: 'invalid-route' })
    assert.deepEqual((await settings.chooseDefaultModel(onOther)).current, onOther)
    assert.equal((await rpc('tasks/draft', { projectId: proj1.id })).engine.id, other.id, 'a new conversation follows the choice')
    other.catalog = async () => { throw Error('hx down') }
    assert.deepEqual(await settings.defaultModel(), { chosen: onOther, current: onDefault })
    assert.equal((await rpc('tasks/draft', { projectId: proj1.id })).engine.id, engine.id)
    other.catalog = listing.other
    assert.deepEqual((await settings.defaultModel()).current, onOther)
    engine.catalog = other.catalog = async () => ({ sources: [], fallback: null, failures: [] })
    assert.deepEqual(await settings.defaultModel(), { chosen: onOther, current: null })
    engine.catalog = listing.default
    other.catalog = listing.other
    // A draft opened before holds a move to another engine as its pending switch: it is dropped when the
    // user's latest choice is a model on the engine it runs, and kept while that choice is there.
    const proj2 = await rpc('projects/create', { name: 'hx-opened', folders: [registered[1].path] })
    const opened = (await rpc('tasks/draft', { projectId: proj2.id, engine: engine.id })).id
    registry.setEngineHandle(opened, { engine: engine.id, engineSessionId: 'hx-native', route: { engine: engine.id } })
    registry.setPendingSwitch(opened, { engine: other.id })
    const shown = async () => { await rpc('tasks/draft', { projectId: proj2.id }); return (await rpc('partners/model', { chatId: opened })).route }
    await settings.chooseDefaultModel(onDefault)
    assert.equal((await shown()).engine, engine.id, 'an opened draft follows the choice back')
    await rpc('partners/model/set', { chatId: opened, engine: other.id, provider: 'hx-source', model: 'hx-model-a' })
    assert.deepEqual([(await shown()).engine, (await shown()).model], [other.id, 'hx-model-a'], 'a model chosen on the other engine is kept')
    // A new conversation starts with what the user last chose in any conversation: model, effort, engine and permission.
    // Choosing in the empty one leaves no note, so it stays the draft it is; a partner's own model is not such a choice.
    const LAST = ['engine', 'provider', 'model', 'reasoningEffort', 'permission']
    const start = async (payload = {}) => {
      const { id: chatId } = await rpc('tasks/draft', payload)
      const { route } = await rpc('partners/model', { chatId })
      return { chatId, route: Object.fromEntries(LAST.flatMap(key => route[key] ? [[key, route[key]]] : [])) }
    }
    const { chatId: begun } = await start()
    const picked = { engine: engine.id, provider: 'hx-source', model: 'hx-model-b', reasoningEffort: 'high' }
    await rpc('partners/model/set', { chatId: begun, ...picked })
    await rpc('partners/permission/set', { chatId: begun, mode: 'full' })
    assert.deepEqual(registry.messages(begun), [], 'choosing in a new conversation writes nothing into it')
    assert.deepEqual(await start(), { chatId: begun, route: { ...picked, permission: 'full' } })
    assert.deepEqual((await start({ projectId: proj2.id })).route, { ...picked, permission: 'full' }, 'every new conversation takes it, one opened before too')
    registry.appendMessage(begun, { role: 'user', content: { text: 'hx-写了' }, source: 'user' })
    const second = await start()
    assert.notEqual(second.chatId, begun)
    assert.deepEqual(second.route, { ...picked, permission: 'full' })
    const keeper = registry.create({ name: 'hx-记着自己的' })
    await rpc('partners/model/set', { chatId: keeper.id, engine: engine.id, provider: 'hx-source', model: 'hx-model-a' })
    assert.deepEqual((await start()).route, second.route, 'a partner keeps its model to itself')
    // Moving a new conversation to another engine keeps the mode; in a written one that engine asks again.
    await rpc('partners/model/set', { chatId: second.chatId, engine: other.id, provider: 'hx-source', model: 'hx-model-a' })
    assert.deepEqual((await start()).route, { engine: other.id, provider: 'hx-source', model: 'hx-model-a', permission: 'full' })
    await rpc('partners/model/set', { chatId: begun, engine: other.id, provider: 'hx-source', model: 'hx-model-b' })
    assert.equal((await rpc('partners/model', { chatId: begun })).route.permission, undefined)
    assert.deepEqual((await start()).route, { engine: other.id, provider: 'hx-source', model: 'hx-model-b', permission: 'full' })
    // An engine without that mode asks; so does the user's latest word.
    other.permissionModes = async () => ['ask']
    await rpc('partners/model/set', { chatId: begun, engine: engine.id, provider: 'hx-source', model: 'hx-model-a' })
    await rpc('partners/model/set', { chatId: begun, engine: other.id, provider: 'hx-source', model: 'hx-model-a' })
    assert.equal((await start()).route.permission, undefined)
    await rpc('partners/permission/set', { chatId: second.chatId, mode: 'ask' })
    await settings.chooseDefaultModel(onDefault)
    assert.deepEqual((await start()).route, onDefault, 'the default chosen in the settings is the latest choice too')
    // An effort the model lost, and a file nobody can read, leave the rest working.
    settings.lastChoice.noteModel({ ...onDefault, reasoningEffort: 'hx-gone' })
    assert.deepEqual((await start()).route, onDefault)
    fs.writeFileSync(join(registry.root, 'last-choice.json'), '{ not json')
    assert.deepEqual(settings.lastChoice.read(), { model: null, permission: null })
    assert.equal((await start()).route.engine, engine.id)
    fs.writeFileSync(join(registry.root, 'default-model.json'), '{ not json')
    assert.equal((await settings.defaultModel()).chosen, null, 'a damaged file reads as no choice')
  } finally {
    await runtime.close()
    isolation.remove()
  }
}
