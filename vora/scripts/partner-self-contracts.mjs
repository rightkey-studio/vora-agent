import { partnerTools } from '../packages/partners/core/engine/tools.js'
import { EVA_PORTRAIT, galleryFace } from '../packages/partners/core/partners/avatar-gallery.js'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { join } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { PNG, settingsRuntime, until } from './partner-settings-fixture.mjs'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

// What a partner sees and changes of itself through self_profile and
// self_profile_update: the same profile, avatar, model and skills the
// settings show, every change through the settings' own write service, and
// nothing changed when a change is refused.
export async function checkSelfContracts() {
  const isolation = createCheckEnvironment('check-partner-self-contracts')
  const runtime = await settingsRuntime(join(isolation.dataHome, 'assistant'))
  const { registry, conductor, settings, engine, registered } = runtime
  const scratch = join(isolation.dataHome, 'hx-images')
  fs.mkdirSync(scratch, { recursive: true })
  try {
    const eva = registry.create({ name: 'Vora', kind: 'default' })
    const custom = registry.create({ name: 'hx-test-自己' })
    const toolsOf = id => Object.fromEntries(partnerTools(registry, id, () => {}, settings).map(tool => [tool.name, tool]))
    const evaTools = toolsOf(eva.id)
    const tools = toolsOf(custom.id)
    const read = async (id = custom.id, args = {}) => (id === eva.id ? evaTools : tools).self_profile.execute(args)
    const update = async args => tools.self_profile_update.execute({ version: registry.get(custom.id).version, ...args })

    // A live session is composed with both tools, as with every other partner tool.
    await conductor.send(custom.id, { text: 'hx 你好' })
    await until(() => engine.handles.length === 1, 'session opened')
    const sessionTools = engine.handles[0].spec.tools().map(tool => tool.name)
    for (const name of ['self_profile', 'self_profile_update']) assert.ok(sessionTools.includes(name), `${name} is mounted`)
    engine.handles[0].finish()

    // Vora without an avatar of her own sees the portrait the client shows, as a real file.
    const evaView = await read(eva.id)
    assert.equal(evaView.avatar.kind, 'eva')
    assert.equal(evaView.avatar.mediaType, 'image/webp')
    assert.ok(fs.readFileSync(evaView.avatar.path).equals(Buffer.from(EVA_PORTRAIT.data, 'base64')), 'the portrait bytes the client draws')
    assert.ok(evaView.avatar.path.startsWith(join(registry.home(eva.id).root, 'avatars')))
    assert.equal(evaView.defaultPartner, true)
    // Another partner without one has no picture at all.
    let view = await read()
    assert.deepEqual(view.avatar, { kind: 'placeholder', name: '没有头像，界面显示通用占位图标' })
    assert.equal(view.model.engine, 'hx-scripted')
    assert.equal(view.model.modelName, '引擎默认模型')
    assert.equal(view.model.workMode, '标准')
    assert.equal(view.memoryEnabled, true)
    assert.deepEqual(view.systemAbilities, [{ name: '拉群', leave: '先问我' }, { name: '新建对话', leave: '先问我' }, { name: '新建项目', leave: '先问我' }, { name: '新建伙伴', leave: '先问我' }, { name: '设定时任务', leave: '先问我' }])
    assert.deepEqual(view.skills, [{ name: 'hx-shared-skill', origin: 'shared', enabled: true, description: '共享的测试技能' }])
    assert.deepEqual([view.projects, view.apps], [[], []])
    assert.equal(view.models, undefined, 'models only when asked')

    // A stale version, an unknown field or nothing to change is refused and changes nothing.
    const before = registry.get(custom.id).version
    await assert.rejects(tools.self_profile_update.execute({ version: before - 1, name: 'hx-test-旧' }), { code: 'version-conflict' })
    await assert.rejects(update({ partnerId: eva.id, name: 'hx-test-越权' }), { code: 'invalid-arguments' })
    await assert.rejects(update({}), { code: 'invalid-arguments', message: /没有要改的项/ })
    await assert.rejects(update({ name: 'ＶＯＲＡ' }), { code: 'duplicate-name' })
    assert.equal(registry.get(custom.id).version, before)

    // Name, job, responsibilities and SOUL as one profile version; the job reaches the next model request.
    let result = await update({ name: 'hx-test-新名', job_title: 'hx 秘书', description: 'hx 写周报的伙伴', soul: '# hx 新性格\n' })
    assert.deepEqual(result.applied, ['名字', '岗位', '岗位职责', '性格'])
    assert.equal(registry.get(custom.id).version, before + 1)
    assert.equal(registry.home(custom.id).readSoul(), '# hx 新性格\n')
    assert.equal(result.profile.jobTitle, 'hx 秘书')
    assert.match(conductor.prompt(custom.id).persona, /你的岗位是「hx 秘书」。\n\n<profile-description>\nhx 写周报的伙伴\n<\/profile-description>/)
    assert.doesNotMatch(conductor.prompt(eva.id).persona, /你的岗位是|<profile-description>/, 'what is empty adds nothing')

    // A gallery face becomes a file; default clears the avatar again.
    result = await update({ avatar: 'mochi' })
    assert.equal(registry.get(custom.id).avatar, 'gallery:mochi')
    assert.equal(result.profile.avatar.kind, 'gallery')
    assert.equal(result.profile.avatar.name, '阿柴')
    assert.equal(fs.readFileSync(result.profile.avatar.path).toString('base64'), galleryFace('mochi').data, 'the file is the face the interface shows')
    await update({ avatar: 'default' })
    assert.equal(registry.get(custom.id).avatar, '')
    assert.equal(fs.existsSync(result.profile.avatar.path), false, 'a face no longer used is pruned')
    await assert.rejects(update({ avatar: 'missing-face' }), { code: 'invalid-avatar' })

    // The newest image the user sent, refused when there is none.
    await assert.rejects(update({ avatar: 'latest-image' }), { code: 'not-found' })
    await conductor.send(custom.id, { text: 'hx 用这张当头像', images: [{ mediaType: 'image/png', data: PNG }] })
    await until(() => engine.handles[0].sent.length === 2, 'the image delivered')
    result = await update({ avatar: 'latest-image' })
    assert.match(registry.get(custom.id).avatar, /^upload:[0-9a-f]{64}\.png$/)
    assert.equal(result.profile.avatar.kind, 'upload')
    assert.equal(fs.readFileSync(result.profile.avatar.path).toString('base64'), PNG)

    // An image file on this computer: only an absolute path to a regular PNG, JPEG or WebP file within the size limit.
    const file = join(scratch, 'hx-face.webp')
    fs.writeFileSync(file, Buffer.from(EVA_PORTRAIT.data, 'base64'))
    result = await update({ avatar: file })
    assert.match(registry.get(custom.id).avatar, /^upload:[0-9a-f]{64}\.webp$/, 'the type comes from the bytes')
    const kept = registry.get(custom.id).avatar
    fs.writeFileSync(join(scratch, 'hx-text.png'), 'not an image')
    const windows = process.platform === 'win32'
    fs.symlinkSync(windows ? scratch : file, join(scratch, 'hx-link.webp'), windows ? 'junction' : 'file')
    // Over the avatar limit with no host to shrink it (check-partner-avatar-fit has one), and over what is offered at all.
    fs.writeFileSync(join(scratch, 'hx-big.png'), Buffer.concat([PNG_SIGNATURE, Buffer.alloc(2 * 1024 * 1024)]))
    fs.writeFileSync(join(scratch, 'hx-huge.png'), Buffer.concat([PNG_SIGNATURE, Buffer.alloc(10 * 1024 * 1024)]))
    if (!windows) {
      const pipe = join(scratch, 'hx-pipe.png')
      execFileSync('mkfifo', [pipe])
      await assert.rejects(update({ avatar: pipe }), { code: 'invalid-attachment' })
    }
    for (const [path, code] of [['hx-face.webp', 'invalid-avatar'], [join(scratch, 'hx-text.png'), 'invalid-avatar'], [join(scratch, 'hx-link.webp'), 'unsafe-path'], [join(scratch, 'hx-big.png'), 'avatar-too-large'], [join(scratch, 'hx-huge.png'), 'attachment-too-large'], [scratch, 'invalid-attachment'], [join(scratch, 'hx-none.png'), 'not-found']]) {
      await assert.rejects(update({ avatar: path }), { code }, path)
    }
    assert.equal(registry.get(custom.id).avatar, kept, 'a refused image leaves the avatar as it was')
    const home = registry.home(custom.id)
    const stored = join(home.root, 'avatars', kept.slice('upload:'.length))
    fs.rmSync(stored)
    fs.symlinkSync(windows ? scratch : file, stored, windows ? 'junction' : 'file')
    assert.throws(() => home.avatars.read(kept), { code: 'unsafe-path' })
    // An upload gone from disk is reported in the profile instead of failing the read.
    fs.unlinkSync(stored)
    view = await read()
    assert.equal(view.avatar.kind, 'upload')
    assert.match(view.avatar.unavailable, /已不存在/)

    // Models of the engine it runs on, with the efforts of the current one.
    await assert.rejects(update({ reasoning_effort: 'high' }), { code: 'invalid-route', message: /同时给出 provider 和 model/ })
    result = await update({ provider: 'hx-source', model: 'hx-model-a' })
    assert.deepEqual(result.profile.model.reasoningEffort, { id: null, name: '模型默认', source: '这个模型没有声明默认档位' })
    result = await update({ provider: 'hx-source', model: 'hx-model-b' })
    assert.deepEqual(result.profile.model.reasoningEffort, { id: 'low', name: '低', source: '模型默认' }, 'no chosen effort reads as the model default the composer shows')
    result = await update({ provider: 'hx-source', model: 'hx-model-b', reasoning_effort: 'high' })
    assert.deepEqual(result.applied, ['模型'])
    view = await read(custom.id, { include_models: true })
    assert.deepEqual([view.model.model, view.model.modelName, view.model.reasoningEffort], ['hx-model-b', '桩模型乙', { id: 'high', name: '高', source: '伙伴设置' }])
    assert.deepEqual(view.models.sources[0].models.map(row => row.model), ['hx-model-a', 'hx-model-b'])
    assert.deepEqual(view.models.currentModelEfforts.map(row => row.id), ['low', 'high'])
    await assert.rejects(update({ reasoning_effort: 'hx-none' }), { code: 'invalid-route' })
    await assert.rejects(update({ provider: 'hx-other', model: 'hx-model-a' }), { code: 'invalid-route' })
    assert.equal(settings.routeView(custom.id).route.reasoningEffort, 'high', 'refused routes leave the route as it was')

    // Skills: shared ones are switched, only its own are deleted.
    result = await update({ disable_skills: ['hx-shared-skill'] })
    assert.deepEqual(result.profile.skills.map(skill => [skill.name, skill.enabled]), [['hx-shared-skill', false]])
    await assert.rejects(update({ delete_skills: ['hx-shared-skill'] }), { code: 'not-found' })
    await update({ enable_skills: ['hx-shared-skill'] })
    await assert.rejects(update({ enable_skills: ['hx-missing'] }), { code: 'not-found' })

    // How far it reaches is the user's to decide: no argument links a project or switches an App.
    for (const args of [{ link_projects: ['hx-项目甲'] }, { enable_apps: ['hx-app'] }]) await assert.rejects(update(args), { code: 'invalid-arguments' })

    // A later step failing says what already took effect.
    await assert.rejects(update({ description: 'hx 改到一半', model: 'hx-missing' }), { code: 'invalid-route', message: /^已生效：岗位职责；之后的改动没有完成：/ })
    assert.equal(registry.get(custom.id).description, 'hx 改到一半')
    assert.equal(registry.get(eva.id).name, 'Vora', 'nothing reached the other partner')
  } finally {
    await runtime.close()
    isolation.remove()
  }
}
