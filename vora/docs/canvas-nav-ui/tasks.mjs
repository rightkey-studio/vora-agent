/** Sample tasks for the mock: a throwaway database is filled through the product's own model, then every read the page makes is kept. */
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorkbenchApp } from '../../packages/app-workbench/index.mjs'

const ui = { kind: 'human', ref: 'user', source: { kind: 'workbench-ui' } }

/** @returns {Promise<Record<string, unknown>>} Answers by endpoint and payload. */
export async function taskAnswers() {
  const pluginsRoot = realpathSync(mkdtempSync(join(tmpdir(), 'vora-canvas-nav-ui-')))
  const app = createWorkbenchApp({ pluginsRoot })
  try {
    const wb = app.workbench, answers = {}
    const read = async (endpoint, payload = {}) => {
      const result = await app.dispatch(endpoint, payload)
      if (!result.ok) throw Error(endpoint + ': ' + JSON.stringify(result.error))
      answers[endpoint + JSON.stringify(payload)] = result.value
      return result.value
    }
    const vora = wb.listDefinitions().executors.find(row => row.id === 'dsh')
    wb.updateExecutor({ executorId: 'dsh', expectedVersion: vora.version, patch: { label: 'Vora' } }, ui)
    // The page itself is called 任务 now, so the ordinary type beside 缺陷 needs a name of its own.
    const plain = wb.listDefinitions().types.find(row => row.name === '任务')
    wb.updateType({ typeId: plain.id, expectedVersion: plain.version, patch: { name: '普通' } }, ui)
    const partner = label => wb.createExecutor({ label }, ui).executor.id
    const man = partner('小满'), zhe = partner('阿哲'), today = wb.workDate()
    const space = wb.createSpace({ key: 'VORA', name: 'Vora' }, ui).space, life = wb.createSpace({ key: 'WKND', name: '周末' }, ui).space
    const project = title => wb.createProject({ spaceId: space.id, title, status: 'active' }, ui).project.id
    const summer = project('夏季大片'), release = project('桌面端 0.2')
    const add = (title, extra, ...statuses) => {
      let { item } = wb.createItem({ spaceId: space.id, title, ...extra }, ui)
      for (const status of statuses) item = wb.setStatus({ itemId: item.id, expectedVersion: item.version, status }, ui).item
    }
    add('主视觉补三张傍晚的备选', { projectId: summer, executor: man, plannedDate: today, priority: 2 }, 'doing')
    add('定稿画布导航', { projectId: release, plannedDate: today, priority: 2 }, 'doing')
    add('修复视频流崩溃', { projectId: release, executor: zhe, plannedDate: today, priority: 1 }, 'doing', 'verify')
    add('整理十二月爆款标题', { executor: man, plannedDate: today })
    add('写更新日志', { projectId: release, executor: 'dsh' })
    wb.createItem({ spaceId: life.id, title: '订周末的摄影棚', plannedDate: today }, ui)
    await read('shell/get'); await read('today/get'); await read('cycle/get'); await read('changes/version'); await read('motto/get'); await read('advice/get'); await read('definitions/get')
    for (const { id: spaceId } of [space, life]) {
      const { items, projects } = await read('space/get', { spaceId })
      for (const item of items) await read('items/get', { itemId: item.id })
      for (const row of projects) await read('projects/get', { projectId: row.id })
    }
    return answers
  } finally {
    await app.close()
    rmSync(pluginsRoot, { recursive: true, force: true })
  }
}
