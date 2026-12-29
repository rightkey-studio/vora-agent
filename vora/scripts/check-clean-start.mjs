/** clean-start.mjs on a made-up user folder: nothing of the user's own data is lost, whatever the order or the moment it stops. */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { PLACES, createCleanStart } from './clean-start.mjs'

function setup(t) {
  const home = mkdtempSync(join(tmpdir(), 'hx-clean-start-')), trash = join(home, 'trash')
  t.after(() => rmSync(home, { recursive: true, force: true }))
  mkdirSync(trash)
  let count = 0, busy = false
  const start = createCleanStart({
    home, stamp: () => String(++count), close: () => { if (busy) throw Error('hx-busy') },
    discard: folder => renameSync(folder, join(trash, String(readdirSync(trash).length))),
  })
  const fill = (text, places = PLACES) => { for (const [, path] of places) { mkdirSync(join(home, path), { recursive: true }); writeFileSync(join(home, path, 'data'), text) } }
  const now = () => PLACES.map(([, path]) => existsSync(join(home, path)) ? readFileSync(join(home, path, 'data'), 'utf8') : null)
  const thrown = index => readdirSync(join(trash, String(index))).map(name => readFileSync(join(trash, String(index), name, 'data'), 'utf8'))
  return { home, start, fill, now, thrown, backups: join(home, '.vora-agent-backups'), hold: value => { busy = value } }
}
const all = text => PLACES.map(() => text)

test('clean puts the data aside, restore brings it back, and the demo goes to the trash', t => {
  const { start, fill, now, thrown } = setup(t)
  fill('mine')
  assert.equal(start.clean(), 'saved')
  assert.deepEqual([now(), start.status().demo], [all(null), true])
  fill('demo')
  assert.equal(start.restore(), true)
  assert.deepEqual([now(), start.status().demo, thrown(0)], [all('mine'), false, all('demo')])
  assert.equal(start.restore(), false)
  assert.deepEqual(now(), all('mine'))
})

test('a second take clears the first and never touches the backup', t => {
  const { start, fill, now, thrown } = setup(t)
  fill('mine')
  start.clean()
  fill('take-1')
  assert.equal(start.clean(), 'cleared')
  assert.equal(start.clean(), 'empty')
  assert.deepEqual(thrown(0), all('take-1'))
  fill('take-2')
  start.restore()
  assert.deepEqual(now(), all('mine'))
})

test('keep goes on with the data in use', t => {
  const { start, fill, now, thrown } = setup(t)
  assert.equal(start.keep(), false)
  fill('old')
  start.clean()
  fill('new')
  assert.equal(start.keep(), true)
  assert.deepEqual([now(), thrown(0), start.status().demo], [all('new'), all('old'), false])
})

test('places that were not there stay away', t => {
  const { start, fill, now } = setup(t), some = PLACES.slice(0, 2)
  fill('mine', some)
  start.clean()
  fill('demo')
  start.restore()
  assert.deepEqual(now(), PLACES.map((_, index) => index < 2 ? 'mine' : null))
})

test('nothing moves while the app runs', t => {
  const { start, fill, now, hold } = setup(t)
  fill('mine')
  hold(true)
  assert.throws(() => start.clean(), /hx-busy/)
  assert.deepEqual([now(), start.status().demo], [all('mine'), false])
})

test('a run cut off half-way is made whole by the next', t => {
  for (const half of ['saving', 'returning']) for (const next of ['clean', 'restore']) {
    const { home, start, fill, now, backups } = setup(t)
    fill('mine')
    mkdirSync(join(backups, half), { recursive: true })
    for (const [name, path] of PLACES.slice(0, 3)) renameSync(join(home, path), join(backups, half, name))
    assert.equal(start.status().cutOff, true)
    start[next]()
    if (next === 'clean') { assert.deepEqual(now(), all(null)); start.restore() }
    assert.deepEqual([now(), start.status().cutOff], [all('mine'), false], `${half}, then ${next}`)
  }
})

test('data in the way of a cut-off run is not overwritten', t => {
  const { home, start, fill, now, backups } = setup(t)
  fill('mine')
  mkdirSync(join(backups, 'returning'), { recursive: true })
  renameSync(join(home, PLACES[0][1]), join(backups, 'returning', PLACES[0][0]))
  fill('other', PLACES.slice(0, 1))
  assert.throws(() => start.restore(), /没有覆盖/)
  assert.equal(now()[0], 'other')
  assert.equal(readFileSync(join(backups, 'returning', PLACES[0][0], 'data'), 'utf8'), 'mine')
})
