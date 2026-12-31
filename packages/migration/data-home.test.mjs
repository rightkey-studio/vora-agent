/** The data moves into the product home once, whole, or stays usable where it was. */
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { movedPath, resolveDataHome } from '../data-home/index.mjs'
import { settleDataHome } from './data-home.mjs'

function setup(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-data-home-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const home = join(root, '.vora-agent')
  const legacy = join(root, '.dsh-plugins')
  const problems = []
  return {
    root, home, legacy, target: join(home, 'data'), problems,
    settle: () => settleDataHome({ home, legacy, report: error => problems.push(error) }),
    put(path, text) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text) },
    text: path => readFileSync(path, 'utf8'),
  }
}

test('data and appearance arrive in the product home, and later starts change nothing', t => {
  const { home, legacy, target, problems, settle, put, text } = setup(t)
  put(join(legacy, 'assistant/partners.db'), 'partners')
  put(join(legacy, 'vora/session.json'), 'session')
  put(join(legacy, 'theme/settings.json'), 'from 0.1.8')
  put(join(home, 'plugins/theme/settings.json'), 'current')
  put(join(home, 'plugins/theme/wallpapers/a.png'), 'picture')
  for (let start = 0; start < 2; start++) {
    assert.equal(settle(), target)
    assert.deepEqual(problems, [])
    assert.equal(existsSync(legacy), false)
    assert.equal(existsSync(join(home, 'plugins')), false)
    assert.equal(text(join(target, 'assistant/partners.db')), 'partners')
    assert.equal(text(join(target, 'vora/session.json')), 'session')
    assert.equal(text(join(target, 'theme/settings.json')), 'current')
    assert.equal(text(join(target, 'theme/wallpapers/a.png')), 'picture')
    const kept = readdirSync(target).filter(name => name.startsWith('theme.before-'))
    assert.equal(kept.length, 1)
    assert.equal(text(join(target, kept[0], 'settings.json')), 'from 0.1.8')
  }
})

test('a new installation starts in the product home', t => {
  const { home, target, problems, settle } = setup(t)
  assert.equal(settle(), target)
  assert.deepEqual(problems, [])
  assert.equal(existsSync(home), false, 'nothing to move, nothing made')
})

test('an empty folder in the new place does not hide the data, a used one is kept', t => {
  const { legacy, target, settle, put, text } = setup(t)
  put(join(legacy, 'config.json'), 'old')
  put(join(target, '.DS_Store'), '')
  assert.equal(settle(), target)
  assert.equal(text(join(target, 'config.json')), 'old')
  // An earlier version opened again in between makes the former folder anew.
  put(join(legacy, 'config.json'), 'later')
  assert.equal(settle(), target)
  assert.equal(text(join(target, 'config.json')), 'old')
  assert.equal(text(join(legacy, 'config.json')), 'later')
})

test('while a Host still runs the data stays where it is, and the next start moves it', t => {
  const { home, legacy, target, problems, settle, put, text } = setup(t)
  put(join(legacy, 'config.json'), 'kept')
  mkdirSync(home, { recursive: true })
  const host = new DatabaseSync(join(home, 'vora-host-lock.sqlite'))
  host.exec('BEGIN EXCLUSIVE')
  assert.equal(settle(), legacy)
  assert.equal(problems.length, 1)
  assert.equal(text(join(legacy, 'config.json')), 'kept')
  assert.equal(existsSync(target), false)
  host.close()
  assert.equal(settle(), target)
  assert.equal(problems.length, 1)
  assert.equal(text(join(target, 'config.json')), 'kept')
})

test('a move the system refuses leaves the data usable where it was, with its appearance', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, t => {
  const { root, home, legacy, target, problems, settle, put, text } = setup(t)
  put(join(legacy, 'config.json'), 'kept')
  put(join(home, 'plugins/theme/settings.json'), 'current')
  chmodSync(root, 0o500)
  try { assert.equal(settle(), legacy) } finally { chmodSync(root, 0o700) }
  assert.equal(problems[0].code, 'EACCES')
  assert.equal(text(join(legacy, 'config.json')), 'kept')
  assert.equal(text(join(legacy, 'theme/settings.json')), 'current')
  assert.equal(settle(), target)
  assert.equal(text(join(target, 'theme/settings.json')), 'current')
})

test('a link to another place keeps leading there', { skip: process.platform === 'win32' }, t => {
  const { root, legacy, target, problems, settle, put } = setup(t)
  put(join(root, 'elsewhere/config.json'), 'kept')
  symlinkSync(join(root, 'elsewhere'), legacy)
  assert.equal(settle(), legacy)
  assert.deepEqual(problems, [])
  assert.equal(existsSync(target), false)
})

test('a path from before the move leads to the same file now', () => {
  const homes = { former: join('/', 'u', '.dsh-plugins'), current: join('/', 'u', '.vora-agent', 'data') }
  assert.equal(movedPath(join(homes.former, 'win-aigc/assets/a.png'), homes), join(homes.current, 'win-aigc/assets/a.png'))
  for (const other of [homes.former, homes.former + '-copy/a.png', join('/', 'u', 'a.png'), join(homes.current, 'a.png')]) assert.equal(movedPath(other, homes), null, other)
})

test('the directory can only be named by an absolute path', () => {
  assert.equal(resolveDataHome(tmpdir()), tmpdir())
  for (const wrong of ['', '  ', 'data', './data']) assert.throws(() => resolveDataHome(wrong), /absolute/)
})
