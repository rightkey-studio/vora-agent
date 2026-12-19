// 技能地图 Host：扫描、关系、归类、更新判断、安装卸载与回收站、RPC 校验和伙伴工具。
// 全部在临时 HOME 里运行，不碰真实的技能目录和插件数据。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'skill-map-')))
process.env.HOME = HOME
process.env.USERPROFILE = HOME
process.env.DSH_HOME = path.join(HOME, '.dsh')
process.env.DSH_PLUGINS_HOME = path.join(HOME, '.dsh-plugins')
const { install, link, makeTrash, parse } = await import('../packages/app-skill-map/manage.js')
const { full, splitProjectRoots, tilde } = await import('../packages/app-skill-map/paths.js')
const { relate, scan } = await import('../packages/app-skill-map/scan.js')
const { digest, judge, missing, sum } = await import('../packages/app-skill-map/updates.js')
const { classify } = await import('../packages/app-skill-map/classify.js')
const { SkillMap } = await import('../packages/app-skill-map/service.js')
const { createRpcHandler } = await import('../packages/app-skill-map/rpc.js')
const { createAssistantTools } = await import('../packages/app-skill-map/tools.js')
const { createSkillMapApp } = await import('../packages/app-skill-map/index.mjs')
const { createSkillMap } = await import('../apps/host/skill-map/index.mjs')
const { layout, settle } = await import('../packages/app-skill-map/ui/engine/layout.js')

const DATA = path.join(HOME, 'data'), trash = makeTrash(DATA), LOCK = path.join(HOME, '.agents/.skill-lock.json')
const at = (agent, n) => path.join(HOME, agent === 'vora' ? '.dsh/skills' : `.${agent}/skills`, n)
const make = (dir, text = '---\nname: x\n---\n') => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'SKILL.md'), text) }
const locked = () => Object.keys(JSON.parse(fs.readFileSync(LOCK)).skills)
test.after(() => fs.rmSync(HOME, { recursive: true }))

test('卸载进回收站，恢复后文件、链接、安装记录都回来', () => {
  make(at('agents', 'a')); fs.writeFileSync(LOCK, JSON.stringify({ version: 3, skills: { a: { source: 'o/r' }, b: {} } }))
  link(at('agents', 'a'), 'claude', 'a')
  const id = trash.take([at('agents', 'a'), at('claude', 'a')], 'a')
  assert.equal(fs.existsSync(at('agents', 'a')), false); assert.equal(fs.lstatSync(at('claude', 'a'), { throwIfNoEntry: false }), undefined)
  assert.deepEqual(locked(), ['b']); assert.equal(trash.list()[0].title, 'a')
  trash.restore(id)
  assert.ok(fs.existsSync(path.join(at('claude', 'a'), 'SKILL.md'))); assert.deepEqual(locked().sort(), ['a', 'b'])
  assert.equal(trash.list().length, 0); assert.throws(() => trash.restore(id), /已经恢复过/)
})

test('还有链接指着它时，不让单独移走本体', () => {
  assert.throws(() => trash.take([at('agents', 'a')], 'a'), /Claude 里的是指向这一份的链接/)
  assert.ok(fs.existsSync(at('agents', 'a')))
})

test('能装到 Vora Agent 的技能目录', () => {
  link(at('agents', 'a'), 'vora', 'a')
  assert.ok(fs.existsSync(path.join(at('vora', 'a'), 'SKILL.md')))
  assert.throws(() => trash.take([at('agents', 'a')], 'a'), /Vora Agent/)
  trash.take([at('vora', 'a')], 'a 从 Vora Agent 移除')
  assert.equal(fs.lstatSync(at('vora', 'a'), { throwIfNoEntry: false }), undefined)
})

test('项目里的本体只移走链接', () => {
  const real = path.join(HOME, 'github/p'); make(real); link(real, 'codex', 'p')
  trash.take([at('codex', 'p')], 'p'); assert.ok(fs.existsSync(path.join(real, 'SKILL.md')))
})

test('原位置被占时不恢复，也不覆盖', () => {
  make(at('codex', 'q'), '旧'); const id = trash.take([at('codex', 'q')], 'q'); make(at('codex', 'q'), '新')
  assert.throws(() => trash.restore(id), /同名/); assert.equal(fs.readFileSync(at('codex', 'q') + '/SKILL.md', 'utf8'), '新')
  assert.throws(() => trash.restore('../..'), /找不到/)
})

test('已有同名时不安装；文件没下齐时什么都不动', async () => {
  const job = { stage: path.join(HOME, 'stage'), src: { type: 'site', base: 'https://s.test', root: 'https://s.test/k/' }, found: [{ name: 'a', list: ['SKILL.md'] }, { name: 'n', list: ['SKILL.md', 'x.md'] }] }
  await assert.rejects(install(job, ['a'], ['claude'], { trash }), /同名/)
  const real = globalThis.fetch; let ok = false
  globalThis.fetch = async (u) => (u.endsWith('x.md') && !ok ? new Response('', { status: 404 }) : new Response(u.endsWith('x.md') ? 'x' : '---\nname: n\n---\n'))
  try {
    await assert.rejects(install(job, ['n'], ['claude'], { trash }), /下载失败/)
    assert.equal(fs.existsSync(at('agents', 'n')), false); assert.ok(!locked().includes('n'))
    ok = true; await install(job, ['n'], ['claude'], { trash })
    assert.deepEqual(fs.readdirSync(at('claude', 'n')).sort(), ['SKILL.md', 'x.md']); assert.ok(locked().includes('n'))
    fs.writeFileSync(at('agents', 'n') + '/SKILL.md', '我改的')
    const { undo } = await install(job, ['n'], [], { replace: true, trash })
    assert.match(fs.readFileSync(at('claude', 'n') + '/SKILL.md', 'utf8'), /name: n/)
    trash.restore(undo[0]); assert.equal(fs.readFileSync(at('claude', 'n') + '/SKILL.md', 'utf8'), '我改的', '更新能退回')
  } finally { globalThis.fetch = real }
})

test('认得各种来源写法', () => {
  const g = (repo, sub = '', only = [], ref = '') => ({ type: 'github', repo, sub, ref, only })
  assert.deepEqual(parse('shadcn/ui'), g('shadcn/ui'))
  assert.deepEqual(parse('https://github.com/shadcn/ui.git'), g('shadcn/ui'))
  assert.deepEqual(parse('https://github.com/a/b.js/tree/main/skills/x/'), g('a/b.js', 'skills/x', [], 'main'))
  assert.deepEqual(parse('npx skills add a/b --skill x y -g -y'), g('a/b', '', ['x', 'y']))
  assert.deepEqual(parse('npx -y skills@latest add https://github.com/a/b'), g('a/b'))
  assert.deepEqual(parse('a/b@x'), g('a/b', '', ['x']))
  assert.deepEqual(parse('https://open.feishu.cn/.well-known/skills/index.json'), { type: 'site', base: 'https://open.feishu.cn', only: [] })
  for (const bad of ['', 'hello', 'http://x.com', '--upload-pack=x/y', 'a b']) assert.throws(() => parse(bad))
})

test('夹在自有仓库里的第三方技能不算自研；组织名单来自设置', () => {
  const skill = (name, remote) => ({ name, description: '', source: '', projects: [], copies: [{ git: { remote, tracked: true } }] })
  const own = ['castle-x', 'rightkey-cdg', 'rightkey-studio']
  assert.equal(classify(skill('brainstorming', 'castle-x/sonar'), own).owner, '第三方')
  assert.equal(classify(skill('some-helper', 'castle-x/sonar'), own).owner, '待确认')
  assert.equal(classify(skill('product-taste', 'rightkey-cdg/personal-ui-style'), own).owner, '自研通用')
  assert.equal(classify(skill('product-taste', 'Rightkey-CDG/personal-ui-style'), own).owner, '自研通用', '组织名不分大小写')
  assert.equal(classify(skill('product-taste', 'rightkey-cdg/personal-ui-style'), []).owner, '第三方', '没设置组织时都算别人的')
  assert.equal(classify(skill('vora-collect', 'rightkey-studio/vora-collect'), own).owner, 'Vora')
})

const tiles = Array.from({ length: 360 }, (_, i) => ({ id: 's' + i, name: `f${i % 23}-${i}`, purpose: 'P' + Math.floor(Math.sqrt(i) / 3) }))
test('每个技能都有自己的地块，互不重叠', () => {
  const { tiles: placed, islands } = layout(tiles, 'purpose', [...new Set(tiles.map((s) => s.purpose))])
  assert.equal(placed.size, tiles.length)
  assert.equal(islands.reduce((n, i) => n + i.count, 0), tiles.length)
  const list = [...placed.values()]
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const d = Math.hypot(list[a].x - list[b].x, list[a].y - list[b].y)
    assert.ok(d > 1.7, '地块重叠')
    if (list[a].island !== list[b].island) assert.ok(d > 4, '两座岛连在一起了')
  }
})

test('改一个归类只挪动它自己', () => {
  const order = [...new Set(tiles.map((s) => s.purpose))]
  const { tiles: placed } = layout(tiles, 'purpose', order)
  const changed = tiles.map((s) => (s.id === 's5' ? { ...s, purpose: order.at(-1) } : s))
  const next = settle(placed, changed, 'purpose')
  assert.equal(next.tiles.size, tiles.length)
  for (const [id, t] of next.tiles) if (id !== 's5') assert.deepEqual([t.x, t.y], [placed.get(id).x, placed.get(id).y])
  assert.equal(next.tiles.get('s5').island, order.at(-1))
  assert.equal(settle(placed, tiles.map((s) => (s.id === 's5' ? { ...s, purpose: '新岛' } : s)), 'purpose'), null)
})

test('关系只取文件里有依据的', () => {
  const text = {
    nuwa: '总入口', 'nuwa-body': '做完后用 `nuwa-set`', 'nuwa-set': '', plan: '',
    'kit-a': '', 'kit-b': '', 'kit-c': '', 'kit-main': '先 kit-a，再 kit-b、kit-c', 'kit-d': '先看 kit-main',
    other: 'make a plan and run it', user: '先用 plan skill', deep: '',
  }
  const list = Object.keys(text).map((name) => ({ id: name, name, copies: [{ path: name === 'deep' ? '~/x/other/skills/deep' : '~/x/' + name }] }))
  list.find((s) => s.name === 'kit-a').copies[0].path = '~/x/kit-a'; text['kit-a'] = text['kit-b'] = '见 kit-main'
  relate(list, (s) => text[s.name])
  const of = (n) => list.find((s) => s.name === n)
  assert.deepEqual(of('nuwa-body').refs, ['nuwa-set'])
  assert.equal(of('nuwa-body').parent, 'nuwa')
  assert.equal(of('kit-b').parent, 'kit-main')
  assert.deepEqual(of('other').refs, [], '普通单词 plan 不算引用')
  assert.deepEqual(of('user').refs, ['plan'])
  assert.equal(of('deep').parent, 'other')
})

test('更新：分清上游新了、本机改过和两边都动过', () => {
  const m = (o) => new Map(Object.entries(o)), v1 = m({ a: '1', b: '1' }), v2 = m({ a: '2', c: '1' }), mine = m({ a: '9', b: '1' })
  assert.deepEqual(judge(v1, v1, v1), { state: 'current' })
  assert.deepEqual(judge(v1, v1, v2), { state: 'behind', edited: false, changed: 1, added: 1, removed: 1 })
  assert.equal(judge(mine, v1, v2).edited, true)
  assert.equal(judge(mine, v1, v1).state, 'ahead', '只有本机改过，不算有更新')
  assert.equal(judge(mine, null, v1).edited, null, '取不到安装时那一版，就说不清')
  assert.equal(judge(v2, v1, v2).state, 'current', '内容一样就是最新，不管记录写的哪一版')
  assert.equal(judge(v1, v1, m({})).state, 'gone')
})

test('更新：以装到 Agent 的副本为准，本机变过的结果作废', () => {
  const on = { path: 'x', hash: '1', places: [{ agent: 'claude' }] }, off = { path: 'y', hash: '1', places: [{ project: 'p' }] }
  const items = { x: { state: 'current', hash: '1' }, y: { state: 'behind', hash: '1' } }
  assert.equal(sum({ copies: [on, off] }, items), 'current')
  assert.equal(sum({ copies: [off] }, items), 'behind')
  assert.equal(sum({ copies: [{ ...on, hash: '2' }] }, items), '')
  assert.equal(digest(new Map([['b', '2'], ['a', '1']])), digest(new Map([['a', '1'], ['b', '2']])))
})

test('更新：正文引用了却不在本机的文件算缺文件，上游新加的不算', () => {
  const local = new Map([['SKILL.md', Buffer.from('先读 references/send.md')]])
  assert.equal(missing(local, new Map([['SKILL.md', ''], ['references/send.md', ''], ['references/new.md', '']])), 1)
})

test('服务：扫描、标出 Vora Agent 能用的副本、标记、装卸与撤销', async () => {
  const project = path.join(HOME, 'github/proj/skills/tool-kit')
  make(project, '---\nname: tool-kit\ndescription: 项目里的工具包\n---\n用 alpha-one 先\n')
  make(at('claude', 'alpha-one'), '---\nname: alpha-one\ndescription: 第一个\n---\n')
  make(at('vora', 'beta-two'), '---\nname: beta-two\ndescription: 只给 Vora Agent\n---\n')
  make(at('agents', 'gamma-three'), '---\nname: gamma-three\ndescription: 通用目录里的\n---\n')
  const map = new SkillMap()
  const rpc = createRpcHandler(map)
  try {
    const first = await rpc('map/get', {})
    assert.equal(first.ok, true)
    const byName = new Map(first.value.skills.map((s) => [s.name, s]))
    assert.ok(byName.has('tool-kit') && byName.has('alpha-one') && byName.has('beta-two'))
    assert.equal(byName.get('beta-two').vora, true)
    assert.equal(byName.get('gamma-three').vora, true, '通用目录也是 Vora Agent 读的')
    assert.equal(byName.get('alpha-one').vora, false)
    assert.deepEqual(byName.get('beta-two').agents, ['vora'])
    assert.deepEqual(byName.get('tool-kit').refs, ['alpha-one'])
    assert.ok(first.value.agents.some((a) => a.id === 'vora' && a.name === 'Vora Agent'))

    const marked = await rpc('marks/save', { ids: ['alpha-one'], set: { note: ' 先用它 ', addTag: '常用', purpose: '工程开发' } })
    const alpha = marked.value.skills.find((s) => s.name === 'alpha-one')
    assert.deepEqual([alpha.note, alpha.tags, alpha.purpose, alpha.confirmed.purpose], ['先用它', ['常用'], '工程开发', true])

    const placed = await rpc('skills/place', { ids: ['tool-kit'], agent: 'vora', on: true })
    assert.equal(placed.ok, true, placed.error?.message)
    assert.ok(fs.lstatSync(at('vora', 'tool-kit')).isSymbolicLink())
    assert.deepEqual(placed.value.map.skills.find((s) => s.name === 'tool-kit').projects, ['proj'], '快速扫描保留项目里的副本')
    assert.equal(placed.value.map.skills.find((s) => s.name === 'tool-kit').vora, true, '装到 Vora Agent 后它能用')

    const removed = await rpc('skills/remove', { ids: ['tool-kit'] })
    assert.equal(removed.ok, true, removed.error?.message)
    assert.equal(fs.lstatSync(at('vora', 'tool-kit'), { throwIfNoEntry: false }), undefined)
    assert.ok(fs.existsSync(path.join(project, 'SKILL.md')), '项目里的文件不动')
    const restored = await rpc('trash/restore', { id: removed.value.undo })
    assert.equal(restored.ok, true, restored.error?.message)
    assert.ok(fs.lstatSync(at('vora', 'tool-kit')).isSymbolicLink())

    const text = await rpc('skills/text', { path: '~/.claude/skills/alpha-one' })
    assert.match(text.value.text, /第一个/)

    const tools = createAssistantTools(map)
    const call = { signal: new AbortController().signal }
    const found = await tools[0].execute({ query: 'vora' }, call)
    assert.deepEqual(found.skills.map((s) => s.name), ['beta-two'])
    assert.equal(found.skills[0].voraAgentCanUse, true)
    const detail = await tools[1].execute({ name: 'tool-kit' }, call)
    assert.deepEqual(detail.mentions, ['alpha-one'])
    assert.ok(detail.copies[0].places.includes('Vora Agent'))
    await assert.rejects(tools[1].execute({ name: 'nope' }, call), /没有 nope/)
  } finally {
    map.close()
  }
})

test('RPC 拒绝不对的参数，报错不带系统原文', async () => {
  const map = new SkillMap()
  const rpc = createRpcHandler(map)
  try {
    for (const [endpoint, payload] of [
      ['map/get', { x: 1 }], ['skills/place', { ids: ['a'], agent: 'nobody', on: true }], ['skills/place', { ids: ['a'], agent: 'claude', on: 'yes' }],
      ['skills/remove', { ids: [] }], ['marks/save', { ids: ['a'], set: { evil: 1 } }], ['skills/install', { id: 'x', names: ['a'], agents: ['../etc'] }],
      ['source/probe', { source: '' }], ['nothing', {}], ['map/get', undefined], ['marks/save', 'string'],
    ]) {
      const result = await rpc(endpoint, payload)
      assert.equal(result.ok, false, endpoint)
      assert.match(result.error.message, /[一-鿿]/, `${endpoint} 的报错要是中文：${result.error.message}`)
      assert.deepEqual(result.error.details, { issues: [] }, `${endpoint} 的失败信封要带 issues（KB-021）`)
    }
    assert.equal((await rpc('marks/save', { ids: ['missing-skill'], set: { note: 'x' } })).error.message, '找不到要标记的技能，重新扫描试试')
    assert.equal((await rpc('skills/text', { path: '/etc/passwd' })).error.code, 'not-found', '只读扫描到的副本')
  } finally {
    map.close()
  }
})

test('跨平台路径：项目目录分隔符保留盘符，tilde/full 往返且子目录 git 跟踪正确', async () => {
  const { execFileSync } = await import('node:child_process')
  assert.deepEqual(splitProjectRoots('~/github:~/work'), ['~/github', '~/work'])
  assert.deepEqual(splitProjectRoots('E:\\work'), ['E:\\work'])
  assert.deepEqual(splitProjectRoots('E:\\work;D:\\code'), ['E:\\work', 'D:\\code'])
  assert.deepEqual(splitProjectRoots('E:\\work:D:\\code'), ['E:\\work', 'D:\\code'])
  assert.deepEqual(splitProjectRoots('C:/a\nE:\\b'), ['C:/a', 'E:\\b'])
  const sample = path.join(HOME, '.agents', 'skills', 'demo')
  assert.equal(tilde(sample), '~/.agents/skills/demo')
  assert.equal(full('~/.agents/skills/demo'), sample)
  assert.equal(tilde(HOME), '~')
  assert.equal(full('~'), HOME)

  // Tracked skill inside a git repository subdirectory must be recognized even when OS path.sep is '\'.
  const repo = path.join(HOME, 'win-git-proj', 'demo-repo')
  const skillDir = path.join(repo, 'skills', 'nested-one')
  make(skillDir, '---\nname: nested-one\n---\n')
  const runGit = (...args) => execFileSync('git', ['-C', repo, ...args], { stdio: 'ignore' })
  runGit('init', '-q')
  runGit('config', 'user.email', 'test@example.com')
  runGit('config', 'user.name', 'Test')
  runGit('remote', 'add', 'origin', 'https://github.com/acme/demo-repo.git')
  runGit('add', '.')
  runGit('commit', '-q', '-m', 'init')
  const scanned = scan(null, { projectRoots: [path.join(HOME, 'win-git-proj')] })
  const found = scanned.skills.find((s) => s.name === 'nested-one')
  assert.ok(found)
  assert.equal(found.copies[0].git?.tracked, true)
  assert.equal(found.source, 'acme/demo-repo')
})

test('内置 App：首次导入旧插件设置、应用内更新设置、注册与撤回伙伴能力', async () => {
  const pluginsRoot = path.join(HOME, 'app-plugins-root')
  fs.mkdirSync(pluginsRoot, { recursive: true })
  fs.writeFileSync(path.join(pluginsRoot, 'config.json'), JSON.stringify({
    'dsh-skill-map': { projectRoots: '~/github:~/extra', ownOrgs: 'my-org, other-org' },
  }))

  let withdrawn = false
  let registeredOwner = ''
  let registeredToolNames = []
  const capabilities = {
    provideCapabilities(owner, { tools }) {
      registeredOwner = owner
      registeredToolNames = tools.map((t) => t.name)
      return () => { withdrawn = true }
    },
  }

  const host = createSkillMap({ pluginsRoot, capabilities })
  try {
    assert.equal(registeredOwner, '技能地图')
    assert.deepEqual(registeredToolNames, ['skill_map_search', 'skill_map_get'])
    assert.equal(host.app.dataDir, path.join(pluginsRoot, 'skill-map'))

    const s1 = await host('skill-map/settings/get', {})
    assert.equal(s1.ok, true)
    assert.deepEqual(s1.value.values, { projectRoots: '~/github:~/extra', ownOrgs: 'my-org, other-org' })

    // Modifying legacy config.json later must not overwrite App-owned settings.json.
    fs.writeFileSync(path.join(pluginsRoot, 'config.json'), JSON.stringify({ 'dsh-skill-map': { ownOrgs: 'ignored' } }))
    const s2 = await host('skill-map/settings/update', { values: { projectRoots: '~/github', ownOrgs: 'acme' } })
    assert.equal(s2.ok, true)
    assert.deepEqual(s2.value.values, { projectRoots: '~/github', ownOrgs: 'acme' })
    assert.ok(Array.isArray(s2.value.map.skills))

    const bad = await host('skill-map/settings/update', { values: { projectRoots: 'relative/path', ownOrgs: '' } })
    assert.equal(bad.ok, false)
    assert.match(bad.error.message, /完整路径/)

    await assert.rejects(host('skill-map/unknown', {}), { code: 'invalid-argument' })
  } finally {
    host.close()
  }
  assert.equal(withdrawn, true)

  const app2 = createSkillMapApp({ pluginsRoot })
  try {
    const res = await app2.dispatch('settings/get', {})
    assert.equal(res.ok, true)
    assert.deepEqual(res.value.values, { projectRoots: '~/github', ownOrgs: 'acme' })
  } finally {
    app2.close()
  }
})
