// Scripted replies for the Antigravity settings checks. The Windows fixture runs as a Node single executable.
import { appendFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const command = process.argv.slice(2).join(' ')
const env = process.env
appendFileSync(env.AGY_FAKE_LOG, command + '\n')
function reply(value, message, code) {
  if (value) console.log(value)
  else {
    console.error(message)
    process.exitCode = code
  }
}
switch (command) {
  case '--version': reply(env.AGY_FAKE_VERSION, 'broken install', 3); break
  case 'login --status': process.exitCode = Number(env.AGY_FAKE_STATUS || 0); break
  case 'usage --json': reply(env.AGY_FAKE_USAGE, 'quota service down', 2); break
  case 'update':
    if (env.AGY_FAKE_UPDATE !== 'ok') reply(null, 'update server unreachable', 1)
    break
  case 'login':
    if (env.AGY_FAKE_LOGIN_SLEEP) await sleep(Number(env.AGY_FAKE_LOGIN_SLEEP) * 1000)
    if (env.AGY_FAKE_LOGIN !== 'ok') reply(null, 'sign-in refused by Google', 1)
    break
  default: process.exitCode = 9
}
