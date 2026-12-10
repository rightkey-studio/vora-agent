import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'

// The old Vora is backed up, not migrated (A-126). On synthetic data shaped
// like the Assistant before the partner system, `eva-backup.mjs` copies the
// old data with an MD5 manifest without touching the source, `reset` refuses
// a change made after the backup and otherwise clears the old data, the
// partner store then starts one Vora from the package defaults with nothing in
// her timeline or memory, and `restore` puts the old data back byte for byte.
//
//   node scripts/check-eva-fresh.mjs            the synthetic run
//   node scripts/check-eva-fresh.mjs inspect    print the fresh-Vora state of $DSH_PLUGINS_HOME (a copy)
const repository = resolve(import.meta.dirname, '..')
const cli = join(repository, 'scripts/eva-backup.mjs')
const md5 = path => createHash('md5').update(fs.readFileSync(path)).digest('hex')
const tree = root => (fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).filter(name => fs.statSync(join(root, name)).isFile()).sort().map(name => `${md5(join(root, name))}  ${name}`) : [])

// What a fresh install shows: run in its own process, so the plugin's
// configuration module reads this environment's files.
async function inspect() {
  const { PartnerRegistry } = await import('../packages/dsh-assistant/core/partners/registry.js')
  const { ASSISTANT_ROOT } = await import('../packages/dsh-assistant/dsh/config.js')
  const { readAssistantRules } = await import('../packages/dsh-assistant/dsh/context.js')
  const { DEFAULT_PARTNER_SOUL, ensureDefaultPartner, partnerRules } = await import('../packages/dsh-assistant/dsh/partner-runtime.js')
  const registry = new PartnerRegistry(ASSISTANT_ROOT)
  try {
    const eva = ensureDefaultPartner(registry)
    const home = registry.home(eva.id)
    const memories = join(home.root ?? join(ASSISTANT_ROOT, 'partners', eva.id), 'memories')
    const defaults = slot => readAssistantRules().filter(row => row.slot === slot).map(row => row.text).join('\n')
    const rules = partnerRules()
    const state = {
      partners: registry.list({ includeHidden: true }).map(partner => partner.name),
      timeline: registry.messages(eva.canonicalSessionId).length,
      // MEMORY.md is the index the host derives from the entries; with none it lists nothing.
      memories: fs.existsSync(memories) ? fs.readdirSync(memories).filter(name => !['MEMORY.md', 'USER.md'].includes(name)) : [],
      indexEntries: fs.existsSync(join(memories, 'MEMORY.md')) ? fs.readFileSync(join(memories, 'MEMORY.md'), 'utf8').split('\n').filter(line => /^- \[/.test(line)).length : 0,
      userFile: fs.existsSync(join(memories, 'USER.md')) ? fs.readFileSync(join(memories, 'USER.md'), 'utf8').trim().length : 0,
      soulIsDefault: fs.readFileSync(join(memories, '..', 'SOUL.md'), 'utf8') === DEFAULT_PARTNER_SOUL,
      rulesAreDefault: rules.mainRules === defaults('main.rules') && rules.partnerPersona === defaults('partner.persona') && rules.partnerMemory === defaults('partner.memory'),
    }
    console.log(JSON.stringify(state))
  } finally { registry.close() }
}

if (process.argv[2] === 'inspect') {
  await inspect()
} else {
  const isolation = createCheckEnvironment('check-eva-fresh')
  try {
    const { dshHome, pluginsHome, root } = isolation
    const run = (args, expectStatus = 0) => {
      const child = spawnSync(process.execPath, [cli, ...args], { env: process.env, encoding: 'utf8' })
      assert.equal(child.status, expectStatus, `${args.join(' ')}: ${child.stderr}${child.stdout}`)
      return expectStatus === 0 ? JSON.parse(child.stdout) : child.stderr
    }
    const write = (path, text) => { fs.mkdirSync(join(path, '..'), { recursive: true }); fs.writeFileSync(path, text) }
    // Old data: the Main's state and home, the old preset partners, the
    // Assistant configuration with the user's rewrites, the old Main and
    // preset partner Sessions, the Main's preset, and data that is not Vora's.
    const assistant = join(pluginsHome, 'assistant')
    write(join(assistant, 'state.json'), JSON.stringify({ version: 1, activeSessionId: 'hx-main' }))
    write(join(assistant, 'home/notes.md'), 'hx-旧 Main 的家目录\n')
    write(join(assistant, 'partners/cordis/SOUL.md'), 'hx-旧预设伙伴\n')
    write(join(assistant, 'pins.json'), '[]')
    write(join(pluginsHome, 'config.json'), JSON.stringify({ plugins: { 'dsh-workbench': { enabled: true } }, assistant: { persona: 'hx-用户改写的人格', agentRules: 'hx-用户改写的规则' } }))
    write(join(pluginsHome, 'workbench/data.json'), 'hx-别的插件\n')
    const folder = name => `-${assistant.split('/').join('-')}-${name}--`
    write(join(dshHome, 'sessions', folder('home'), 'hx-main/session.v4.jsonl.zstd'), 'hx-旧 Main 会话')
    write(join(dshHome, 'sessions', folder('partners-cordis-home'), 'hx-cordis/session.v4.jsonl.zstd'), 'hx-旧预设伙伴会话')
    write(join(dshHome, 'sessions', '--hx-project--/hx-project/session.v4.jsonl.zstd'), 'hx-项目会话')
    write(join(dshHome, '.agent-presets/assistant/preset.json'), '{}')
    const sources = () => [...tree(dshHome).map(line => `dsh ${line}`), ...tree(pluginsHome).map(line => `plugins ${line}`)]
    const before = sources()

    // Backup: a timestamped directory, one MD5 line per file, sources untouched.
    const backup = run(['backup', '--to', join(root, 'backups')])
    assert.equal(backup.consistent, true)
    assert.match(backup.backup, /eva-backup-\d{8}-\d{6}$/)
    const manifest = fs.readFileSync(join(backup.backup, 'manifest.md5'), 'utf8').trim().split('\n')
    assert.deepEqual(manifest.map(line => line.slice(34)).sort(), [
      'dsh/.agent-presets/assistant/preset.json',
      `dsh/sessions/${folder('home')}/hx-main/session.v4.jsonl.zstd`,
      `dsh/sessions/${folder('partners-cordis-home')}/hx-cordis/session.v4.jsonl.zstd`,
      'plugins/assistant/home/notes.md', 'plugins/assistant/partners/cordis/SOUL.md', 'plugins/assistant/pins.json', 'plugins/assistant/state.json',
      'plugins/config.json',
    ].sort(), 'the old Assistant data and nothing else')
    for (const line of manifest) assert.equal(md5(join(backup.backup, line.slice(34))), line.slice(0, 32))
    assert.deepEqual(sources(), before, 'the backup only reads the sources')
    assert.equal(run(['verify', backup.backup]).consistent, true)

    // A change after the backup refuses the reset and clears nothing.
    write(join(assistant, 'pins.json'), '["hx-改动"]')
    assert.match(run(['reset', backup.backup], 1), /备份之后数据有变化/)
    write(join(assistant, 'pins.json'), '[]')
    // A damaged backup refuses everything.
    const damaged = join(backup.backup, 'plugins/assistant/pins.json')
    fs.writeFileSync(damaged, 'x')
    assert.match(run(['reset', backup.backup], 1), /备份与清单不一致/)
    fs.writeFileSync(damaged, '[]')

    const reset = run(['reset', backup.backup])
    assert.equal(reset.cleared, manifest.length)
    assert.equal(fs.existsSync(assistant), false)
    assert.deepEqual(JSON.parse(fs.readFileSync(join(pluginsHome, 'config.json'), 'utf8')), { plugins: { 'dsh-workbench': { enabled: true } } })
    assert.deepEqual(fs.readdirSync(join(dshHome, 'sessions')), ['--hx-project--'], 'only the old Assistant Sessions go')
    assert.equal(fs.readFileSync(join(pluginsHome, 'workbench/data.json'), 'utf8'), 'hx-别的插件\n')

    // The fresh Vora, as the plugin starts her.
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'inspect'], { env: process.env, encoding: 'utf8' })
    assert.equal(child.status, 0, child.stderr)
    const fresh = JSON.parse(child.stdout)
    assert.deepEqual(fresh, { partners: ['Vora'], timeline: 0, memories: [], indexEntries: 0, userFile: 0, soulIsDefault: true, rulesAreDefault: true }, child.stdout)

    // Restore: the old data back byte for byte; the fresh Vora kept aside.
    const restored = run(['restore', backup.backup])
    assert.equal(restored.consistent, true)
    assert.deepEqual(sources(), before, 'restore brings back exactly the backed-up data')
    assert.ok(fs.existsSync(join(restored.displaced, 'plugins/assistant/partners.db')), 'the fresh store is kept aside, not deleted')
    // The default partner from before the rename: still called Eva with the SOUL she was given, she becomes Vora with
    // the new opening and the rest of her SOUL kept; a name or SOUL the user wrote stays theirs.
    const { PartnerRegistry } = await import('../packages/dsh-assistant/core/partners/registry.js')
    const { DEFAULT_PARTNER_SOUL, ensureDefaultPartner } = await import('../packages/dsh-assistant/dsh/partner-runtime.js')
    const retiredOpening = '你叫 Eva，女性，是 Boss 的长期生活与工作助手：名字取自《新世纪福音战士》，紫色 🟣 是你的标记。'
    const opening = DEFAULT_PARTNER_SOUL.slice(0, DEFAULT_PARTNER_SOUL.indexOf('。') + 1)
    const renamed = (soul, name = 'Eva', others = []) => {
      const registry = new PartnerRegistry(fs.mkdtempSync(join(root, 'renamed-')))
      try {
        for (const other of others) registry.create({ name: other })
        const before = registry.create({ name, kind: 'default', soul })
        const after = ensureDefaultPartner(registry)
        assert.equal(after.id, before.id, 'the same partner, renamed in place')
        assert.equal(ensureDefaultPartner(registry).version, after.version, 'a second start changes nothing')
        return { name: after.name, soul: registry.home(after.id).readSoul() }
      } finally { registry.close() }
    }
    const old = renamed(`${retiredOpening}hx-她后来学会的事。\n`)
    assert.equal(old.name, 'Vora')
    assert.equal(old.soul, `${opening}hx-她后来学会的事。\n`)
    assert.ok(!opening.includes('Eva') && opening.startsWith('你叫 Vora'))
    const rewritten = renamed('hx-用户自己写的 SOUL\n')
    assert.equal(rewritten.name, 'Vora', 'the name follows even when the SOUL was rewritten')
    assert.equal(rewritten.soul, 'hx-用户自己写的 SOUL\n')
    assert.equal(renamed(`${retiredOpening}\n`, 'hx-小助').name, 'hx-小助', 'a name the user chose stays')
    const held = renamed(`${retiredOpening}\n`, 'Eva', ['Vora'])
    assert.equal(held.name, 'Eva', 'a custom partner already called Vora keeps the name; the default keeps hers')
    assert.ok(held.soul.startsWith(opening))
    console.log(`Vora fresh start passed: backup of ${manifest.length} files with MD5 manifest and untouched sources, reset refusing a later change and a damaged backup, one Vora with the package SOUL and rules, the default partner once called Eva renamed in place (her own SOUL and a chosen name kept), and an empty timeline and memory, other plugins and project Sessions untouched, restore byte for byte`)
  } finally { isolation.remove() }
}
