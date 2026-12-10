import { pathToFileURL } from 'node:url'
import { requireDSH } from './dsh-runtime.mjs'
import { WorkbenchCoordinator } from '../packages/dsh-workbench/dsh/coordinator.js'
import { WorkbenchStore } from '../packages/dsh-workbench/dsh/model/store.js'
import { Workbench } from '../packages/dsh-workbench/dsh/model/workbench.js'
import { daysBetween, weekdayOnOrBefore } from '../packages/dsh-workbench/dsh/model/work-date.js'
import { ModelUnavailableError } from '../packages/dsh-workbench/dsh/overview-model.js'
import { WorkbenchRpc } from '../packages/dsh-workbench/dsh/rpc.js'

// Realistic, isolated workbench data for the browser preview and the client
// regression: real domain, real coordinator and RPC, an in-memory database.
const DAY = 86_400_000
export const LONG_TITLE = '把工作台的列表、详情面板和筛选标签放到窄屏与宽屏下逐一检查，确认这条特别长的标题始终按省略号截断而不会把布局撑开'
const ui = { kind: 'human', ref: 'preview' }
const eva = { kind: 'assistant', ref: 'main', humanTurn: true, quote: '好的，按这个记下来' }

function scriptedModel(workbench, runtime) {
  function answer(system) {
    if (system.includes('每日标语')) return { motto: '一件一件来，今天也算数。' }
    const { items, pool } = workbench.adviceSource()
    const keys = new Set(items.map((item) => item.key))
    const suggestions = []
    const picked = pool.find((item) => item.blockedBy.length === 0 && item.waitingReason === null)
    if (picked) suggestions.push({ category: 'pick', content: `「${picked.title}」还没排期，今天可以开个头。`, relatedKeys: [picked.key] })
    const review = items.find((item) => item.status === 'verify')
    if (review) suggestions.push({ category: 'close', content: `「${review.title}」只差你的验收，五分钟就能收尾。`, relatedKeys: [review.key] })
    const blocked = items.find((item) => item.blockedBy.some((key) => keys.has(key)))
    if (blocked) suggestions.push({ category: 'unblock', content: `「${blocked.title}」被前置项挡住，先推进它们就能解锁。`, relatedKeys: blocked.blockedBy.filter((key) => keys.has(key)) })
    const stale = items.find((item) => item.daysSinceTouched >= 14)
    if (stale) suggestions.push({ category: 'rethink', content: `「${stale.title}」已经很久没动，拆小、改期或者决定不做。`, relatedKeys: [stale.key] })
    return { suggestions: suggestions.slice(0, 3) }
  }
  return {
    llm: {
      async prepareCall(options) {
        return {
          config: { provider: 'fixture', model: 'scripted', ...options },
          async *stream(request) {
            yield { type: 'text-delta', index: 0, text: JSON.stringify(answer(request.system)) }
            yield { type: 'finish', reason: { kind: 'stop' } }
          },
        }
      },
    },
    route: { provider: 'fixture', model: 'scripted' },
    runtime,
  }
}

function seed(workbench, clock) {
  const at = (daysAgo) => { clock.offset = -daysAgo * DAY }
  const day = (offset) => workbench.workDate(Date.now() + clock.offset + offset * DAY)
  const space = (key, name) => workbench.createSpace({ key, name }, ui).space
  const project = (spaceId, input, actor = eva) => workbench.createProject({ spaceId, ...input }, actor).project
  const item = (spaceId, title, input = {}, actor = eva) => workbench.createItem({ spaceId, title, ...input }, actor).item
  const fresh = (entry) => workbench.getItem({ itemId: entry.id }).item
  const move = (entry, status, actor = eva, extra = {}) => workbench.setStatus({ itemId: entry.id, expectedVersion: fresh(entry).version, status, ...extra }, actor).item
  const close = (entry, resolutionId, actor = ui) => move(entry, 'done', actor, { resolutionId })
  const steps = (entry, texts, done = 0) => {
    for (const text of texts) workbench.addChecklistItem({ itemId: entry.id, expectedVersion: fresh(entry).version, text }, eva)
    for (const step of fresh(entry).checklist.slice(0, done)) workbench.updateChecklistItem({ itemId: entry.id, expectedVersion: fresh(entry).version, checklistItemId: step.id, done: true }, ui)
  }
  const depend = (entry, on) => workbench.addDependency({ itemId: entry.id, expectedVersion: fresh(entry).version, dependsOnId: on.id }, eva)
  // Days ago of the nth day (from 0) of the previous one-week cycle, whatever
  // weekday the fixture runs on; a fixed count of days lands two cycles back early in a week.
  const today = workbench.workDate()
  const previousCycleDay = (n) => daysBetween(weekdayOnOrBefore(today, workbench.getSettings().settings.cycleStartsOn), today) + 7 - n

  at(20)
  const vora = space('VOR', 'Vora')
  const dsh = space('DSH', 'DSH')
  const life = space('LIFE', '生活')
  const site = project(vora.id, { title: 'Vora 官网改版', outcome: '新官网上线', status: 'active' })
  const legacy = project(dsh.id, { title: '旧版日报', outcome: '日报页继续可用' })
  item(vora.id, '收藏夹插件对接 Vora 工作流')
  item(dsh.id, '补齐唤醒测试脚本', { executor: 'dsh' })
  const copy = item(vora.id, '官网首页文案', { projectId: site.id })

  at(18)
  close(copy, 'done')
  workbench.setProjectStatus({ projectId: site.id, expectedVersion: workbench.getProject({ projectId: site.id }).project.version, status: 'done' }, ui)
  workbench.setProjectStatus({ projectId: legacy.id, expectedVersion: workbench.getProject({ projectId: legacy.id }).project.version, status: 'dropped' }, ui)

  at(previousCycleDay(1))
  const previousCycle = workbench.ensureCurrentCycle().id
  const loginReview = item(vora.id, 'Vora 登录页改版评审', { cycleId: previousCycle })
  const bills = item(life.id, '整理 10 月账单', { cycleId: previousCycle })
  const release = project(vora.id, { title: 'v1.6.0：ZKit 并入 Vora', outcome: 'Vora 切到新后端，ZKit 下线，生产稳定运行。', doneWhen: ['生产环境 v1.6.0 发布，健康检查全部通过', 'Vora 登录与业务接口改走用户侧会话', 'ZKit 公网入口由 Vora 承接，旧入口下线'], status: 'active', targetDate: day(17) })
  const sdk = item(vora.id, '工作流 SDK 路径切到新接口', { executor: 'codex', cycleId: previousCycle })
  move(loginReview, 'doing', ui)

  at(previousCycleDay(2))
  close(loginReview, 'done')
  close(bills, 'wont_do')

  at(3)
  const voice = project(dsh.id, { title: '语音唤醒稳定性', outcome: '连续唤醒不失效', doneWhen: ['连续 20 次唤醒全部成功'], status: 'active', targetDate: day(6) })
  project(dsh.id, { title: '工作台重设计', status: 'paused' })
  item(dsh.id, '唤醒词在电视声音里误触发', { typeId: 'issue', severity: 2, projectId: voice.id, plannedDate: day(1) })
  const tuning = item(dsh.id, '整理语音唤醒参数', { projectId: voice.id, plannedDate: day(2) })
  move(tuning, 'doing', ui)

  at(1)
  const backend = item(vora.id, '后端：画布与角色管理', { executor: 'claude-code', projectId: release.id })
  const frontend = item(vora.id, '前端：兼容原 ZKit 页面', { executor: 'external', projectId: release.id })
  const launch = item(vora.id, '生产发布 v1.6.0', {
    projectId: release.id, plannedDate: day(1), priority: 2,
    body: '## 发布窗口\n\n周日凌晨 **02:00** 开始，避开周末高峰。\n\n- 发布前冻结 `main`\n- 回滚方案见 [运维手册](https://example.com/runbook)\n\n| 环境 | 负责人 |\n| --- | --- |\n| 生产 | 我 |',
    doneWhen: '生产健康检查全部通过，用户可以正常登录',
  })
  steps(launch, ['低峰期执行，暂停 Vora 每日同步', '记录基线：登录方式、首页、健康检查', '修改服务器环境变量', '定点备份（初始化会清数据）', '通知用户发布后重新登录'], 1)
  depend(launch, backend)
  depend(launch, frontend)
  item(vora.id, '重新签发 Vora 工作流密钥', { dueAt: Date.now() + 2 * DAY, projectId: release.id }, ui)
  item(vora.id, '首页布局定稿', { waitingReason: '等阿杰的设计稿' })
  workbench.updateItem({ itemId: sdk.id, expectedVersion: fresh(sdk).version, patch: { projectId: project(vora.id, { title: '发布后：工作流切到 Vora 新接口' }).id } }, eva)

  at(0)
  move(backend, 'doing')
  move(move(frontend, 'doing'), 'verify')
  const listening = item(dsh.id, '聆听模式连续进入两次后，第三次无法唤醒', { typeId: 'issue', severity: 1, projectId: voice.id, rootCause: '推测：第二次退出时没有释放麦克风会话' })
  move(move(listening, 'doing'), 'verify')
  for (const note of ['客厅连续唤醒第三次无响应', '卧室复现，重启后恢复']) workbench.addOccurrence({ itemId: listening.id, note }, eva)
  item(vora.id, LONG_TITLE, { plannedDate: day(0) }, ui)
  item(life.id, '交舞蹈室房租（两个月）', { plannedDate: day(0), dueAt: Date.now() + DAY }, ui)
  const checkup = item(life.id, '预约体检', { plannedDate: day(0) }, ui)
  close(checkup, 'done')
  item(life.id, '买猫粮', {}, ui)
  project(life.id, { title: '搬家准备', status: 'active' })
  // Parked work: an idea for later and a content delivery.
  at(0.05)
  item(dsh.id, '找时间体验 Muse 这个 Agent 产品', { someday: true }, eva)
  at(0.02)
  workbench.createItem({ spaceId: life.id, title: '黑色系穿搭参考', body: 'https://www.xiaohongshu.com/explore/1', someday: true, source: { kind: 'workbench-capture' } }, ui)
  clock.offset = 0
  return { launch, backend, frontend, listening }
}

// An Vora turn the interface did not start: it moves the backend item on and
// adds a step to the release, as the main conversation would.
export function applyExternalChange(workbench, items) {
  const backend = workbench.getItem({ itemId: items.backend.id }).item
  const launch = workbench.getItem({ itemId: items.launch.id }).item
  const moved = backend.status === 'doing'
    ? workbench.setStatus({ itemId: backend.id, expectedVersion: backend.version, status: 'verify' }, eva).item
    : backend
  const step = `回归检查第 ${launch.checklist.length + 1} 步`
  workbench.addChecklistItem({ itemId: launch.id, expectedVersion: launch.version, text: step }, eva)
  return { backend: { key: moved.key, status: moved.status }, launch: { key: launch.key, step } }
}

export async function createWorkbenchFixture({ empty = false, modelDown = false } = {}) {
  const runtime = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-llm')))
  const clock = { offset: 0 }
  const now = () => Date.now() + clock.offset
  const store = new WorkbenchStore(':memory:', { now })
  const workbench = new Workbench(store, { now })
  const model = scriptedModel(workbench, runtime)
  const resolveModel = async () => {
    if (modelDown) throw new ModelUnavailableError('模型服务暂不可用')
    return model
  }
  const coordinator = new WorkbenchCoordinator({}, workbench, { resolveModel })
  const items = empty ? null : seed(workbench, clock)
  return {
    store, workbench, coordinator, items,
    rpc: new WorkbenchRpc(workbench, coordinator),
    actors: { ui, eva },
    external: () => applyExternalChange(workbench, items),
    async close() {
      await coordinator.close()
      store.close()
    },
  }
}
