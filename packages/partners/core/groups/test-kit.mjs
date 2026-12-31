// What the group tests share: a clock that moves only when told, temporary directories and a team.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after } from 'node:test'

// Per-test hooks run in registration order. The file hook runs after all registries have closed their databases.
const directories = new DisposableStack()
after(() => directories.dispose())

/** Lets every promise that can go on do so. */
export const settled = async () => { for (let round = 0; round < 20; round += 1) await new Promise(resolve => setImmediate(resolve)) }

export function fakeClock(start = Date.UTC(2026, 11, 26, 6)) {
  let [now, count] = [start, 0]
  const timers = new Map()
  return {
    now: () => now,
    setTimeout(run, ms) { timers.set(count += 1, { at: now + ms, run }); return count },
    clearTimeout(id) { timers.delete(id) },
    pending: () => timers.size,
    async advance(ms) {
      await settled()
      const end = now + ms
      for (;;) {
        const next = [...timers].filter(([, timer]) => timer.at <= end).sort(([a, x], [b, y]) => x.at - y.at || a - b)[0]
        if (!next) break
        timers.delete(next[0])
        now = Math.max(now, next[1].at)
        next[1].run()
        await settled()
      }
      now = end
      await settled()
    },
  }
}

export function temporary(_t, name = 'groups-') {
  const path = mkdtempSync(join(tmpdir(), name))
  directories.defer(() => rmSync(path, { recursive: true, force: true, maxRetries: 3 }))
  return path
}

export const TEAM = [
  ['林一', '写测试用例'], ['周明澈', '审计用例'], ['小满', '执行测试'], ['方齐', '复核测试结果'], ['苏可颂', '创意与视觉'],
]
