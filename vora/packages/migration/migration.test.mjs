import assert from 'node:assert/strict'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, it } from 'node:test'
import {
  acquireMigrationLock,
  inspectEnvironment,
  MigrationError,
  rollbackMigration,
  runMigration,
  verifyMigration,
  verifySnapshot,
} from './index.mjs'
import { detectPendingOperations, rmWithRetry } from './lock.mjs'
import { verifyAssistantIntegrity } from './verify.mjs'
import { PartnerDatabase } from '../dsh-assistant/core/partners/database.js'
import { WorkbenchStore } from '../dsh-workbench/dsh/model/store.js'
import { Workbench } from '../dsh-workbench/dsh/model/workbench.js'
import { NewsStore } from '../dsh-news/dsh/store.js'

async function withTempWorkspace(fn) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-mig-test-')))
  try {
    return await fn(root)
  } finally {
    rmWithRetry(root, { recursive: true, force: true })
  }
}

function writeJson(filePath, data, mode) {
  mkdirSync(join(filePath, '..'), { recursive: true })
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', mode && process.platform !== 'win32' ? { mode } : undefined)
}

function createValidHostExtension(dir, name = '@dsh-plugins/dsh-custom-host') {
  mkdirSync(dir, { recursive: true })
  writeJson(join(dir, 'package.json'), {
    name,
    version: '1.0.0',
    type: 'module',
    exports: { '.': './index.mjs', './package.json': './package.json' },
    engines: { dsh: '>=0.1.0' },
    dsh: {
      bundle: { patch: './cordis.patch.yml' },
      meta: { id: 'custom-host', name: 'dsh-custom-host' },
    },
  })
  writeFileSync(join(dir, 'index.mjs'), 'export function apply() {}\n')
  writeFileSync(join(dir, 'cordis.patch.yml'), `- insert:\n    - id: custom-host\n      name: '${name}'\n`)
}

function createIncompatibleUiExtension(dir, name = '@dsh-plugins/dsh-legacy-ui') {
  mkdirSync(dir, { recursive: true })
  writeJson(join(dir, 'package.json'), {
    name,
    version: '0.1.0',
    type: 'module',
    exports: { '.': './index.mjs', './client': './client.js', './package.json': './package.json' },
    engines: { dsh: '>=0.1.0' },
    dsh: {
      bundle: { patch: './cordis.patch.yml' },
      client: { platform: 'web' },
      meta: { id: 'legacy-ui', name: 'dsh-legacy-ui' },
    },
  })
  writeFileSync(join(dir, 'index.mjs'), 'export function apply() {}\n')
  writeFileSync(join(dir, 'client.js'), 'import "@deepseek-ai/dsh-client-ui-slots"\n')
  writeFileSync(join(dir, 'cordis.patch.yml'), `- insert:\n    - id: legacy-ui\n      name: '${name}'\n`)
}

function seedFixture(root, { version = '0.1.8', includeLegacyInspiration = false } = {}) {
  const U = join(root, 'U')
  const H = join(root, 'H')
  const P = join(root, 'P')
  const downloads = join(root, 'Downloads')
  const workspace = join(root, 'workspace')
  const stateDir = join(root, 'state')
  for (const d of [U, H, P, downloads, workspace, stateDir]) mkdirSync(d, { recursive: true })

  // U: desktop settings, keybindings (with conflict), background-close-confirmed, stale locale-cache
  writeJson(join(U, 'desktop', 'settings.json'), {
    updateChannel: 'beta',
    confirmClose: true,
    locale: 'zh-CN',
    customUnknownSetting: { preserved: true },
  })
  writeJson(join(U, 'keybindings.json'), [
    { command: 'legacy.custom-action', accelerator: 'Command+N', platform: 'darwin' },
    { command: 'vora.open-settings', accelerator: 'Command+,', platform: 'darwin' },
  ])
  writeFileSync(join(U, 'background-close-confirmed'), '1\n')
  mkdirSync(join(U, 'desktop', 'locale-cache'), { recursive: true })
  writeFileSync(join(U, 'desktop', 'locale-cache', 'zh-CN.json'), '{"stale":true}\n')

  // H: legacy desktop profile, settings.yaml, sessions, attachments, storages, credentials, custom profile
  const desktopProfile = join(H, 'profiles', 'desktop')
  mkdirSync(desktopProfile, { recursive: true })
  writeJson(join(desktopProfile, 'package.json'), {
    name: 'desktop',
    private: true,
    dependencies: {
      '@deepseek-ai/dsh-base': '0.2.2-rc.5',
      '@dsh-plugins/dsh-assistant': version,
      ...(version === '0.1.8' ? { '@dsh-plugins/dsh-custom-host': '1.0.0' } : {}),
    },
    dsh: {
      profile: {
        bundles: [
          '@deepseek-ai/dsh-base',
          '@dsh-plugins/dsh-assistant',
          ...(version === '0.1.8' ? ['@dsh-plugins/dsh-custom-host'] : []),
        ],
      },
    },
  })
  if (version === '0.1.8') {
    createValidHostExtension(join(desktopProfile, 'node_modules', '@dsh-plugins', 'dsh-custom-host'))
  }
  // Include a !!js tag to verify static scanning never executes it.
  writeFileSync(
    join(desktopProfile, 'cordis.patch.yml'),
    '- id: custom-user-rule\n  disabled: true\n  config:\n    expr: !!js "throw new Error(\'MUST_NOT_EXECUTE\')"\n',
  )
  writeFileSync(join(H, 'settings.yaml'), 'locale: zh-CN\nmodel: deepseek-flash\n')
  mkdirSync(join(H, 'sessions', 'sess-1'), { recursive: true })
  writeFileSync(join(H, 'sessions', 'sess-1', 'events.jsonl'), '{"type":"user","text":"hello"}\n')
  mkdirSync(join(H, 'attachments', 'v1'), { recursive: true })
  writeFileSync(join(H, 'attachments', 'v1', 'att-1.bin'), Buffer.from('attachment-bytes'))
  mkdirSync(join(H, 'storages', 'kv'), { recursive: true })
  writeFileSync(join(H, 'storages', 'kv', 'state.json'), '{"ok":true}\n')
  writeFileSync(join(H, '.anonymous-user-id'), 'anon-12345\n')
  writeFileSync(join(H, '.credentials.yaml'), 'providers:\n  custom:\n    envFile: ./.missing-cwd.env\n')
  if (process.platform !== 'win32') chmodSync(join(H, '.credentials.yaml'), 0o600)

  // Custom profile preserved intact
  const customProfile = join(H, 'profiles', 'custom-lab')
  mkdirSync(customProfile, { recursive: true })
  writeJson(join(customProfile, 'package.json'), {
    name: 'custom-lab',
    private: true,
    dependencies: { '@deepseek-ai/dsh-base': '0.2.2-rc.5' },
  })
  writeFileSync(join(customProfile, 'cordis.patch.yml'), '- id: lab-flag\n  config:\n    enabled: true\n')

  // P: config.json (with panel: nav IDs), vora auth, assistant partners.db, workbench.sqlite, news.sqlite, content, hub, theme, dsh-call, unknown plugin
  writeJson(join(P, 'config.json'), {
    assistant: {
      apps: {
        order: ['panel:files', 'panel:terminal', 'workbench', 'news'],
        placement: { 'panel:files': 'sidebar' },
      },
    },
    'dsh-news': { collectEnabled: false },
  }, 0o600)

  writeJson(join(P, 'vora', 'session.json'), { status: 'signed-in', account: { id: 'mock-user' } }, 0o600)
  writeJson(join(P, 'vora', 'device.json'), { deviceId: 'dev-1' }, 0o600)
  writeJson(join(P, 'vora', 'guest.json'), { guest: false }, 0o600)
  writeJson(join(P, 'vora', 'login-methods.json'), { methods: ['email'] }, 0o600)

  // Assistant partners.db (DSH & Codex links + task)
  mkdirSync(join(P, 'assistant'), { recursive: true })
  const partnerDb = new PartnerDatabase(join(P, 'assistant', 'partners.db'))
  try {
    const now = Date.now()
    const partnerId = 'partner-mig-1'
    const canonicalSessionId = '11111111-1111-4111-8111-111111111111'
    const taskSessionId = '22222222-2222-4222-8222-222222222222'
    const dshRoute = { engine: 'dsh', provider: 'deepseek-official', model: 'deepseek-flash' }
    const codexRoute = { engine: 'codex', provider: 'codex', model: 'gpt-5.5-codex' }

    partnerDb.transaction(() => {
      partnerDb.run(
        'INSERT INTO sessions (id, title, working_dir, engine, engine_session_id, route_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        canonicalSessionId, 'Partner chat', null, 'dsh', 'dsh-engine-001', JSON.stringify(dshRoute), now, now,
      )
      partnerDb.run(
        'INSERT INTO partner_profiles (id, kind, display_name, name_key, current_version, canonical_session_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        partnerId, 'custom', '迁移测试伙伴', '迁移测试伙伴', 1, canonicalSessionId, now, now,
      )
      partnerDb.run(
        'INSERT INTO partner_profile_versions (id, partner_id, version, display_name, description, avatar, identity_source, system_prompt, capabilities_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        'ver-1', partnerId, 1, '迁移测试伙伴', '', '', '保持简洁。', '', '{}', now,
      )
      partnerDb.run(
        'INSERT INTO partner_session_links (partner_id, session_id, role, profile_version, created_at) VALUES (?, ?, ?, ?, ?)',
        partnerId, canonicalSessionId, 'canonical', 1, now,
      )
      partnerDb.run(
        'INSERT INTO sessions (id, title, working_dir, engine, engine_session_id, route_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        taskSessionId, 'Project task', workspace, 'codex', 'codex-thread-001', JSON.stringify(codexRoute), now, now,
      )
      partnerDb.run(
        'INSERT INTO tasks (session_id, kind, created_at) VALUES (?, ?, ?)',
        taskSessionId, 'project', now,
      )
    })
  } finally {
    partnerDb.close()
  }

  // Workbench SQLite
  mkdirSync(join(P, 'workbench'), { recursive: true })
  const wbStore = new WorkbenchStore(join(P, 'workbench', 'workbench.sqlite'))
  try {
    const board = new Workbench(wbStore)
    const actor = { kind: 'human', ref: 'test' }
    const space = board.createSpace({ key: 'MIG', name: 'Migration' }, actor).space
    const project = board.createProject({ spaceId: space.id, title: 'Ship', outcome: 'Done', status: 'active' }, actor).project
    board.createItem({ spaceId: space.id, projectId: project.id, title: 'Verify' }, actor)
  } finally {
    wbStore.close()
  }

  // News SQLite
  const newsStore = new NewsStore(join(P, 'news', 'news.sqlite'))
  try {
    const src = newsStore.sources()[0]
    newsStore.ingest(src, { title: 'Migration News', url: 'https://example.com/mig' })
  } finally {
    newsStore.close()
  }

  // Content (or legacy inspiration for 0.1.7)
  const contentDirName = includeLegacyInspiration ? 'inspiration' : 'content'
  const validDl = join(downloads, 'clip.png')
  writeFileSync(validDl, Buffer.from('png-data'))
  writeJson(join(P, contentDirName, 'parse-downloads.json'), {
    'rec-1': [
      { path: validDl },
      { path: join(downloads, 'missing-file.png') },
      { path: join(root, 'outside-downloads.png') },
    ],
  })

  // Hub, theme, dsh-call, and an unknown plugin dir
  writeJson(join(P, 'hub', 'updates.json'), { checkedAt: '2026-12-17T00:00:00Z' })
  mkdirSync(join(P, 'theme', 'wallpapers'), { recursive: true })
  writeFileSync(join(P, 'theme', 'wallpapers', 'bg.png'), Buffer.from('wallpaper'))
  writeJson(join(P, 'dsh-call', 'prefs.json'), { position: 'bottom-right' })
  writeJson(join(P, 'unknown-community-plugin', 'state.json'), { custom: 42 })

  return { U, H, P, downloads, workspace, stateDir }
}

describe('M6-A User Data Migration Engine', () => {
  it('migrates a 0.1.7 fixture (legacy P/inspiration, settings.yaml, panel: nav IDs, browser prefs, 0600 secrets)', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, downloads, stateDir } = seedFixture(root, { version: '0.1.7', includeLegacyInspiration: true })
      const browserPrefs = {
        'dsh.workspace.view.v5': { layout: 'split' },
        'dsh.sessions.current': 'sess-1',
        'dsh.keybindings.v1': { webOnly: true },
        'dsh-vora.home-suggestions.hidden': true,
        'dsh-vora.consent': { scope: 'old-scope-v0', accepted: true },
        'dsh-assistant.confirm-skip:delete': { scope: 'vora-independent-v1', skip: true },
        'eva-immersive-view-v1': { enabled: false },
        'unrecognized.secret.token': 'must-not-copy',
      }

      const result = await runMigration({
        userDataDir: U,
        homeDir: H,
        pluginsDir: P,
        stateDir,
        downloadsDir: downloads,
        browserPrefs,
        platform: 'darwin',
      })

      assert.equal(result.ok, true)
      assert.equal(result.status, 'committed')
      assert.equal(result.verification.ok, true)

      // U conversions
      const settings = JSON.parse(readFileSync(join(U, 'desktop', 'settings.json'), 'utf8'))
      assert.equal(settings.updateChannel, 'beta')
      assert.deepEqual(settings.customUnknownSetting, { preserved: true })
      assert.equal(existsSync(join(U, 'desktop', 'locale-cache')), false)
      assert.equal(existsSync(join(U, 'background-close-confirmed')), true)
      assert.ok(result.conversionReport.conflicts.some(c => c.kind === 'keybinding' && c.accelerator === 'Command+N'))

      // Selective browser prefs
      const migratedPrefs = JSON.parse(readFileSync(join(U, 'desktop', 'migrated-browser-prefs.json'), 'utf8'))
      assert.deepEqual(migratedPrefs.keys['dsh.workspace.view.v5'], { layout: 'split' })
      assert.equal(migratedPrefs.keys['dsh-vora.home-suggestions.hidden'], true)
      assert.equal(migratedPrefs.keys['dsh-assistant.confirm-skip:delete'].skip, true)
      assert.equal('dsh.keybindings.v1' in migratedPrefs.keys, false)
      assert.equal('unrecognized.secret.token' in migratedPrefs.keys, false)
      assert.equal('dsh-vora.consent' in migratedPrefs.keys, false)
      assert.ok(migratedPrefs.reconfirmRequired.some(r => r.key === 'dsh-vora.consent'))

      // H conversions
      const voraPkg = JSON.parse(readFileSync(join(H, 'profiles', 'vora-desktop', 'package.json'), 'utf8'))
      assert.ok(voraPkg.dsh.profile.bundles.includes('@dsh-plugins/vora-host'))
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop', 'cordis.patch.yml')), true)
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop', 'migrated-settings.yaml')), true)
      assert.equal(existsSync(join(H, 'profiles', 'custom-lab', 'package.json')), true)
      assert.ok(result.conversionReport.warnings.some(w => w.code === 'BROKEN_CWD_ENV_REF'))
      if (process.platform !== 'win32') {
        assert.equal(lstatSync(join(H, '.credentials.yaml')).mode & 0o777, 0o600)
        assert.equal(lstatSync(join(P, 'config.json')).mode & 0o777, 0o600)
      }

      // P conversions (legacy inspiration adopted into content; panel: nav IDs preserved; unknown plugin preserved)
      assert.equal(existsSync(join(P, 'content', 'parse-downloads.json')), true)
      assert.equal(existsSync(join(P, 'inspiration')), false)
      const cfg = JSON.parse(readFileSync(join(P, 'config.json'), 'utf8'))
      assert.ok(cfg.assistant.apps.order.includes('panel:files'))
      assert.equal(existsSync(join(P, 'unknown-community-plugin', 'state.json')), true)
      assert.ok(result.conversionReport.warnings.some(w => w.code === 'CONTENT_DOWNLOAD_OUT_OF_BOUNDS'))
      assert.ok(result.conversionReport.warnings.some(w => w.code === 'CONTENT_DOWNLOAD_MISSING'))
    })
  })

  it('migrates a 0.1.8 fixture with compatible user extension and is 2x idempotent with zero duplicates', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, downloads, stateDir } = seedFixture(root, { version: '0.1.8' })

      const first = await runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir, downloadsDir: downloads })
      assert.equal(first.status, 'committed')

      const voraPkg = JSON.parse(readFileSync(join(H, 'profiles', 'vora-desktop', 'package.json'), 'utf8'))
      assert.ok(voraPkg.dsh.profile.bundles.includes('@dsh-plugins/dsh-custom-host'))
      assert.equal(voraPkg.voraApproved.length, 1)
      assert.equal(voraPkg.voraApproved[0].state, 'pending')

      // 2nd run (normal idempotency via committed journal)
      const second = await runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir, downloadsDir: downloads })
      assert.equal(second.status, 'already-committed')
      assert.equal(second.idempotent, true)
      assert.equal(second.verification.ok, true)

      // 3rd run (forced full re-conversion to prove convert.mjs itself produces zero duplicates)
      const forced = await runMigration({
        userDataDir: U,
        homeDir: H,
        pluginsDir: P,
        stateDir: join(root, 'state-2'),
        downloadsDir: downloads,
        force: true,
      })
      assert.equal(forced.status, 'committed')
      assert.equal(forced.verification.ok, true)
      const voraPkgAfter = JSON.parse(readFileSync(join(H, 'profiles', 'vora-desktop', 'package.json'), 'utf8'))
      assert.equal(voraPkgAfter.dsh.profile.bundles.length, new Set(voraPkgAfter.dsh.profile.bundles).size)
      assert.equal(voraPkgAfter.voraApproved.length, 1)
      assert.deepEqual(forced.verification.counts, first.verification.counts)
    })
  })

  it('halts on corrupt SQLite and corrupt JSON without mutating live directories', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, stateDir } = seedFixture(root)
      writeFileSync(join(P, 'workbench', 'workbench.sqlite'), 'NOT A SQLITE FILE')

      await assert.rejects(
        runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir }),
        err => err instanceof MigrationError && err.code === 'SQLITE_CORRUPT',
      )
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop')), false)
    })

    await withTempWorkspace(async root => {
      const { U, H, P, stateDir } = seedFixture(root)
      writeFileSync(join(P, 'config.json'), '{broken json')

      await assert.rejects(
        runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir }),
        err => err instanceof MigrationError && err.code === 'JSON_CORRUPT',
      )
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop')), false)
    })
  })

  it('halts on simulated ENOSPC (< 2.2x source size)', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, stateDir } = seedFixture(root)
      await assert.rejects(
        runMigration({
          userDataDir: U,
          homeDir: H,
          pluginsDir: P,
          stateDir,
          statfs: () => ({ bavail: 1, bsize: 512 }),
        }),
        err => err instanceof MigrationError && err.code === 'ENOSPC',
      )
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop')), false)
    })
  })

  it('enforces lockfile, active Host guard, and pending-operation guard', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, stateDir } = seedFixture(root)

      // Active Host guard
      await assert.rejects(
        runMigration({
          userDataDir: U,
          homeDir: H,
          pluginsDir: P,
          stateDir,
          checkActiveHost: () => ({ active: true, markers: [{ path: join(H, 'host.lock'), pid: process.pid }] }),
        }),
        err => err instanceof MigrationError && err.code === 'HOST_ACTIVE',
      )

      // 0.1.x operation history is diagnostics, not pending work
      const settled = { runId: 'r', operation: { id: 'o', reason: 'plugin', target: 'include:dsh-plugins-dsh-call', stage: 'enable', phase: 'settled', application: 'applied' } }
      mkdirSync(join(U, 'plugin-operations'), { recursive: true })
      writeFileSync(join(U, 'plugin-operations', 'operations.jsonl'), JSON.stringify(settled) + '\n')
      writeFileSync(join(U, 'plugin-operations', 'operations.previous.jsonl'), JSON.stringify(settled) + '\n')
      assert.deepEqual(detectPendingOperations({ userDataDir: U, homeDir: H }), [])

      // Pending U/plugin-operations guard
      writeJson(join(U, 'plugin-operations', 'op-1.json'), { status: 'in-progress' })
      await assert.rejects(
        runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir }),
        err => err instanceof MigrationError && err.code === 'PENDING_OPERATIONS',
      )
      rmSync(join(U, 'plugin-operations'), { recursive: true, force: true })

      // Pending H/vora-updates guard
      writeJson(join(H, 'vora-updates', 'staged.json'), { status: 'downloading' })
      await assert.rejects(
        runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir }),
        err => err instanceof MigrationError && err.code === 'PENDING_OPERATIONS',
      )
      rmSync(join(H, 'vora-updates'), { recursive: true, force: true })

      // Concurrent lockfile guard
      const lock = acquireMigrationLock({ lockDir: stateDir, userDataDir: U, homeDir: H })
      try {
        await assert.rejects(
          runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir }),
          err => err instanceof MigrationError && err.code === 'LOCK_HELD',
        )
      } finally {
        lock.release()
      }
    })
  })

  it('halts on P/inspiration + P/content conflict without mutating live directories', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, stateDir } = seedFixture(root)
      mkdirSync(join(P, 'inspiration'), { recursive: true })
      writeFileSync(join(P, 'inspiration', 'legacy.txt'), 'old')

      await assert.rejects(
        runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir }),
        err => err instanceof MigrationError && err.code === 'CONTENT_DIR_CONFLICT',
      )
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop')), false)
    })
  })

  it('flags incompatible UI extension in custom profile and keeps custom profile intact & paused', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, downloads, stateDir } = seedFixture(root)
      const customUiProfile = join(H, 'profiles', 'ui-custom')
      mkdirSync(customUiProfile, { recursive: true })
      writeJson(join(customUiProfile, 'package.json'), {
        name: 'ui-custom',
        private: true,
        dependencies: { '@dsh-plugins/dsh-legacy-ui': '0.1.0' },
        dsh: { profile: { bundles: ['@dsh-plugins/dsh-legacy-ui'] } },
      })
      createIncompatibleUiExtension(join(customUiProfile, 'node_modules', '@dsh-plugins', 'dsh-legacy-ui'))

      const inv = await inspectEnvironment({ userDataDir: U, homeDir: H, pluginsDir: P, downloadsDir: downloads })
      assert.equal(inv.ok, true)
      assert.equal(inv.profiles['ui-custom'].compatibilityPaused, true)
      assert.equal(inv.profiles['ui-custom'].incompatibleExtensions[0].reason, 'ui')
      assert.ok(inv.warnings.some(w => w.code === 'INCOMPATIBLE_EXTENSION' && w.profile === 'ui-custom'))

      const res = await runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir, downloadsDir: downloads })
      assert.equal(res.status, 'committed')
      assert.equal(existsSync(join(H, 'profiles', 'ui-custom', 'package.json')), true)
      const voraPkg = JSON.parse(readFileSync(join(H, 'profiles', 'vora-desktop', 'package.json'), 'utf8'))
      assert.equal(voraPkg.dsh.profile.bundles.includes('@dsh-plugins/dsh-legacy-ui'), false)
    })
  })

  it('recovers safely from mid-step crashes (after snapshot, after staged-convert, and mid-cutover)', async () => {
    for (const crashAfter of ['snapshot', 'staged-convert', 'cutover:U']) {
      await withTempWorkspace(async root => {
        const { U, H, P, downloads, stateDir } = seedFixture(root)
        let crashedOnce = false

        await assert.rejects(
          runMigration({
            userDataDir: U,
            homeDir: H,
            pluginsDir: P,
            stateDir,
            downloadsDir: downloads,
            onAfterStep(step) {
              if (step === crashAfter && !crashedOnce) {
                crashedOnce = true
                throw Object.assign(new Error(`Simulated crash after ${step}`), { isSimulatedCrash: true })
              }
            },
          }),
          /Simulated crash/,
        )

        // Resume cleanly without force.
        const resumed = await runMigration({
          userDataDir: U,
          homeDir: H,
          pluginsDir: P,
          stateDir,
          downloadsDir: downloads,
        })
        assert.equal(resumed.ok, true)
        assert.equal(resumed.status, 'committed')
        assert.equal(resumed.verification.ok, true)
        assert.equal(existsSync(join(H, 'profiles', 'vora-desktop', 'package.json')), true)
      })
    }
  })

  it('rolls back cleanly when no post-cutover writes occurred', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, downloads, stateDir } = seedFixture(root)
      const mig = await runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir, downloadsDir: downloads })
      assert.equal(mig.status, 'committed')
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop', 'package.json')), true)
      assert.equal(verifySnapshot(mig.backupDir).ok, true)

      let hostStopped = false
      const rb = await rollbackMigration({
        userDataDir: U,
        homeDir: H,
        pluginsDir: P,
        backupDir: mig.backupDir,
        journalPath: mig.journalPath,
        stopHost: async () => { hostStopped = true },
      })

      assert.equal(hostStopped, true)
      assert.equal(rb.ok, true)
      assert.equal(rb.status, 'rolled-back')
      assert.equal(rb.deltaExported, false)
      // Managed vora-desktop profile is gone and original locale-cache is restored.
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop')), false)
      assert.equal(existsSync(join(U, 'desktop', 'locale-cache', 'zh-CN.json')), true)
      const journal = JSON.parse(readFileSync(mig.journalPath, 'utf8'))
      assert.equal(journal.state, 'rolled-back')
    })
  })

  it('exports post-cutover delta and requires explicit confirmation before restoring snapshot', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, downloads, stateDir } = seedFixture(root)
      const mig = await runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir, downloadsDir: downloads })
      assert.equal(mig.status, 'committed')

      // Simulate irreversible new write after cutover.
      const newNotePath = join(H, 'sessions', 'post-cutover-note.txt')
      writeFileSync(newNotePath, 'important new user work after upgrade\n')

      // First rollback attempt without confirmation -> exports delta and refuses to overwrite live dirs.
      const firstRb = await rollbackMigration({
        userDataDir: U,
        homeDir: H,
        pluginsDir: P,
        backupDir: mig.backupDir,
        journalPath: mig.journalPath,
        stopHost: async () => {},
        confirmOverwriteDelta: false,
      })
      assert.equal(firstRb.ok, false)
      assert.equal(firstRb.status, 'confirmation-required')
      assert.equal(firstRb.deltaExported, true)
      assert.ok(firstRb.delta.added.includes('H/sessions/post-cutover-note.txt'))
      assert.equal(existsSync(join(firstRb.deltaDir, 'H', 'sessions', 'post-cutover-note.txt')), true)
      assert.equal(existsSync(join(firstRb.deltaDir, 'delta-manifest.json')), true)
      // Live dirs were NOT overwritten yet.
      assert.equal(existsSync(newNotePath), true)
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop', 'package.json')), true)

      // Second rollback with explicit confirmation -> restores old snapshot while preserving delta export.
      const confirmedRb = await rollbackMigration({
        userDataDir: U,
        homeDir: H,
        pluginsDir: P,
        backupDir: mig.backupDir,
        journalPath: mig.journalPath,
        stopHost: async () => {},
        confirmOverwriteDelta: true,
      })
      assert.equal(confirmedRb.ok, true)
      assert.equal(confirmedRb.status, 'rolled-back')
      assert.equal(confirmedRb.deltaExported, true)
      assert.equal(existsSync(newNotePath), false)
      assert.equal(existsSync(join(H, 'profiles', 'vora-desktop')), false)
      assert.equal(readFileSync(join(confirmedRb.deltaDir, 'H', 'sessions', 'post-cutover-note.txt'), 'utf8'), 'important new user work after upgrade\n')
    })
  })

  it('detects referential integrity violations in assistant partners.db', async () => {
    await withTempWorkspace(root => {
      const dbPath = join(root, 'partners.db')
      const pdb = new PartnerDatabase(dbPath)
      pdb.close()

      const db = new DatabaseSync(dbPath)
      try {
        db.exec('PRAGMA foreign_keys = OFF')
        db.prepare('INSERT INTO tasks (session_id, kind, created_at) VALUES (?, ?, ?)').run('missing-sess', 'project', Date.now())
      } finally {
        db.close()
      }

      const check = verifyAssistantIntegrity(dbPath)
      assert.equal(check.ok, false)
      assert.ok(check.errors.some(e => e.includes('missing session')))
    })
  })

  it('rejects nested directory overlap (U inside H or P inside H)', async () => {
    await withTempWorkspace(async root => {
      const H = join(root, 'H')
      const U = join(H, 'nested-U')
      const P = join(root, 'P')
      mkdirSync(U, { recursive: true })
      mkdirSync(P, { recursive: true })

      await assert.rejects(
        runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir: join(root, 'state') }),
        err => err instanceof MigrationError && err.code === 'DIR_OVERLAP',
      )
    })
  })

  it('copies read-only source directories without EACCES and cleans up sibling displaced dirs', async () => {
    if (process.platform === 'win32') return
    await withTempWorkspace(async root => {
      const { U, H, P, downloads, stateDir } = seedFixture(root)
      const roDir = join(H, 'storages', 'readonly-dir')
      mkdirSync(roDir, { recursive: true })
      writeFileSync(join(roDir, 'locked.txt'), 'immutable\n')
      chmodSync(roDir, 0o500)
      try {
        const res = await runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir, downloadsDir: downloads })
        assert.equal(res.ok, true)
        assert.equal(res.status, 'committed')
        assert.equal(readFileSync(join(H, 'storages', 'readonly-dir', 'locked.txt'), 'utf8'), 'immutable\n')
        // Verify sibling displaced dirs were cleaned up after commit.
        for (const displaced of Object.values(res.journal.displacedDirs ?? {})) {
          assert.equal(existsSync(displaced), false)
        }
      } finally {
        // Ensure temp workspace cleanup succeeds even on read-only dirs.
        for (const p of [join(H, 'storages', 'readonly-dir'), join(stateDir, 'backup', 'H', 'storages', 'readonly-dir')]) {
          if (existsSync(p)) chmodSync(p, 0o700)
        }
      }
    })
  })

  it('rejects path traversal entries in snapshot-manifest.json during verifySnapshot and verifyMigration', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, downloads, stateDir } = seedFixture(root)
      const res = await runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir, downloadsDir: downloads })
      const manifestPath = join(res.backupDir, 'snapshot-manifest.json')
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
      manifest.files['H/../../escape.txt'] = { sha256: '0'.repeat(64), size: 1, mode: 0o600 }
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')

      const snapCheck = verifySnapshot(res.backupDir)
      assert.equal(snapCheck.ok, false)
      assert.ok(snapCheck.mismatches.some(m => m.reason === 'path-traversal'))

      const migCheck = verifyMigration({ targetDirs: { userDataDir: U, homeDir: H, pluginsDir: P }, backupDir: res.backupDir })
      assert.equal(migCheck.ok, false)
      assert.ok(migCheck.errors.some(e => e.includes('escapes target root')))
    })
  })

  it('skips Chromium GPUPersistentCache transient directories during snapshot and migration', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, downloads, stateDir } = seedFixture(root)
      const cacheDir = join(U, 'GPUPersistentCache', 'DawnGraphiteCache', 'SLOT')
      mkdirSync(cacheDir, { recursive: true })
      writeFileSync(join(cacheDir, 'cache.db'), 'transient-gpu-cache')

      const res = await runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir, downloadsDir: downloads })
      assert.equal(res.ok, true)
      assert.equal(res.status, 'committed')
      assert.equal(existsSync(join(res.backupDir, 'U', 'GPUPersistentCache')), false)
      assert.equal(existsSync(join(U, 'GPUPersistentCache')), false)
    })
  })

  it('cleans up stage and displaced directories containing 0o444 read-only attachment files on all platforms', async () => {
    await withTempWorkspace(async root => {
      const { U, H, P, downloads, stateDir } = seedFixture(root)
      const blobDir = join(H, 'attachments', 'v1', 'objects', 'aa')
      const blobPath = join(blobDir, 'aa112233')
      mkdirSync(blobDir, { recursive: true })
      writeFileSync(blobPath, 'immutable-attachment')
      chmodSync(blobPath, 0o444)

      const res = await runMigration({ userDataDir: U, homeDir: H, pluginsDir: P, stateDir, downloadsDir: downloads })
      assert.equal(res.ok, true)
      assert.equal(res.status, 'committed')
      assert.equal(readFileSync(blobPath, 'utf8'), 'immutable-attachment')
      assert.equal(existsSync(res.journal.stageDir), false)
      for (const displaced of Object.values(res.journal.displacedDirs ?? {})) {
        assert.equal(existsSync(displaced), false)
      }
      // Clear read-only on migrated/backup copies so temp workspace teardown succeeds on Windows.
      for (const p of [blobPath, join(res.backupDir, 'H', 'attachments', 'v1', 'objects', 'aa', 'aa112233')]) {
        if (existsSync(p)) chmodSync(p, 0o600)
      }
    })
  })
})
