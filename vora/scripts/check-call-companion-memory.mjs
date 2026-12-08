import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { BUNDLES, verifyCompanion } from '../packages/dsh-call/companion/artifact.js'

// The Host publishes a snapshot every 250 ms and each one normally arrives as its own pipe read. A stdin reader whose
// autorelease pool is never drained retained about 20 KB per read, so this drives the bundled binary one message per
// read and requires native memory to stay flat.
const binary = await verifyCompanion(join(BUNDLES, 'darwin-' + process.arch))
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const deadline = label => new Promise((resolve, reject) => setTimeout(() => reject(Error('原生悬浮未返回：' + label)), 10000).unref())
const encode = body => JSON.stringify({ protocol: 'companion/1', ...body }) + '\n'
const children = []

function launch() {
  const child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, DSH_COMPANION_TEST_PASSIVE: '1' } })
  const waiters = []
  child.messages = []
  child.exited = new Promise(resolve => child.once('exit', code => resolve(code)))
  createInterface({ input: child.stdout }).on('line', line => {
    const message = JSON.parse(line)
    child.messages.push(message)
    for (const waiter of waiters.filter(entry => entry.match(message))) { waiters.splice(waiters.indexOf(waiter), 1); waiter.resolve(message) }
  })
  child.next = (match, label) => {
    const found = child.messages.find(match)
    if (found) return Promise.resolve(found)
    return Promise.race([new Promise(resolve => waiters.push({ match, resolve })), deadline(label)])
  }
  children.push(child)
  return child
}

try {
  const child = launch()
  await child.next(message => message.type === 'hello', 'hello')
  // Main-queue delivery is ordered, so a script result proves every earlier snapshot was already decoded and handled.
  const settle = async value => {
    child.stdin.write(encode({ type: 'test', script: String(value) }))
    await child.next(message => message.value?.testResult === value, 'test ' + value)
  }
  const footprint = () => Number(/Footprint:\s+([\d,]+)/.exec(execFileSync('/usr/bin/footprint', ['-f', 'bytes', String(child.pid)], { encoding: 'utf8' }))[1].replaceAll(',', ''))
  let sequence = 0
  const publish = async count => {
    for (let index = 0; index < count; index++) {
      sequence++
      child.stdin.write(encode({ type: 'snapshot', generation: 'memory-check', sequence, visible: false, reason: '', config: { characterEnabled: true, presentationMode: 'auto' },
        voice: { instanceId: 'memory-check', snapshotSequence: sequence, state: { phase: 'idle', transcript: '测试转写'.repeat(100), playbackLevel: 0 }, run: null, cursor: sequence, events: [] },
        presentation: { revision: 1, initialized: true, appScale: 1, systemPosition: { x: 1200, y: 40, display: '1' }, view: { model: 'eva', motion: true, tracking: true } } }))
      await pause(1)
    }
    await settle(sequence)
  }
  await publish(300)
  const before = footprint()
  await publish(2000)
  const growth = footprint() - before
  assert.ok(growth < 4 * 1048576, `2000 条快照后原生内存增长 ${(growth / 1048576).toFixed(1)} MB，读取循环正在保留每次读取的对象`)

  const split = encode({ type: 'test', script: '6*7' })
  child.stdin.write(split.slice(0, 12)); await pause(100); child.stdin.write(split.slice(12))
  await child.next(message => message.value?.testResult === 42, 'split line')
  child.stdin.write(encode({ type: 'test', script: '"first"' }) + encode({ type: 'test', script: '"second"' }))
  await child.next(message => message.value?.testResult === 'second', 'coalesced lines')
  assert.deepEqual(child.messages.filter(message => typeof message.value?.testResult === 'string').map(message => message.value.testResult), ['first', 'second'])
  child.stdin.end()
  assert.equal(await child.exited, 0, 'Host 管道 EOF 正常退出')

  const oversized = launch()
  await oversized.next(message => message.type === 'hello', 'hello')
  oversized.stdin.on('error', () => {})
  oversized.stdin.write('{' + 'x'.repeat(1048600))
  assert.equal((await oversized.next(message => message.type === 'failed', 'oversized')).reason, 'Host 消息超过限制')
  await oversized.exited
  console.log(`call companion memory: 2000 single-read snapshots grew ${(growth / 1048576).toFixed(2)} MB; split, coalesced, EOF and oversized input passed`)
} finally { for (const child of children) child.kill() }
