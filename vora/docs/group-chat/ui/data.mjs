/** Sample partners, group and the pretended judgement of who answers. Rules: docs/dsh-plugin/partners-plan.md §8. */
export const TEAM = [
  { id: 'vora', kind: 'default', avatar: '', name: 'Vora', role: '默认伙伴', last: '更新日志已经发你了', at: '昨天' },
  { id: 'claire', kind: 'partner', avatar: 'gallery:claire', name: '叶知微', role: '写测试用例', last: '用例按你说的分了三块', at: '1 小时' },
  { id: 'vera', kind: 'partner', avatar: 'gallery:vera', name: '周明澈', role: '审用例，找漏掉的情况', last: '还有两种情况没覆盖', at: '1 小时' },
  { id: 'pip', kind: 'partner', avatar: 'gallery:pip', name: '阿冲', role: '在测试环境执行用例', last: '好，跑完告诉你', at: '2 小时' },
  { id: 'rhea', kind: 'partner', avatar: 'gallery:rhea', name: '程骁', role: '复核结果，写结论', last: '上周的结论整理好了', at: '周二' },
  { id: 'clara', kind: 'partner', avatar: 'gallery:clara', name: '苏可颂', role: '看界面和配色', last: '先看 3 个完全不同的方向', at: '周一' },
]
export const partner = id => TEAM.find(row => row.id === id)
export const nameOf = id => partner(id).name
export const PROJECTS = [['agent', 'vora-agent'], ['site', '官网']]

const NAMES = TEAM.map(row => row.name).join('|')
/** A message split at its mentions. */
export const parts = text => text.split(new RegExp(`(@(?:${NAMES}|Castle))`)).filter(Boolean)
export const mentioned = (text, members) => members.filter(id => text.includes('@' + nameOf(id)))

/** A group's picture: '' is its members' faces, `icon:<name>:<hue>` a preset, anything else an uploaded image. */
export const PRESETS = [['tasks', 255], ['paint', 40], ['terminal', 170], ['chat', 300], ['play', 40], ['star', 70], ['globe', 170], ['heart', 40], ['music', 300], ['folder', 118], ['puzzle', 255]].map(([icon, hue]) => `icon:${icon}:${hue}`)
export const newGroups = () => [
  { id: 'g1', avatar: '', at: '14:32', name: '平台功能测试', members: ['claire', 'vera', 'pip', 'rhea', 'clara'], who: 'all', wait: 5, most: 3, project: 'agent' },
  { id: 'g2', avatar: 'icon:paint:40', at: '昨天', name: '官网改版', members: ['clara', 'claire', 'vora'], who: 'all', wait: 5, most: 3, project: 'site' },
]
export const siteTalk = () => ({ jobs: [], asks: [], talk: [{ id: 'w1', by: 'me', text: '首屏的图今天能定吗', at: '昨天', reads: [read('clara', 'yes', '看界面归我'), read('claire', 'no', '不用写用例'), read('vora', 'no', '苏可颂会回')] }, { id: 'w2', to: 'w1', by: 'clara', text: '能，下午给你两版' }] })

const read = (who, state, reason) => ({ who, state, reason })
const JOB = { id: 'login', who: 'pip', by: 'claire', title: '跑登录用例', done: 8, total: 22, now: '正在测：同一账号在两台设备登录' }
const talk = [
  { id: 'p1', by: 'clara', text: '登录页背景的两版，你看看用哪张', pics: [0, 1], at: '昨天 17:20' },
  { id: 'p2', by: 'pip', text: '上次闪退的录屏', video: { name: '登录闪退.mp4', poster: 2, time: '0:18' }, at: '昨天 17:42' },
  { id: 'p3', by: 'rhea', text: '上次的测试报告', link: 'https://example.com/report/128', at: '昨天 18:05' },
  { id: 'a1', by: 'me', text: '登录这块今天要测完，先把用例定下来', at: '14:02', reads: [read('claire', 'yes', '写用例归我'), read('vera', 'yes', '写完要给我审，先说一声'), read('pip', 'no', '用例还没定，轮不到我跑'), read('rhea', 'no', '还没有结果可以复核'), read('clara', 'no', '不涉及界面')] },
  { id: 'a2', to: 'a1', by: 'claire', text: '我来写，分手机号、验证码、退出三块', at: '14:02' },
  { id: 'a3', to: 'a1', by: 'vera', text: '写完发我，我看看有没有漏的', at: '14:03' },
  { id: 'a4', by: 'claire', text: '@周明澈 写好了，20 条', file: '登录用例.md', at: '14:15' },
  { id: 'a5', by: 'vera', text: '少了两种：验证码过期、同一账号在两台设备登录。补上就能跑', at: '14:18' },
  { id: 'a6', by: 'claire', text: '补好了，一共 22 条。@阿冲 可以跑了', at: '14:24' },
  { id: 'a7', by: 'pip', text: '收到，我去跑', job: 'login', at: '14:25' },
  { id: 'a8', by: 'me', text: '验证码那几条最容易出问题，结果出来仔细看看', at: '14:31', reads: [read('claire', 'no', '用例已经交了，这句是说看结果'), read('vera', 'back', '想说的程骁已经说了'), read('rhea', 'yes', '看结果归我'), read('clara', 'no', '不涉及界面')], late: ['pip'] },
  { id: 'a9', to: 'a8', by: 'rhea', text: '好，验证码这几条我会单独再看一遍', at: '14:32' },
]
const ASKS = [
  { id: 'q1', kind: 'approve', who: 'pip', title: '清空测试环境里的登录记录', command: 'npm run test-env -- reset-sessions' },
  { id: 'q2', kind: 'ask', who: 'rhea', title: '第 14 条偶尔失败，算不算通过？', options: ['算失败，先修', '算通过，记一笔'] },
  { id: 'q3', kind: 'pause', who: 'claire', with: 'vera', title: '叶知微和周明澈已经连着聊了 10 条' },
]
/** What each review state starts from. */
export function sceneOf(id) {
  if (id === 'new') return { talk: [], jobs: [], asks: [] }
  if (id === 'limit') return { jobs: [], asks: [], talk: [...talk.slice(3, 9),
    { id: 'b1', by: 'me', text: '大家各自说一下，今天能不能测完', at: '14:31', reads: ['claire', 'vera', 'pip', 'rhea', 'clara'].map(who => read(who, 'yes', '点了每个人')) },
    { id: 'b2', to: 'b1', by: 'claire', text: '我这边写完了，没有要等的' }, { id: 'b3', to: 'b1', by: 'rhea', text: '结果下午五点前给我，就能出结论' },
    { id: 'b4', to: 'b1', by: 'vera', typing: 'later', next: '我审完了，今天能结束' }, { id: 'b5', to: 'b1', by: 'pip', typing: 'later', next: '22 条大概要四十分钟，来得及' }] }
  return { talk, jobs: [{ ...JOB }], asks: id === 'ask' ? ASKS : [] }
}

export const SAMPLES = ['退出登录以后，还能看到上一个人的聊天记录吗？', '登录按钮的颜色是不是太淡了', '大家辛苦了', '@程骁 现在能不能下结论']

const RULES = [
  ['claire', /用例|场景|退出|步骤/, '写用例归我', '用例里还没有这条，我补一条', '不用改用例'],
  ['vera', /漏|审|没覆盖|边界/, '找漏掉的情况归我', '我对一遍，看看还缺什么', '没有要审的'],
  ['pip', /跑|执行|再试|重测/, '执行归我', '好，我去跑', '没有要跑的'],
  ['rhea', /结论|结果|复核|通过|报告/, '看结果归我', '等 22 条都跑完我就给结论', '还没有结果可以复核'],
  ['clara', /颜色|配色|好看|界面|太淡|排版/, '看界面归我', '是淡了，和背景只差一点。我出两个深一些的颜色给你挑', '不涉及界面'],
]
let turn = 0
/** The one request that judges for everyone: those it belongs to speak, otherwise one of those who could, in turn. */
export function judge(text, awake) {
  const idle = /辛苦|谢谢|收到|好的$/.test(text)
  const mine = awake.filter(id => RULES.find(rule => rule[0] === id)?.[1].test(text))
  const chosen = idle ? [] : mine.length ? mine : awake.length ? [awake[turn++ % awake.length]] : []
  return awake.map(id => { const rule = RULES.find(row => row[0] === id), yes = chosen.includes(id)
    return { who: id, state: yes ? 'yes' : 'no', reason: idle ? '不用回' : yes ? (mine.length ? rule?.[2] ?? '归我' : '大家都能答，这次轮到我') : mine.length ? rule?.[4] ?? '和我无关' : '大家都能答，这次让' + nameOf(chosen[0]) + '说' } })
}
export const replyOf = (id, text) => { const rule = RULES.find(row => row[0] === id)
  return rule?.[1].test(text) ? rule[3] : { claire: '在，要补用例直接说', vera: '在，我手上没有要审的了', pip: '在，要跑哪条告诉我', rhea: '还差 14 条没跑完，跑完就给结论', clara: '在，要看哪个页面' }[id] ?? '在，你说' }
