import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'

// A partner store with no data starts one Vora from the package defaults, with nothing in her timeline or memory.
//
//   node scripts/check-eva-fresh.mjs            the synthetic run
//   node scripts/check-eva-fresh.mjs inspect    print the fresh-Vora state of $VORA_DATA_HOME (a copy)

// What a fresh install shows: run in its own process, so the
// configuration module reads this environment's files.
async function inspect() {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { ASSISTANT_ROOT } = await import('../packages/partners/config.js')
  const { readAssistantRules } = await import('../packages/partners/context.js')
  const { DEFAULT_PARTNER_SOUL, ensureDefaultPartner, partnerRules } = await import('../packages/partners/runtime.mjs')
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
      memories: fs.existsSync(memories) ? fs.readdirSync(memories).filter(name => name !== 'MEMORY.md') : [],
      indexEntries: fs.existsSync(join(memories, 'MEMORY.md')) ? fs.readFileSync(join(memories, 'MEMORY.md'), 'utf8').split('\n').filter(line => /^- \[/.test(line)).length : 0,
      user: registry.user.text(),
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
    const { root } = isolation
    // The fresh Vora, as the Host starts her.
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'inspect'], { env: process.env, encoding: 'utf8' })
    assert.equal(child.status, 0, child.stderr)
    const fresh = JSON.parse(child.stdout)
    assert.deepEqual(fresh, { partners: ['Vora'], timeline: 0, memories: [], indexEntries: 0, user: '', soulIsDefault: true, rulesAreDefault: true }, child.stdout)

    // The default partner from before the rename: still called Eva with the SOUL she was given, she becomes Vora with
    // the new opening and the rest of her SOUL kept; a name or SOUL the user wrote stays theirs.
    const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
    const { DEFAULT_PARTNER_SOUL, ensureDefaultPartner } = await import('../packages/partners/runtime.mjs')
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
    console.log('Vora fresh start passed: one Vora with the package SOUL and rules, an empty timeline and memory, and the default partner once called Eva renamed in place (her own SOUL and a chosen name kept)')
  } finally { isolation.remove() }
}
