/** Sample partners and tasks. A task is a conversation with a title, a partner and what counts as done. */
export const TEAM = [
  { id: 'vora', kind: 'default', avatar: '', name: 'Vora', last: '更新日志已经发你了', at: '昨天' },
  { id: 'kai', kind: 'partner', avatar: 'gallery:kai', name: '陈野', last: '明白，先复现再改', at: '2 小时' },
  { id: 'nora', kind: 'partner', avatar: 'gallery:nora', name: '许雾', last: '窄窗口的方案有两种', at: '1 小时' },
  { id: 'clara', kind: 'partner', avatar: 'gallery:clara', name: '苏可颂', last: '先看 3 个完全不同的方向', at: '昨天' },
  { id: 'pip', kind: 'partner', avatar: 'gallery:pip', name: '阿冲', last: '对比表整理好了', at: '周三' },
  { id: 'vera', kind: 'partner', avatar: 'gallery:vera', name: '周明澈', last: '还有两种情况没覆盖', at: '周二' },
]
export const nameOf = id => TEAM.find(row => row.id === id).name

const crash = { id: 'crash', title: '修复切换视频时崩溃', who: 'kai', project: 'agent', goal: '连续切换 200 次不崩，测试通过', state: 'wait', kind: 'deliver', said: '做完了，等你看',
  talk: [['me', '看视频的时候来回切几次就会闪退，修一下'], ['work', '工作了 18 分钟'], ['say', '找到原因了：切走时旧的解码器没有释放，切到第四十次左右内存就满了。现在切走就释放。']],
  result: { text: '来回切换不再闪退', checks: [['连续切换 200 次没有崩', '录屏'], ['相关测试 42 项通过', '记录']], gap: 'Windows 上还没试', link: 'PR #128', linkNote: '检查已通过，还没合并' } }
const poster = { id: 'poster', title: '主视觉补三张备选', who: 'clara', project: 'site', goal: '3 张竖版，场景各不相同', state: 'wait', kind: 'deliver', said: '做完了，等你看', pics: [0, 1, 2],
  talk: [['me', '主视觉再补三张备选，场景换一换'], ['work', '工作了 6 分钟'], ['say', '换了街道、书店和海边。第一张最稳，第三张最开阔。']],
  result: { text: '三张备选', checks: [['3 张，都是竖版']] } }
const nav = { id: 'nav', title: '定稿画布导航', who: 'nora', project: 'agent', goal: '宽窄两种窗口都有定稿', state: 'wait', kind: 'ask', said: '窗口变窄时，先收起哪一边？', options: ['左侧导航', '右侧对话'],
  talk: [['me', '画布的导航定个稿，窄窗口也要能用'], ['work', '工作了 9 分钟'], ['say', '宽窗口已经定了。窄窗口放不下两边，需要你选一个。']] }
const clip = { id: 'clip', title: '把发布会录像剪成三段', who: 'pip', project: 'notes', goal: '三段，每段不超过 60 秒', state: 'wait', kind: 'approve', said: '要安装 ffmpeg 才能剪', command: 'brew install ffmpeg',
  talk: [['me', '发布会录像剪三段短的出来'], ['work', '工作了 1 分钟']] }
const stuck = { id: 'stuck', title: '翻译帮助文档', who: 'vora', project: 'site', goal: '12 篇全部有英文版', state: 'wait', kind: 'stuck', said: '翻到第 7 篇时网络断了',
  talk: [['me', '帮助文档都翻成英文'], ['work', '工作了 32 分钟'], ['say', '前 6 篇已经翻好。']] }
const titles = { id: 'titles', title: '整理十二月爆款标题', who: 'pip', project: 'notes', goal: '30 条，附链接和点赞数', state: 'doing', now: '已找到 14 条', time: '4 分钟',
  talk: [['me', '把十二月的爆款标题整理一下，三十条左右']] }
const regress = { id: 'regress', title: '过一遍登录流程', who: 'vera', project: 'agent', goal: '六种登录情况都试过', state: 'doing', now: '正在试断网重连', time: '11 分钟',
  talk: [['me', '登录流程全部过一遍，看看有没有漏的情况']] }
const next = (id, title, who, goal, more) => ({ id, title, who, goal, state: 'next', project: 'agent', talk: [['me', title]], ...more })
const queue = [
  next('log', '补登录失败的测试', 'vera', '断网、超时、换设备都有测试'),
  next('cover', '收集竞品的年终活动', 'pip', '五家，附链接', { project: 'notes', due: '周三前' }),
  next('retry', '验收新的更新卡片', 'vera', '有更新、没更新、下载失败都看过'),
]
const done = [['d1', '侧栏拖拽线改成 1px', 'nora', '今天'], ['d2', '官网下载页换新版本号', 'vora', '今天'], ['d3', '收集三款竞品的任务页', 'pip', '昨天'], ['d4', '修复更新卡片盖住按钮', 'kai', '昨天'], ['d5', '写一封合作邮件', 'vora', '12/22']]
  .map(([id, title, who, at]) => ({ id, title, who, at, goal: '', state: 'done', project: 'agent', talk: [['me', title], ['work', '工作了 7 分钟'], ['say', '做好了。']] }))
const more = ['检查安装包大小', '设置页文案统一', '补外观页的浅色截图', '整理用户反馈', '试用新的转写模型', '归档旧的设计稿', '更新隐私说明', '给伙伴模板补示例', '压缩首页图片'].map((title, index) => next('m' + index, title, ['vera', 'nora', 'kai', 'pip'][index % 4], ''))
const sort = { id: 'sort', title: '统一弹窗按钮顺序', who: 'nora', project: 'agent', goal: '所有弹窗都是取消在左、确认在右', state: 'doing', now: '已改 5 个弹窗', time: '8 分钟', talk: [['me', '弹窗按钮的顺序统一一下']] }
const busy = [
  { id: 'b1', title: '搜索支持拼音', who: 'kai', project: 'agent', goal: '全拼和首字母都能搜到', state: 'doing', now: '正在写测试', time: '22 分钟', talk: [['me', '搜索要能用拼音']] },
  { id: 'b2', title: '重画空状态插图', who: 'clara', project: 'site', goal: '4 张，同一画风', state: 'doing', now: '正在画第 2 张', time: '3 分钟', talk: [['me', '空状态的图重画一套']] },
]

/** @returns {object[]} Tasks of one review state. */
export const tasksOf = scene => structuredClone(scene === 'normal' ? [crash, nav, poster, titles, regress, ...queue, ...done]
  : scene === 'busy' ? [crash, nav, poster, clip, stuck, regress, titles, sort, ...busy, ...queue, ...more, ...done] : [])

export const SAMPLE = '把设置页窄窗口按钮挤在一起的问题修了，写 0.1.13 的更新日志，再让可颂出三张首页配图'
const KNOWN = [
  [/设置页/, { title: '修复设置页窄窗口按钮重叠', who: 'kai', goal: '窗口缩到最窄时按钮不重叠，测试通过' }],
  [/更新日志/, { title: '写 0.1.13 的更新日志', who: 'vora', goal: '只写用户感受得到的变化' }],
  [/首页配图/, { title: '出三张首页配图', who: 'clara', goal: '3 张，横版，风格一致' }],
]
const SKILL = [[/图|海报|封面|画面/, 'clara', '出图给你挑'], [/测|验收|走查|检查/, 'vera', '列出试过的情况和结果'], [/修|报错|崩|代码|接口|脚本/, 'kai', '问题不再出现，测试通过'],
  [/竞品|调研|整理|收集/, 'pip', '附上来源链接'], [/界面|导航|交互|设计/, 'nora', '宽窄窗口都有稿']]

/** Stands in for Vora splitting one sentence. Someone named in it gets that part. */
export function split(text) {
  const link = text.match(/https?:\/\/\S*?(\d+)(?=\D|$)/)
  const named = part => TEAM.find(row => part.includes(row.name) || row.id !== 'vora' && part.includes(row.name.slice(-2)))
  if (link) return [{ title: '#' + link[1] + ' 窄窗口下保存按钮看不见', who: named(text)?.id ?? 'kai', goal: '问题不再出现，测试通过', named: Boolean(named(text)) }]
  return text.split(/[，,；;。\n]|顺便|然后/).map(part => part.trim()).filter(Boolean).map(part => {
    const who = named(part), known = KNOWN.find(([test]) => test.test(part))?.[1], skill = SKILL.find(([test]) => test.test(part))
    let title = part.replace(/^(再|还有|也|请|帮我|麻烦)+/, '')
    if (who) title = title.replace(new RegExp('^(让|叫|请|给)?(' + who.name + '|' + who.name.slice(-2) + ')(来|去)?'), '')
    return { title: title.replace(/^把/, '') || part, goal: skill?.[2] ?? '做完给你看结果', ...known, who: who?.id ?? known?.who ?? skill?.[1] ?? 'vora', named: Boolean(who) }
  })
}
