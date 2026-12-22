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
  const runtime = await settingsRuntime(join(isolation.pluginsHome, 'assistant'))
  const { registry, conductor, engine, registered, rpc } = runtime
  try {
    // Creation: a name is all it takes; a name another partner holds is refused however it is spelled.
    const eva = registry.create({ name: 'Vora', kind: 'default' })
    for (const name of [' vora', 'ＶＯＲＡ', 'Vora​']) await assert.rejects(rpc('partners/create', { name }), { code: 'duplicate-name', message: /已有同名伙伴「Vora」/ }, name)
    await assert.rejects(rpc('partners/create', { name: '   ' }), /不能为空/)
    await assert.rejects(rpc('partners/create', { name: 'x', soul: 'y' }), /不接受参数 soul/)
    const created = await rpc('partners/create', { name: 'hx-test-新' })
    assert.equal(created.name, 'hx-test-新')
    assert.deepEqual((await rpc('partners/list', {})).partners.map(row => row.name), ['Vora', 'hx-test-新'])
    const id = created.id
    const home = registry.home(id).root
    assert.equal(fs.readFileSync(join(home, 'SOUL.md'), 'utf8'), fs.readFileSync(new URL('../packages/partners/core/partners/default-soul.md', import.meta.url), 'utf8'))

    // Profile edits name the version they were made against; each change is one version more.
    let profile = await rpc('partners/profile', { partnerId: id })
    assert.equal(profile.version, 1)
    profile = await rpc('partners/profile/update', { partnerId: id, expectedVersion: 1, description: 'hx 简介' })
    assert.equal(profile.version, 2)
    await assert.rejects(rpc('partners/profile/update', { partnerId: id, expectedVersion: 1, name: 'hx-test-旧版' }), { code: 'version-conflict' })
    await assert.rejects(rpc('partners/profile/update', { partnerId: id, expectedVersion: 2, name: 'vora' }), { code: 'duplicate-name' })
    await assert.rejects(rpc('partners/profile/update', { partnerId: id, expectedVersion: 2, color: 'x' }), /不接受参数 color/)
    profile = await rpc('partners/profile/update', { partnerId: id, expectedVersion: 2, soul: 'hx-性格：慢慢说。' })
    assert.deepEqual([profile.version, profile.soul, fs.readFileSync(join(home, 'SOUL.md'), 'utf8')], [3, 'hx-性格：慢慢说。', 'hx-性格：慢慢说。'])
    assert.equal(registry.version(id, 3).soul, 'hx-性格：慢慢说。')

    // Avatars: a gallery face is a value; an upload lives in the partner home under avatars/, only the current one kept.
    profile = await rpc('partners/profile/update', { partnerId: id, expectedVersion: 3, avatar: 'gallery:tabby' })
    assert.equal(profile.avatar, 'gallery:tabby')
    for (const avatar of ['gallery:../x', 'https://x/a.png', `upload:${'0'.repeat(64)}.png`]) {
      await assert.rejects(rpc('partners/profile/update', { partnerId: id, expectedVersion: profile.version, avatar }), /头像/, avatar)
    }
    await assert.rejects(rpc('partners/avatar/upload', { partnerId: id, expectedVersion: profile.version, mediaType: 'image/gif', data: PNG }), /PNG、JPEG 与 WebP/)
    await assert.rejects(rpc('partners/avatar/upload', { partnerId: id, expectedVersion: profile.version, mediaType: 'image/png', data: '@@' }), /base64/)
    profile = await rpc('partners/avatar/upload', { partnerId: id, expectedVersion: profile.version, mediaType: 'image/png', data: PNG })
    const firstUpload = profile.avatar.slice('upload:'.length)
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [firstUpload], 'the upload is kept in the partner home')
    assert.equal((await rpc('partners/avatar', { partnerId: id })).data, PNG)
    profile = await rpc('partners/avatar/upload', { partnerId: id, expectedVersion: profile.version, mediaType: 'image/png', data: PNG_2 })
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [profile.avatar.slice('upload:'.length)], 'a replaced upload is removed')
    await assert.rejects(rpc('partners/avatar/upload', { partnerId: id, expectedVersion: 1, mediaType: 'image/png', data: PNG }), { code: 'version-conflict' })
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [profile.avatar.slice('upload:'.length)], 'a refused upload leaves no file behind')
    profile = await rpc('partners/profile/update', { partnerId: id, expectedVersion: profile.version, avatar: '' })
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [], 'going back to the default look removes the upload')

    // Memory: entries listed apart from USER.md, edited against their revision, cleared without touching USER.md.
    const memory = registry.memory(id)
    memory.write({ type: 'user', name: 'tea', title: 'hx-喜欢茶', body: '用户喜欢喝茶。' })
    memory.write({ type: 'feedback', name: 'brief', title: 'hx-回答简短', body: '回答要简短。' })
    await rpc('partners/memory/user', { partnerId: id, text: 'hx-用户资料：住在上海。' })
    let page = await rpc('partners/memory', { partnerId: id })
    assert.deepEqual([page.entries.map(entry => entry.filename), page.user], [['user_tea.md', 'feedback_brief.md'], 'hx-用户资料：住在上海。'])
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
    const userDigest = md5(join(home, 'memories/USER.md'))
    const memoryVersion = registry.get(id).version
    page = await rpc('partners/memory/enabled', { partnerId: id, enabled: false })
    assert.deepEqual([page.enabled, page.entries.map(entry => entry.filename), registry.get(id).version], [false, ['user_tea.md'], memoryVersion + 1])
    assert.ok(!conductor.prompt(id).memory.includes('<memory-index>') && conductor.prompt(id).memory.includes('hx-用户资料：住在上海。'))
    const offTools = partnerTools(registry, id, () => [], () => {}).map(tool => tool.name)
    assert.ok(!offTools.some(name => name.startsWith('memory_')) && offTools.includes('skill_save') && offTools.includes('history_search'), offTools.join(','))
    page = await rpc('partners/memory/enabled', { partnerId: id, enabled: true })
    assert.equal(page.enabled, true)
    assert.ok(conductor.prompt(id).memory.includes('[user_tea.md] hx-喜欢茶'))
    assert.equal(md5(join(home, 'memories/USER.md')), userDigest)

    // Its own skills: saved from chat by skill_save into skills/, listed as its own, deleted from the settings.
    let refreshed = 0
    const saveTool = partnerTools(registry, id, () => [], () => { refreshed += 1 }).find(tool => tool.name === 'skill_save')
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
    skills = (await rpc('partners/skills/set', { partnerId: id, name: 'hx-own-skill', enabled: false })).skills
    assert.equal(skills.find(skill => skill.name === 'hx-own-skill').enabled, false)
    assert.deepEqual([live.refreshes, live.spec.skills().enabled, live.spec.skills().disabled], [1, [], ['hx-own-skill']])
    await rpc('partners/skills/set', { partnerId: id, name: 'hx-shared-skill', enabled: false })
    await rpc('partners/skills/set', { partnerId: id, name: 'hx-own-skill', enabled: true })
    assert.deepEqual([live.spec.skills().enabled.map(skill => skill.name), live.spec.skills().disabled], [['hx-own-skill'], ['hx-shared-skill']])
    // The capability page: a partner's own tools always, the engine's own once its session is open,
    // the products' tools and skills only on Vora's main task.
    let toolView = await rpc('partners/tools', { partnerId: id })
    assert.ok(toolView.own.some(tool => tool.name === 'memory_list' && tool.description) && toolView.own.some(tool => tool.name === 'self_profile'))
    assert.deepEqual([toolView.products, toolView.native], [[], { tools: [{ name: 'hx_native_tool', description: '引擎自带的桩工具。' }] }])
    const productSkill = join(isolation.pluginsHome, 'hx-product/hx-product-skill')
    fs.mkdirSync(productSkill, { recursive: true })
    fs.writeFileSync(join(productSkill, 'SKILL.md'), '---\nname: hx-product-skill\ndescription: 产品带来的技能\n---\n正文\n')
    const withdrawProduct = conductor.products.provide('hx-产品', { tools: [{ name: 'hx_product_tool', description: '产品工具。', parameters: { type: 'object', properties: {} }, execute: () => ({}) }], skills: [productSkill] })
    assert.deepEqual((await rpc('partners/tools', { partnerId: id })).products, [], 'another partner gets no product tools')
    assert.equal((await rpc('partners/skills', { chatId: id })).skills.some(skill => skill.origin === 'product'), false)
    toolView = await rpc('partners/tools', { partnerId: eva.id })
    assert.deepEqual([toolView.products, toolView.native], [[{ owner: 'hx-产品', tools: [{ name: 'hx_product_tool', description: '产品工具。' }], skills: [{ name: 'hx-product-skill', description: '产品带来的技能' }] }], null], 'Vora\'s main task lists the products; her engine\'s own tools wait for an open session')
    assert.deepEqual((await rpc('partners/skills', { chatId: eva.id })).skills.filter(skill => skill.origin === 'product').map(skill => [skill.name, skill.enabled]), [['hx-product-skill', true]])
    assert.throws(() => conductor.products.provide('hx-重名', { tools: [{ name: 'hx_product_tool', description: 'x', parameters: { type: 'object' }, execute() {} }] }), /重名/)
    assert.throws(() => conductor.products.provide('hx-坏技能', { skills: [join(isolation.pluginsHome, 'hx-product/Bad_Name')] }), /不是有效的技能名/)
    withdrawProduct()
    assert.deepEqual((await rpc('partners/tools', { partnerId: eva.id })).products, [])
    await assert.rejects(rpc('partners/skills/set', { partnerId: id, name: 'hx-unknown', enabled: false }), /没有这个技能/)
    await assert.rejects(rpc('partners/skills/set', { partnerId: id, name: 'hx-own-skill', enabled: 'no' }), /布尔值/)

    // Linked projects: registered ones only, written to workbench.json, named in the prompt, readable inside the project only.
    let projects = (await rpc('partners/projects', { chatId: id })).projects
    assert.deepEqual(projects.map(row => [row.name, row.linked]), [['hx-项目甲', false], ['hx-项目乙', false]])
    assert.deepEqual(await rpc('partners/projects/files', { chatId: id }), { files: [], truncated: false }, 'the @ picker lists nothing before a project is linked')
    await assert.rejects(rpc('partners/projects/set', { partnerId: id, path: '/etc', linked: true }), /没有登记/)
    projects = (await rpc('partners/projects/set', { partnerId: id, path: registered[0].path, linked: true })).projects
    assert.deepEqual(projects.map(row => row.linked), [true, false])
    assert.deepEqual(JSON.parse(fs.readFileSync(join(home, 'workbench.json'), 'utf8')).directories.map(row => [row.path, row.name]), [[registered[0].path, 'hx-项目甲']])
    assert.ok(conductor.prompt(id).memory.includes(`- hx-项目甲：${registered[0].path}`) && !conductor.prompt(id).memory.includes('hx-项目乙'))
    const tools = Object.fromEntries(live.spec.tools().map(tool => [tool.name, tool]))
    assert.deepEqual(await tools.project_list.execute({}), { projects: [{ name: 'hx-项目甲', path: registered[0].path }] })
    assert.equal((await tools.project_read.execute({ project: 'hx-项目甲', path: 'README.md' })).text, 'hx 项目甲的说明\n')
    assert.deepEqual((await tools.project_read.execute({ project: 'hx-项目甲' })).entries, [{ name: 'README.md', kind: 'file' }])
    await assert.rejects(tools.project_read.execute({ project: 'hx-项目乙', path: 'README.md' }), /没有关联/)
    await assert.rejects(tools.project_read.execute({ project: 'hx-项目甲', path: '../b' }), /只能读取关联项目目录里的内容/)
    await assert.rejects(tools.project_read.execute({ project: 'hx-项目甲', path: registered[1].path }), /相对于项目根目录/)
    fs.symlinkSync(registered[1].path, join(registered[0].path, 'escape'))
    await assert.rejects(tools.project_read.execute({ project: 'hx-项目甲', path: 'escape' }), /只能读取关联项目目录里的内容/)
    // Only regular files are opened: anything else is refused at once, so a FIFO cannot stall the Host and every partner in it.
    const special = await specialFiles(registered[0].path)
    try {
      for (const path of special.names) {
        const started = performance.now()
        await assert.rejects(tools.project_read.execute({ project: 'hx-项目甲', path }), { code: 'not-a-file' }, path)
        assert.ok(performance.now() - started < 1000, `${path} is refused without waiting`)
      }
      const listing = Object.fromEntries((await tools.project_read.execute({ project: 'hx-项目甲' })).entries.map(entry => [entry.name, entry.kind]))
      assert.deepEqual(listing, { 'README.md': 'file', escape: 'link', 'hx-pipe': 'other', 'hx-pipe-link': 'link', 'hx.sock': 'other' }, 'a listing tells what project_read will not open')
      const started = performance.now()
      assert.deepEqual(await rpc('partners/projects/files', { chatId: id }), { files: [{ project: 'hx-项目甲', path: 'README.md', kind: 'file', base: 'hx-项目甲/' }], truncated: false }, 'the @ picker lists regular files only, never a link, FIFO or socket')
      assert.ok(performance.now() - started < 1000, 'listing never opens what it skips')
    } finally { special.close() }
    // A device, through a project registered at /dev for this check only.
    registered.push({ id: 'w-dev', name: 'hx-设备', path: '/dev' })
    await rpc('partners/projects/set', { partnerId: id, path: '/dev', linked: true })
    await assert.rejects(tools.project_read.execute({ project: 'hx-设备', path: 'null' }), { code: 'not-a-file' })
    // A link whose project is no longer registered is neither named nor read; the settings still list it for removal.
    registered.pop()
    assert.deepEqual((await tools.project_list.execute({})).projects.map(row => row.name), ['hx-项目甲'])
    await assert.rejects(tools.project_read.execute({ project: 'hx-设备', path: '.' }), /没有关联/)
    assert.ok((await rpc('partners/projects/files', { chatId: id })).files.every(row => row.project === 'hx-项目甲'), 'nor listed for @')
    assert.ok(!conductor.prompt(id).memory.includes('hx-设备'))
    assert.deepEqual((await rpc('partners/projects', { chatId: id })).projects.find(row => row.path === '/dev'), { name: 'hx-设备', path: '/dev', linked: true, registered: false, fixed: false, base: 'hx-设备/' })
    await rpc('partners/projects/set', { partnerId: id, path: '/dev', linked: false })
    // Nor is a link written into workbench.json by other means than the settings.
    const workbench = fs.readFileSync(join(home, 'workbench.json'), 'utf8')
    fs.writeFileSync(join(home, 'workbench.json'), JSON.stringify({ directories: [...JSON.parse(workbench).directories, { path: '/', name: 'hx-根' }] }))
    await assert.rejects(tools.project_read.execute({ project: 'hx-根', path: 'etc/hosts' }), /没有关联/)
    fs.writeFileSync(join(home, 'workbench.json'), workbench)
    fs.writeFileSync(join(home, 'workbench.json'), '{broken')
    await assert.rejects(rpc('partners/projects/set', { partnerId: id, path: registered[1].path, linked: true }), /已损坏/)
    assert.equal(fs.readFileSync(join(home, 'workbench.json'), 'utf8'), '{broken', 'a damaged workbench.json is never overwritten')
    assert.ok(!conductor.prompt(id).memory.includes('linked-projects'))
    fs.writeFileSync(join(home, 'workbench.json'), JSON.stringify({ directories: [{ path: registered[0].path, addedAt: 'x' }], note: 'hx-kept' }))
    await rpc('partners/projects/set', { partnerId: id, path: registered[0].path, linked: false })
    assert.deepEqual(JSON.parse(fs.readFileSync(join(home, 'workbench.json'), 'utf8')), { directories: [], note: 'hx-kept' }, 'fields this version does not know are kept')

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
    assert.equal((await rpc('tasks/draft', {})).engine.id, other.id, 'a draft whose model was chosen stays where it was chosen')
    assert.equal((await rpc('tasks/draft', { projectId: proj1.id })).engine.id, engine.id)
    other.catalog = listing.other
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
    assert.equal((await rpc('tasks/draft', { projectId: proj1.id })).engine.id, other.id, 'an untouched draft follows the choice')
    other.catalog = async () => { throw Error('hx down') }
    assert.deepEqual(await settings.defaultModel(), { chosen: onOther, current: onDefault })
    assert.equal((await rpc('tasks/draft', { projectId: proj1.id })).engine.id, engine.id)
    other.catalog = listing.other
    assert.deepEqual((await settings.defaultModel()).current, onOther)
    engine.catalog = other.catalog = async () => ({ sources: [], fallback: null, failures: [] })
    assert.deepEqual(await settings.defaultModel(), { chosen: onOther, current: null })
    engine.catalog = listing.default
    other.catalog = listing.other
    // A draft opened before holds a move to another engine as its pending switch: one nobody chose a model for is
    // dropped when the default returns, and a model the user chose there is kept.
    const proj2 = await rpc('projects/create', { name: 'hx-opened', folders: [registered[1].path] })
    const opened = (await rpc('tasks/draft', { projectId: proj2.id, engine: engine.id })).id
    registry.setEngineHandle(opened, { engine: engine.id, engineSessionId: 'hx-native', route: { engine: engine.id } })
    registry.setPendingSwitch(opened, { engine: other.id })
    const shown = async () => { await rpc('tasks/draft', { projectId: proj2.id }); return (await rpc('partners/model', { chatId: opened })).route }
    await settings.chooseDefaultModel(onDefault)
    assert.equal((await shown()).engine, engine.id, 'an opened draft follows the default back')
    await rpc('partners/model/set', { chatId: opened, engine: other.id, provider: 'hx-source', model: 'hx-model-a' })
    assert.deepEqual([(await shown()).engine, (await shown()).model], [other.id, 'hx-model-a'], 'a model chosen on the other engine is kept')
    fs.writeFileSync(join(registry.root, 'default-model.json'), '{ not json')
    assert.equal((await settings.defaultModel()).chosen, null, 'a damaged file reads as no choice')
  } finally {
    await runtime.close()
    isolation.remove()
  }
}
