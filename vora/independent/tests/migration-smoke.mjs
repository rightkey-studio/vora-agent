/** End-to-end M6-A migration smoke: M0 fixtures -> migrate -> 2x idempotent -> boot real independent Host -> continue session & save new task -> rollback with delta. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { rollbackMigration, runMigration } from '../../packages/migration/index.mjs'
import { PartnerDatabase } from '../../packages/partners/core/partners/database.js'
import { WorkbenchStore } from '../../packages/app-workbench/model/store.js'
import { Workbench } from '../../packages/app-workbench/model/workbench.js'
import { NewsStore } from '../../packages/dsh-news/dsh/store.js'
import { createWorkbenchApp } from '../../packages/app-workbench/index.mjs'

const FIXTURE_ROUTE = { engine: 'dsh', preset: 'standard', provider: 'hx-mig-stub', model: 'hx-mig-model' }

function writeJson(filePath, data, mode) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', mode && process.platform !== 'win32' ? { mode } : undefined)
}

function seedM0Fixtures(root) {
  const U = join(root, 'U')
  const H = join(root, 'H')
  const P = join(root, 'P')
  const downloads = join(root, 'Downloads')
  const workspace = join(root, 'workspace')
  for (const dir of [U, H, P, downloads, workspace]) mkdirSync(dir, { recursive: true })

  // U: Desktop settings, keybindings, background-close, stale locale-cache
  writeJson(join(U, 'desktop', 'settings.json'), {
    updateChannel: 'stable',
    confirmClose: true,
    locale: 'zh-CN',
    customFlag: 'preserved',
  })
  writeJson(join(U, 'keybindings.json'), [{ command: 'vora.open-settings', accelerator: 'Command+,', platform: 'darwin' }])
  writeFileSync(join(U, 'background-close-confirmed'), '1\n')
  mkdirSync(join(U, 'desktop', 'locale-cache'), { recursive: true })
  writeFileSync(join(U, 'desktop', 'locale-cache', 'stale.json'), '{"stale":true}\n')

  // H: legacy 0.1.8 desktop profile, sessions, attachments, storages, credentials
  writeJson(join(H, 'profiles', 'desktop', 'package.json'), {
    name: 'desktop',
    private: true,
    dependencies: { '@deepseek-ai/dsh-base': '0.2.2-rc.5', '@dsh-plugins/dsh-assistant': '0.1.8' },
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@dsh-plugins/dsh-assistant'] } },
  })
  writeFileSync(join(H, 'profiles', 'desktop', 'cordis.patch.yml'), '[]\n')
  mkdirSync(join(H, 'sessions'), { recursive: true })
  mkdirSync(join(H, 'attachments', 'v1'), { recursive: true })
  writeFileSync(join(H, 'attachments', 'v1', 'seed.txt'), 'm0-attachment\n')
  mkdirSync(join(H, 'storages'), { recursive: true })
  writeFileSync(join(H, '.anonymous-user-id'), 'm0-anon-id\n')
  writeFileSync(join(H, '.credentials.yaml'), 'version: 1\nrefs: {}\n')
  if (process.platform !== 'win32') chmodSync(join(H, '.credentials.yaml'), 0o600)

  // P: config.json, vora guest/session, assistant partners.db, workbench.sqlite, news.sqlite, content, hub, theme
  writeJson(join(P, 'config.json'), {
    assistant: {
      backgroundMaintenance: false,
      autoRecall: false,
      apps: { order: ['panel:files', 'workbench', 'news'], placement: { 'panel:files': 'sidebar' } },
    },
    'dsh-news': { collectEnabled: false, modelCallsEnabled: false },
  }, 0o600)
  writeJson(join(P, 'vora', 'guest.json'), { guest: true }, 0o600)

  // Assistant partners.db with pre-existing partner + canonical session + complete PartnerHome layout
  mkdirSync(join(P, 'assistant'), { recursive: true })
  const partnerId = randomUUID()
  const canonicalSessionId = randomUUID()
  const now = Date.now()
  const partnerHome = join(P, 'assistant', 'partners', partnerId)
  for (const sub of ['workspace', 'memories', 'skills']) {
    mkdirSync(join(partnerHome, sub), { recursive: true, ...(process.platform !== 'win32' ? { mode: 0o700 } : {}) })
  }
  writeFileSync(join(partnerHome, 'system_prompt.md'), '')
  writeFileSync(join(partnerHome, 'workbench.json'), JSON.stringify({ directories: [] }, null, 2) + '\n')
  writeFileSync(join(partnerHome, 'memories', 'USER.md'), '')
  writeFileSync(join(partnerHome, 'memories', 'MEMORY.md'), '')
  writeFileSync(join(partnerHome, 'SOUL.md'), '简洁回复。\n')
  const pdb = new PartnerDatabase(join(P, 'assistant', 'partners.db'))
  try {
    pdb.transaction(() => {
      pdb.run(
        'INSERT INTO sessions (id, title, working_dir, engine, engine_session_id, route_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        canonicalSessionId, 'M0 Partner Chat', null, 'dsh', null, JSON.stringify(FIXTURE_ROUTE), now, now,
      )
      pdb.run(
        'INSERT INTO partner_profiles (id, kind, display_name, name_key, current_version, canonical_session_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        partnerId, 'custom', 'M0迁移伙伴', 'm0迁移伙伴', 1, canonicalSessionId, now, now,
      )
      pdb.run(
        'INSERT INTO partner_profile_versions (id, partner_id, version, display_name, description, avatar, identity_source, system_prompt, capabilities_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        'm0-ver-1', partnerId, 1, 'M0迁移伙伴', '', '', '简洁回复。', '', '{}', now,
      )
      pdb.run(
        'INSERT INTO partner_session_links (partner_id, session_id, role, profile_version, created_at) VALUES (?, ?, ?, ?, ?)',
        partnerId, canonicalSessionId, 'canonical', 1, now,
      )
    })
  } finally {
    pdb.close()
  }

  // Workbench SQLite with 1 space, 1 project, 1 item
  mkdirSync(join(P, 'workbench'), { recursive: true })
  const wbStore = new WorkbenchStore(join(P, 'workbench', 'workbench.sqlite'))
  try {
    const board = new Workbench(wbStore)
    const actor = { kind: 'human', ref: 'm0-seed' }
    const space = board.createSpace({ key: 'M0S', name: 'M0 Space' }, actor).space
    const project = board.createProject({ spaceId: space.id, title: 'M0 Project', outcome: 'Migrated', status: 'active' }, actor).project
    board.createItem({ spaceId: space.id, projectId: project.id, title: 'M0 Item' }, actor)
  } finally {
    wbStore.close()
  }

  // News SQLite with 1 article
  const newsStore = new NewsStore(join(P, 'news', 'news.sqlite'))
  try {
    const source = newsStore.sources()[0]
    newsStore.ingest(source, { title: 'M0 Release', url: 'https://example.com/m0' })
  } finally {
    newsStore.close()
  }

  // Content download ledger
  const sampleFile = join(downloads, 'm0-sample.png')
  writeFileSync(sampleFile, Buffer.from('m0-png'))
  writeJson(join(P, 'content', 'parse-downloads.json'), { ['a'.repeat(32)]: [{ path: sampleFile }] })
  writeJson(join(P, 'hub', 'updates.json'), { version: '0.1.8' })
  mkdirSync(join(P, 'theme', 'wallpapers'), { recursive: true })
  writeFileSync(join(P, 'theme', 'wallpapers', 'm0.png'), Buffer.from('wp'))

  return { U, H, P, downloads, workspace, partnerId, canonicalSessionId }
}

async function runHostChild(runtime, partnerId, canonicalSessionId) {
  const root = process.cwd()
  const home = join(root, 'H')
  const workspace = join(root, 'workspace')

  const realFetch = globalThis.fetch
  globalThis.fetch = (resource, init) => {
    const url = new URL(resource instanceof Request ? resource.url : resource)
    if (url.hostname !== '127.0.0.1') return Promise.reject(Error('non-loopback request blocked by migration smoke'))
    return realFetch(resource, { ...init, redirect: 'manual' })
  }

  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')).href)
  const app = await start({ home, port: 0 })
  let code = 1
  try {
    const ctx = app.ctx
    await ctx.loader.await()

    // Install offline stub LLM adapter & owner admission probe.
    const anchor = join(runtime, 'node_modules', '@deepseek-ai', 'dsh', 'package.json')
    const { LlmAdapter } = await import(pathToFileURL(createRequire(anchor).resolve('@deepseek-ai/dsh-llm')).href)
    class OfflineAdapter extends LlmAdapter {
      async resolveModel(provider, model) { return { provider, id: model, name: model, context: { contextWindow: 200000 } } }
      async *stream() {
        yield { type: 'block-start', index: 0, blockType: 'text' }
        yield { type: 'text-delta', index: 0, text: 'migrated-session-continued-ok' }
        yield { type: 'block-end', index: 0, block: { type: 'text', text: 'migrated-session-continued-ok' } }
        yield { type: 'usage', usage: { inputTokens: 8, outputTokens: 4 } }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
    }
    await ctx.plugin({
      name: 'vora-migration-smoke-probe',
      inject: ['connection', 'webServer', 'llm'],
      apply(scope) {
        scope.llm.registerAdapter([FIXTURE_ROUTE.provider], new OfflineAdapter())
        scope.effect(() => scope.webServer.register({
          name: 'migration-probe-admission',
          kind: 'exact',
          path: '/',
          handler(req, res) {
            if (scope.connection.authorizeIndex(req, res)) { res.writeHead(204); res.end() }
          },
        }), 'admit migration smoke')
      },
    })

    const origin = ctx.webServer.getOrigin()
    const admission = await fetch(ctx.connection.authenticatedUrl(origin + '/'), { redirect: 'manual' })
    assert.equal(admission.status, 303)
    const cookie = admission.headers.get('set-cookie')?.split(';')[0]
    assert(cookie, 'missing owner cookie')

    async function rpc(channel, method, payload = {}) {
      const res = await fetch(`${origin}/${channel}/${method}`, {
        method: 'POST',
        headers: { origin, cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload }),
        signal: AbortSignal.timeout(15000),
      })
      assert.equal(res.status, 200, `${channel}/${method}`)
      const body = await res.json()
      assert.equal(body.result?.ok, true, `${channel}/${method} failed: ${JSON.stringify(body.result?.error)}`)
      return body.result.value
    }

    // 1. Verify migrated workbench space is intact.
    const workbench = createWorkbenchApp({ pluginsRoot: process.env.DSH_PLUGINS_HOME })
    let shell
    try {
      const result = await workbench.dispatch('shell/get', {}, AbortSignal.timeout(15000))
      assert.equal(result?.ok, true, 'workbench shell/get failed: ' + JSON.stringify(result?.error))
      shell = result.value
    } finally { await workbench.close() }
    assert.ok(shell.spaces.some(s => s.key === 'M0S'), 'migrated workbench space M0S not found')

    // 2. Verify migrated partner & session exist, then continue the old session.
    const { registry, conductor } = ctx.get('assistantPartners')
    const partner = registry.get(partnerId)
    assert.equal(partner.id, partnerId)
    assert.equal(partner.canonicalSessionId, canonicalSessionId)

    const { promise, resolve: done } = Promise.withResolvers()
    const stop = conductor.subscribe(partnerId, event => { if (event.type === 'turn-end') done(event) })
    const timer = setTimeout(() => done({ outcome: 'timeout' }), 30000)
    try {
      await rpc('dsh-assistant', 'partners/send', { chatId: partnerId, clientId: randomUUID(), text: 'continue after migration' })
      const turnEnd = await promise
      assert.equal(turnEnd.outcome, 'completed', JSON.stringify({ turnEnd, messages: registry.messages(canonicalSessionId) }))
    } finally {
      clearTimeout(timer)
      stop()
    }

    const updatedSession = registry.session(canonicalSessionId)
    assert.ok(updatedSession.engineSessionId, 'expected engineSessionId after continuing migrated session')
    const agent = ctx.agents.get(updatedSession.engineSessionId)
    await agent.whenIdle()
    await ctx.sessions.flush(agent.session)

    const chat = await rpc('dsh-assistant', 'partners/chat', { chatId: partnerId })
    assert.equal(chat.messages.length, 2)
    assert.ok(JSON.stringify(chat.messages[1]).includes('migrated-session-continued-ok'))

    // 3. Create, run, and save a new task in the migrated independent Host.
    const migratedProject = registry.createProject({ name: 'migrated', folders: [workspace] })
    const newTask = registry.createTask({ kind: 'project', projectId: migratedProject.id, route: FIXTURE_ROUTE })
    assert.ok(newTask.id)
    const { promise: taskDone, resolve: resolveTask } = Promise.withResolvers()
    const stopTask = conductor.subscribe(newTask.id, event => { if (event.type === 'turn-end') resolveTask(event) })
    const taskTimer = setTimeout(() => resolveTask({ outcome: 'timeout' }), 30000)
    try {
      await rpc('dsh-assistant', 'partners/send', { chatId: newTask.id, clientId: randomUUID(), text: 'save new task after migration' })
      assert.equal((await taskDone).outcome, 'completed')
    } finally {
      clearTimeout(taskTimer)
      stopTask()
    }
    const taskSession = registry.session(newTask.id)
    if (taskSession.engineSessionId) {
      const taskAgent = ctx.agents.get(taskSession.engineSessionId)
      await taskAgent.whenIdle()
      await ctx.sessions.flush(taskAgent.session)
    }
    const tasksList = await rpc('dsh-assistant', 'tasks/list')
    assert.ok(tasksList.tasks.some(t => t.id === newTask.id), 'new task was not saved')

    writeFileSync(join(root, 'host-smoke-report.json'), JSON.stringify({
      ok: true,
      partnerId,
      canonicalSessionId,
      engineSessionId: updatedSession.engineSessionId,
      messagesAfterContinue: chat.messages.length,
      savedTaskId: newTask.id,
      workbenchSpaces: shell.spaces.length,
    }, null, 2) + '\n')
    code = 0
  } finally {
    await app.shutdown.shutdown(code)
  }
}

async function runParent(runtime) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-mig-smoke-')))
  try {
    const stateDir = join(root, 'migration-state')
    const { U, H, P, downloads, partnerId, canonicalSessionId } = seedM0Fixtures(root)

    // 1. Run migration (1st pass).
    const first = await runMigration({
      userDataDir: U,
      homeDir: H,
      pluginsDir: P,
      stateDir,
      runtimeDir: runtime,
      downloadsDir: downloads,
      browserPrefs: { 'dsh.workspace.view.v5': { pane: 'chat' }, 'dsh-vora.home-suggestions.hidden': true },
    })
    assert.equal(first.ok, true)
    assert.equal(first.status, 'committed')
    assert.equal(first.verification.ok, true)

    // 2. Run migration a 2nd time -> idempotent with zero duplicates.
    const second = await runMigration({
      userDataDir: U,
      homeDir: H,
      pluginsDir: P,
      stateDir,
      runtimeDir: runtime,
      downloadsDir: downloads,
    })
    assert.equal(second.ok, true)
    assert.equal(second.status, 'already-committed')
    assert.equal(second.idempotent, true)
    assert.deepEqual(second.verification.counts, first.verification.counts)

    // 3. Boot real isolated independent Host against migrated H & P.
    const command = [process.execPath, import.meta.filename, runtime, '--child', partnerId, canonicalSessionId]
    if (process.platform === 'darwin') {
      const rules = '(version 1)(allow default)(deny file-write*)(allow file-write* (subpath (param "HOME")) (literal "/dev/null"))'
      command.unshift('/usr/bin/sandbox-exec', '-D', 'HOME=' + root, '-p', rules)
    }
    const child = spawnSync(command[0], command.slice(1), {
      cwd: root,
      encoding: 'utf8',
      timeout: 90000,
      killSignal: 'SIGKILL',
      maxBuffer: 4 * 1024 * 1024,
      env: {
        PATH: process.platform === 'win32' ? process.env.PATH : [dirname(process.execPath), '/usr/bin', '/bin'].join(delimiter),
        SystemRoot: process.env.SystemRoot,
        ComSpec: process.env.ComSpec,
        PATHEXT: process.env.PATHEXT,
        HOME: root,
        USERPROFILE: root,
        APPDATA: join(root, 'roaming'),
        LOCALAPPDATA: join(root, 'local'),
        TEMP: root,
        TMP: root,
        TMPDIR: root,
        CODEX_HOME: join(root, '.codex'),
        DSH_HOME: H,
        DSH_PLUGINS_HOME: P,
        DSH_VORA_PROVIDER: 'mock',
      },
    })
    if (child.error) throw child.error
    if (child.status !== 0) {
      throw new Error('Independent Host child failed:\n' + (child.stderr || child.stdout).slice(-4000))
    }
    const hostReport = JSON.parse(readFileSync(join(root, 'host-smoke-report.json'), 'utf8'))
    assert.equal(hostReport.ok, true)

    // 4. Rollback after Host writes: first attempt exports delta & requires confirmation; confirmed rollback restores pre-migration snapshot.
    const rbPending = await rollbackMigration({
      userDataDir: U,
      homeDir: H,
      pluginsDir: P,
      backupDir: first.backupDir,
      journalPath: first.journalPath,
      confirmOverwriteDelta: false,
    })
    assert.equal(rbPending.ok, false)
    assert.equal(rbPending.status, 'confirmation-required')
    assert.equal(rbPending.deltaExported, true)
    assert.equal(existsSync(join(rbPending.deltaDir, 'delta-manifest.json')), true)

    const rbConfirmed = await rollbackMigration({
      userDataDir: U,
      homeDir: H,
      pluginsDir: P,
      backupDir: first.backupDir,
      journalPath: first.journalPath,
      confirmOverwriteDelta: true,
    })
    assert.equal(rbConfirmed.ok, true)
    assert.equal(rbConfirmed.status, 'rolled-back')
    assert.equal(existsSync(join(H, 'profiles', 'vora-desktop')), false)
    assert.equal(existsSync(join(U, 'desktop', 'locale-cache', 'stale.json')), true)

    console.log(JSON.stringify({
      ok: true,
      migration: first.status,
      idempotent2x: second.status,
      host: hostReport,
      rollback: {
        confirmationRequiredFirst: rbPending.status === 'confirmation-required',
        deltaExported: rbConfirmed.deltaExported,
        restoredFiles: rbConfirmed.restoredFiles,
      },
    }, null, 2))
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
}

assert(process.argv[2], 'usage: node migration-smoke.mjs <runtime>')
const runtime = realpathSync(resolve(process.argv[2]))
if (process.argv[3] === '--child') {
  await runHostChild(runtime, process.argv[4], process.argv[5])
} else {
  await runParent(runtime)
}
