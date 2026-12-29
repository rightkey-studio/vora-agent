#!/usr/bin/env node
/**
 * A clean Vora Agent for recording a demo, with your own data put aside and put back afterwards. macOS, installed version.
 *
 *   node vora/scripts/clean-start.mjs            what is in use now, and the commands
 *   node vora/scripts/clean-start.mjs clean      put your data aside; the app then starts as a new installation
 *   node vora/scripts/clean-start.mjs restore    put your data back; what was made meanwhile goes to the Trash
 *   node vora/scripts/clean-start.mjs keep       go on with what is in use now; the data put aside goes to the Trash
 *
 * Your data is put aside once: another `clean` before `restore` only clears what was made since. Everything is moved, not
 * copied, so it takes no time and no space. A run that was cut off is undone or finished by the next one.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, renameSync, rmdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PRODUCT_APP_ID, PRODUCT_HOME_DIRECTORY, PRODUCT_NAME } from '../independent/brand.mjs'

/** What the installed app keeps outside its bundle: the name in the backup, and where it belongs in the user's folder. */
export const PLACES = Object.entries({
  home: PRODUCT_HOME_DIRECTORY,
  plugins: '.dsh-plugins',
  migration: '.vora-migration',
  window: `Library/Application Support/${PRODUCT_NAME}`,
  logs: `Library/Logs/${PRODUCT_NAME}`,
  cache: `Library/Caches/${PRODUCT_APP_ID}`,
  network: `Library/HTTPStorages/${PRODUCT_APP_ID}`,
})

/**
 * @param {object} options
 * @param {string} options.home The user's folder.
 * @param {() => void} options.close Quits the app, and throws while it or another program still uses the data.
 * @param {(path: string) => void} options.discard Moves a folder to the Trash.
 * @param {() => string} options.stamp Names the folder of discarded data.
 */
export function createCleanStart({ home, close, discard, stamp }) {
  const root = join(home, '.vora-agent-backups')
  // `saving` turns into `main` once it is complete, and `main` into `returning` before it is emptied.
  const main = join(root, 'main'), saving = join(root, 'saving'), returning = join(root, 'returning')
  const inUse = () => PLACES.filter(([, path]) => existsSync(join(home, path)))

  function take(to) {
    mkdirSync(to, { recursive: true, mode: 0o700 })
    for (const [name, path] of inUse()) renameSync(join(home, path), join(to, name))
  }
  function putBack(from) {
    const held = PLACES.filter(([name]) => existsSync(join(from, name)))
    const taken = held.filter(([, path]) => existsSync(join(home, path)))
    if (taken.length) throw Error(`这些位置已经有数据，没有覆盖：${taken.map(([, path]) => join(home, path)).join('、')}\n备份还在 ${from}`)
    for (const [name, path] of held) {
      mkdirSync(join(home, path, '..'), { recursive: true })
      renameSync(join(from, name), join(home, path))
    }
    rmdirSync(from)
  }
  /** Whatever a run that was cut off left half-way goes back to where it belongs. */
  function recover() {
    for (const half of [saving, returning]) if (existsSync(half)) putBack(half)
  }
  function throwAway(label) {
    if (!inUse().length) return null
    const folder = join(root, `${PRODUCT_NAME} ${label} ${stamp()}`)
    take(folder)
    discard(folder)
    return folder
  }

  return {
    /** @returns {{ demo: boolean, cutOff: boolean, left: string[] }} `demo`: your data is put aside. `left`: discarded folders that did not reach the Trash. */
    status: () => ({
      demo: existsSync(main), cutOff: existsSync(saving) || existsSync(returning),
      left: existsSync(root) ? readdirSync(root).filter(name => name.startsWith(PRODUCT_NAME)).map(name => join(root, name)) : [],
    }),
    /** @returns {'saved' | 'cleared' | 'empty'} */
    clean() {
      close()
      recover()
      if (existsSync(main)) return throwAway('演示数据') ? 'cleared' : 'empty'
      if (!inUse().length) return 'empty'
      take(saving)
      renameSync(saving, main)
      return 'saved'
    },
    /** @returns {boolean} False when nothing is put aside. */
    restore() {
      const half = existsSync(saving) || existsSync(returning)
      if (!half && !existsSync(main)) return false
      close()
      recover()
      if (!existsSync(main)) return true
      throwAway('演示数据')
      renameSync(main, returning)
      putBack(returning)
      return true
    },
    /** @returns {boolean} False when nothing is put aside. */
    keep() {
      if (!existsSync(main)) return false
      const folder = join(root, `${PRODUCT_NAME} 旧的主要数据 ${stamp()}`)
      renameSync(main, folder)
      discard(folder)
      return true
    },
  }
}

const quiet = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
const APP = `/Applications/${PRODUCT_NAME}.app/Contents/`
/** @returns {boolean} Whether any process of the installed app runs. */
function running() {
  return execFileSync('ps', ['-axo', 'command='], { ...quiet, maxBuffer: 1 << 26 }).split('\n').some(line => line.startsWith(APP))
}
/** The programs that hold a file in the data, such as DeepSeek Harness on the web, which shares `.dsh-plugins`. */
function holders(home) {
  let listed
  // lsof ends with 1 when it could not read every process, and still lists the others.
  try { listed = execFileSync('lsof', ['-n', '-P', '-u', String(process.getuid()), '-F', 'cn'], { ...quiet, maxBuffer: 1 << 28 }) } catch (error) { listed = error.stdout ?? '' }
  // Spotlight reads files that have just moved; it neither writes them nor minds when they move again.
  const spotlight = /^(mds|mdworker|mdsync)/
  const roots = PLACES.map(([, path]) => join(home, path) + '/'), found = new Set()
  let command = ''
  for (const line of listed.split('\n')) {
    if (line[0] === 'c') command = line.slice(1)
    else if (line[0] === 'n' && !spotlight.test(command) && roots.some(path => line.startsWith(path, 1))) found.add(command)
  }
  return [...found]
}
function close(home) {
  if (running()) {
    console.log(`正在退出 ${PRODUCT_NAME}…`)
    // The app may ask about work in progress; what counts is whether it is gone below.
    try { execFileSync('osascript', ['-e', `quit app id "${PRODUCT_APP_ID}"`], { ...quiet, timeout: 30_000 }) } catch { /* Checked below. */ }
    for (const end = Date.now() + 30_000; running() && Date.now() < end;) execFileSync('sleep', ['0.5'])
    if (running()) throw Error(`${PRODUCT_NAME} 还没有退出，可能有任务在进行。手动退出后再运行一次，数据没有动。`)
  }
  const using = holders(home)
  if (using.length) throw Error(`还有程序在使用这些数据：${using.join('、')}。关掉以后再运行一次，数据没有动。`)
}
function discard(folder) {
  try {
    execFileSync('/usr/bin/trash', [folder], quiet)
    console.log(`已移到废纸篓：${basename(folder)}`)
  } catch { console.log(`没能移到废纸篓，留在这里，不要的话自己删除：\n  ${folder}`) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const home = homedir(), command = process.argv[2]
  const start = createCleanStart({ home, close: () => close(home), discard, stamp: () => new Date().toLocaleString('sv').replaceAll(':', '') })
  try {
    if (process.platform !== 'darwin') throw Error('只支持 macOS。')
    if (command === 'clean') {
      const did = start.clean()
      console.log({ saved: '你的数据已经备份，', cleared: '你自己的数据仍在备份里，', empty: '本来就是干净的，' }[did] + `现在打开 ${PRODUCT_NAME} 就是全新安装的样子。`)
      if (start.status().demo) console.log('录完运行 restore 换回你自己的数据。')
    } else if (command === 'restore') {
      console.log(start.restore() ? '已经换回你自己的数据。' : '没有备份可以恢复，现在用的就是你自己的数据。')
    } else if (command === 'keep') {
      console.log(start.keep() ? '以后就用现在这份数据。' : '没有备份，现在用的就是你自己的数据。')
    } else {
      if (command) console.log(`没有这个命令：${command}\n`)
      const { demo, cutOff, left } = start.status()
      console.log(cutOff ? '上次没有做完，再运行一次 clean 或 restore 会接着处理。' : demo ? '现在是演示环境，你自己的数据在备份里。' : '现在用的是你自己的数据，没有备份。')
      for (const folder of left) console.log(`没能移到废纸篓的旧数据：${folder}`)
      console.log('\n  clean    备份你的数据，换成全新安装的样子\n  restore  换回你的数据，演示数据移到废纸篓\n  keep     以后就用现在这份，原来的备份移到废纸篓')
      if (command) process.exitCode = 1
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
