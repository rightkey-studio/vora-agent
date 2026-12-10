import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { desktopRuntimeOf, desktopVersion } from './desktop/runtime.mjs'

// The upgrade gate (partners-plan §10.4): before the daily Profile moves to a
// new official Desktop, judge the release the application ships against these
// plugins, in fresh isolated homes under the temp directory (never ~/.dsh or
// ~/.dsh-plugins), with the model stub and no provider:
//   1. version fence: the application's own app-boot accepts every plugin's
//      `engines.dsh` (a plugin outside it would be skipped at launch);
//   2. interface contract and opening: check-desktop-runtime.mjs --gate boots
//      the release with every plugin, requires each active, the partner engine
//      on DSH's interfaces, the page and a partner's chat served with a turn
//      answered, Vora's tools and queue;
//   3. relaunch: check-desktop-assistant-resume.mjs --gate resumes Vora's
//      session on a second boot without minting sessions;
//   4. model switch: check-desktop-model-switch.mjs --gate has a partner's
//      next turn, and the next step after a tool, run on a newly chosen model;
//   5. image fit: check-desktop-image-fit.mjs --gate shrinks a large avatar
//      and a large picture for Codex with the release's attachment store.
// It prints one line per step and 通过 or 不通过; the exit code is 0 only when all pass.
//
//   ELECTRON_RUN_AS_NODE=1 "<App>/Contents/MacOS/<executable>" scripts/upgrade-gate.mjs <App.app> [--simulate-missing <service>] [--simulate-version <version>]
//
// --simulate-missing withholds one Host service from the Assistant (Cordis
// `isolate`), a release without that interface, to see the gate refuse it.
// --simulate-version judges the fence as if the application were that DSH
// version (the fence has no upper bound, A-129, so a newer one loads).
const repository = resolve(import.meta.dirname, '..')
const [app, ...flags] = process.argv.slice(2)
const flag = name => (flags.includes(name) ? flags[flags.indexOf(name) + 1] ?? '' : null)
const simulated = flag('--simulate-missing')
const simulatedVersion = flag('--simulate-version')
if (!app || (simulated !== null && !/^[A-Za-z][\w.-]*$/.test(simulated)) || (simulatedVersion !== null && !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(simulatedVersion)))
  throw Error('用法：upgrade-gate.mjs <App.app> [--simulate-missing <service>] [--simulate-version <version>]')
const { runtime, version: shipped } = desktopRuntimeOf(app)
const version = simulatedVersion ?? shipped
const results = []
const report = (step, passed, detail) => {
  results.push(passed)
  console.log(`${passed ? '通过' : '不通过'} · ${step}${detail ? `：${detail}` : ''}`)
}

console.log(`升级门禁：DSH ${version}（${app}${simulatedVersion ? `，实际 ${shipped}，模拟版本号` : ''}），已验证版本 ${desktopVersion}${simulated ? `，模拟缺少接口 ${simulated}` : ''}`)

// 1. The fence, decided by the application's own compatibility rule.
const { evaluatePluginCompatibility } = await import(pathToFileURL(join(runtime, 'node_modules/@deepseek-ai/dsh-app-boot/lib/index.js')))
const packages = fs.readdirSync(join(repository, 'packages')).filter(name => name.startsWith('dsh-'))
const outside = packages.flatMap(name => {
  const issue = evaluatePluginCompatibility(JSON.parse(fs.readFileSync(join(repository, 'packages', name, 'package.json'), 'utf8')), {}, version)
  return issue ? [`${name} ${JSON.stringify(issue.requirements)}`] : []
})
report('版本围栏', outside.length === 0, outside.length ? `不在范围内：${outside.join('；')}` : `${packages.length} 个插件都接受 ${version}`)

// 2 to 5. Each check boots its own isolated home; only its last lines are shown.
function check(step, script, args) {
  const child = spawnSync(process.execPath, [join(repository, 'scripts', script), app, ...args], { cwd: repository, env: process.env, encoding: 'utf8', timeout: 300_000 })
  const output = `${child.stdout ?? ''}${child.stderr ?? ''}`.trim().split('\n')
  const failure = output.find(line => /AssertionError|Error:/.test(line))
  report(step, child.status === 0, child.status === 0 ? output.at(-1) : (failure ?? output.at(-1) ?? `退出码 ${child.status}`).slice(0, 600))
}
check('接口契约与真实打开', 'check-desktop-runtime.mjs', ['--gate', ...(simulated ? ['--withhold', simulated] : [])])
check('重启恢复', 'check-desktop-assistant-resume.mjs', ['--gate'])
check('切换模型', 'check-desktop-model-switch.mjs', ['--gate'])
check('图片缩小', 'check-desktop-image-fit.mjs', ['--gate'])

const passed = results.every(Boolean)
console.log(`升级门禁：${passed ? '通过' : '不通过'}（DSH ${version}）`)
process.exitCode = passed ? 0 : 1
