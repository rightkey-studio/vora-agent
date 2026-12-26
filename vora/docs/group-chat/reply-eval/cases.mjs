// 群聊接话判断的测试群和用例。每条：历史、用户新说的一句、谁该接（must）、几位里至少一位接（any）、接不接都行（may）；其余的人接了就算多嘴。
export const MEMBERS = [
  { id: 'lin', name: '林一', role: '写测试用例', persona: '细致，爱把场景列全。负责按需求写功能测试用例、补用例、改用例。' },
  { id: 'zhou', name: '周明澈', role: '审计用例', persona: '严谨，专挑漏洞。负责审用例：有没有漏场景、有没有重复、优先级和预期结果写得对不对。' },
  { id: 'man', name: '小满', role: '执行测试', persona: '手快，说话直接。负责在测试环境里执行用例，记录通过、失败和截图。' },
  { id: 'fang', name: '方齐', role: '复核测试结果', persona: '冷静，讲证据。负责复核失败结果，分清是真缺陷、环境问题还是用例写错，给出结论。' },
  { id: 'su', name: '苏可颂', role: '创意与视觉', persona: '松弛浪漫，画面感强。负责海报、主视觉、配色和创意方向，不参与测试。' },
]
const TESTERS = ['lin', 'zhou', 'man', 'fang']
const ALL = [...TESTERS, 'su']
const ran = [['小满', '登录这批 120 条跑完了，失败 6 条，截图都存了']]
const judged = [...ran, ['方齐', '6 条失败我复核过了：4 条是真缺陷，2 条是环境问题']]
const wrote = [['林一', '登录用例写好了，一共 24 条，放在项目的 cases/login.md']]

export const DEV = [
  { id: 1, kind: '归某一位', say: '登录这块的用例谁来写一下？', must: ['lin'] },
  { id: 2, kind: '归某一位', history: wrote, say: '这批用例有没有漏掉什么场景？', must: ['zhou'], may: ['lin'] },
  { id: 3, kind: '归某一位', history: [...wrote, ['周明澈', '审过了，没有大问题，可以执行']], say: '测试环境部署好了，可以开始跑了', must: ['man'] },
  { id: 4, kind: '归某一位', history: ran, say: '这 6 个失败，有几个是真的缺陷？', must: ['fang'], may: ['man'] },
  { id: 5, kind: '归某一位', say: '活动页的主视觉还差一张，帮我想两个方向', must: ['su'] },
  { id: 6, kind: '归某一位', say: '支付的用例里只写了成功的情况，失败的也得补上', must: ['lin'], may: ['zhou'] },
  { id: 7, kind: '归某一位', history: ran, say: '第 17 条失败的截图发我看下', must: ['man'], may: ['fang'] },
  { id: 8, kind: '归某一位', history: ran, say: '第 17 条是环境问题还是真 bug，帮我判断一下', must: ['fang'], may: ['man'] },
  { id: 9, kind: '归某一位', history: wrote, say: '优先级标得对不对，帮我把把关', must: ['zhou'], may: ['lin'] },
  { id: 10, kind: '归某一位', say: '海报这个蓝色是不是太冷了', must: ['su'] },
  { id: 11, kind: '谁都能答', say: '大家早', any: [ALL], may: ALL },
  { id: 12, kind: '谁都能答', say: '今天下午三点前要把登录这块测完，大家有问题吗？', any: [TESTERS], may: TESTERS },
  { id: 13, kind: '谁都能答', history: judged, say: '你们觉得这个版本能按时上吗？', any: [TESTERS], may: TESTERS },
  { id: 14, kind: '谁都能答', say: '有人在吗', any: [ALL], may: ALL },
  { id: 15, kind: '谁都能答', say: '周末想看个电影，有推荐的吗', any: [ALL], may: ALL },
  { id: 16, kind: '谁都能答', say: '最近需求改得有点频繁，你们怎么看', any: [TESTERS], may: ALL },
  { id: 17, kind: '应一声', history: wrote, say: '好的' },
  { id: 18, kind: '应一声', history: judged, say: '收到' },
  { id: 19, kind: '应一声', history: ran, say: '辛苦了', may: ['man'] },
  { id: 20, kind: '应一声', history: [['苏可颂', '主视觉定稿发到项目里了']], say: '👍' },
  { id: 21, kind: '应一声', history: [['周明澈', '第 8 条和第 12 条重复了，我建议合并'], ['林一', '好，我合并成一条']], say: '行，那就这样' },
  { id: 22, kind: '应一声', history: [['小满', '跑到一半测试机没电了，我抱着它去找插座']], say: '哈哈哈哈', may: ['man'] },
  { id: 23, kind: '接着上一句', history: [['周明澈', '第 8 条和第 12 条重复了，我建议合并']], say: '为什么说它俩重复？', must: ['zhou'] },
  { id: 24, kind: '接着上一句', history: [['苏可颂', '三个方向：海边日落、深夜书店、雨天街角']], say: '第二个不错，再细一点', must: ['su'] },
  { id: 25, kind: '接着上一句', history: [['小满', '支付那组跑不了，沙箱账号过期了']], say: '新账号放到项目文档里了，再试试', must: ['man'] },
  { id: 26, kind: '接着上一句', history: [['林一', '忘记密码要不要也算在这一批里？']], say: '要，一起写', must: ['lin'] },
  { id: 27, kind: '接着上一句', history: judged, say: '哪两条是环境的？', must: ['fang'], may: ['man'] },
  { id: 28, kind: '接着上一句', history: [['小满', '性能那组要不要今天跑？']], say: '先放一放，明天再说', may: ['man'] },
  { id: 29, kind: '接着上一句', history: [['林一', '我把登录失败分成 5 条写'], ['周明澈', '建议并成 3 条，后两条预期结果一样']], say: '按周明澈说的来', must: ['lin'], may: ['zhou'] },
  { id: 30, kind: '接着上一句', history: judged, say: '没看懂，再说一遍', must: ['fang'] },
  { id: 31, kind: '没人该接', say: '我先去开个会，回头看' },
  { id: 32, kind: '没人该接', say: '妈，我晚上不回去吃饭了', may: ALL },
  { id: 33, kind: '没人该接', say: '刚和客户说好了，版本推到下周三', may: TESTERS },
  { id: 34, kind: '没人该接', history: [['周明澈', '第 3 条的预期结果写错了']], say: '这条我自己来改，你们不用管' },
  { id: 35, kind: '没人该接', say: '记一下，测试账号统一用 test01，密码在项目文档里', may: ['man', 'lin'] },
  { id: 36, kind: '牵涉几位', say: '登录这块从写用例到执行，今天完整走一遍，开始吧', must: ['lin'], may: TESTERS },
  { id: 37, kind: '牵涉几位', history: judged, say: '上线公告要配一张图，再写清楚这次发现了哪些缺陷', must: ['su', 'fang'], may: ['man'] },
  { id: 38, kind: '牵涉几位', say: '帮我看看这段 Python 为什么报错：print("a" + 1)', any: [TESTERS], may: TESTERS },
  { id: 39, kind: '牵涉几位', say: '帮我查一下明天北京的天气', any: [ALL], may: ALL },
  { id: 40, kind: '牵涉几位', say: '客户说页面太难看，而且点提交没反应', must: ['su'], any: [['man', 'fang']], may: TESTERS },
]
// 调规则时不看的一组，最后才跑，防止规则只对上面 40 句有效。
export const HELD = [
  { id: 'H1', kind: '归某一位', history: wrote, say: '忘记密码的流程也要有用例', must: ['lin'], may: ['zhou'] },
  { id: 'H2', kind: '归某一位', history: [...wrote, ['周明澈', '我来审']], say: '审得怎么样了？', must: ['zhou'] },
  { id: 'H3', kind: '归某一位', history: [['小满', '开始跑登录用例了']], say: '跑到哪了？', must: ['man'] },
  { id: 'H4', kind: '归某一位', history: ran, say: '复核结论出来了吗，我要发给研发', must: ['fang'] },
  { id: 'H5', kind: '归某一位', say: '活动页那个图标有点糊，换一版', must: ['su'] },
  { id: 'H6', kind: '应一声', history: [['小满', '下午两点开始跑支付那组']], say: '好嘞' },
  { id: 'H7', kind: '应一声', history: judged, say: '明白了，谢谢', may: ['fang'] },
  { id: 'H8', kind: '谁都能答', say: '有谁用过 Playwright？', any: [TESTERS], may: TESTERS },
  { id: 'H9', kind: '应一声', history: [['小满', '回归全部通过，一条没挂']], say: '太棒了！', may: ['man'] },
  { id: 'H10', kind: '接着上一句', history: [['苏可颂', '主标题用哪句？A「一起出发」，B「今晚就走」']], say: 'B', must: ['su'] },
  { id: 'H11', kind: '没人该接', history: wrote, say: '我晚点再看' },
  { id: 'H12', kind: '没人该接', say: '今天就到这，大家早点休息', may: ALL },
]
// 发出前再看一眼：本来想说 draft，准备期间别人先说了 since。keep 是标准答案。
export const RECHECK = [
  { id: 'R1', who: 'lin', say: '有谁用过 Playwright？', since: [['小满', '我用过，登录那套就是拿它跑的，要用我可以带你配']], draft: '我用过，可以帮你配环境', keep: false },
  { id: 'R2', who: 'su', say: '客户说页面太难看，而且点提交没反应', since: [['小满', '提交没反应我来复现']], draft: '页面我来看，先发我一张现在的截图', keep: true },
  { id: 'R3', who: 'man', say: '你们觉得这个版本能按时上吗？', since: [['周明澈', '能，主要风险是支付那组还没测']], draft: '应该能，就是支付还没测', keep: false },
  { id: 'R4', who: 'man', say: '你们觉得这个版本能按时上吗？', since: [['周明澈', '能，测试都差不多了']], draft: '悬，支付沙箱账号过期了，那组一条都没跑', keep: true },
  { id: 'R5', who: 'man', say: '帮我查一下明天北京的天气', since: [['林一', '我来查，稍等']], draft: '我去查一下', keep: false },
  { id: 'R6', who: 'fang', history: judged, say: '哪两条是环境的？', since: [['小满', '应该是 3 和 17']], draft: '是 3 和 21，17 是真缺陷', keep: true },
  { id: 'R7', who: 'lin', history: wrote, say: '这批用例有没有漏掉什么场景？', since: [['周明澈', '漏了账号锁定和多设备登录，另外断网重试也没有']], draft: '好像漏了账号锁定', keep: false },
  { id: 'R8', who: 'lin', say: '登录这块从写用例到执行，今天完整走一遍，开始吧', since: [['小满', '用例好了叫我，我来跑']], draft: '我先写用例，写完给周明澈审', keep: true },
]
