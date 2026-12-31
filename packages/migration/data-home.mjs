/** Moves the user's data into the product home, once, before anything opens it (../data-home/README.md). */
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { DATA_DIRECTORY } from '../data-home/index.mjs'
import { renameWithRetry, rmWithRetry } from './lock.mjs'

const isDirectory = path => lstatSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false
const isEmpty = path => readdirSync(path).every(name => name === '.DS_Store')

// The Host holds this lock for as long as it runs (apps/host/child.mjs), whichever version it is.
function whileNoHostRuns(home, run) {
  const lock = new DatabaseSync(join(home, 'vora-host-lock.sqlite'))
  try {
    lock.exec('BEGIN EXCLUSIVE')
    return run()
  } finally { lock.close() }
}

function moveData(home, legacy, target) {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  whileNoHostRuns(home, () => {
    if (existsSync(target)) {
      rmWithRetry(join(target, '.DS_Store'), { force: true })
      rmdirSync(target)
    }
    renameWithRetry(legacy, target)
  })
}

// Up to 0.1.13 the appearance was kept apart, in the product home. What 0.1.8 had left with the other data is older: it
// makes room under another name.
function moveAppearance(home, dataHome) {
  const former = join(home, 'plugins', 'theme')
  if (!isDirectory(former)) return
  const theme = join(dataHome, 'theme')
  const arriving = theme + '.arriving'
  rmWithRetry(arriving)
  mkdirSync(dataHome, { recursive: true, mode: 0o700 })
  cpSync(former, arriving, { recursive: true, preserveTimestamps: true })
  if (existsSync(theme)) renameWithRetry(theme, `${theme}.before-${Date.now()}`)
  renameWithRetry(arriving, theme)
  rmWithRetry(former)
  if (isEmpty(dirname(former))) rmWithRetry(dirname(former))
}

/**
 * Bring the data to `<home>/data` and say where it is. A move that fails leaves everything where it was, for this start
 * and the next attempt.
 * @param {object} options
 * @param {string} options.home Product home.
 * @param {string} options.legacy Where the data was up to 0.1.13.
 * @param {(error: Error) => void} [options.report] Told why the data stays where it was.
 * @returns {string} The data directory to run on.
 */
export function settleDataHome({ home, legacy, report = () => {} }) {
  const attempt = move => {
    try { move(); return true } catch (error) { report(error); return false }
  }
  const target = join(home, DATA_DIRECTORY)
  let dataHome = target
  if (existsSync(legacy) && !(isDirectory(target) && !isEmpty(target))) {
    // A link names a place the user chose: the data stays there.
    if (!isDirectory(legacy) || !attempt(() => moveData(home, legacy, target))) dataHome = legacy
  }
  attempt(() => moveAppearance(home, dataHome))
  return dataHome
}
