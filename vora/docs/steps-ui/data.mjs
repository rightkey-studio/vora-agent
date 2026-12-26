/** Sample conversations. A step keeps the agent's own words; `tools` and `say` are what it does and says while on it. */
const read = path => ['read', { path }], edit = path => ['edit', { file_path: path }], run = description => ['bash', { description, command: description }]

const LOGIN = [
  { text: '看现有的登录页和接口', tools: [read('src/Login.tsx'), read('src/auth.ts'), run('查发送验证码的接口')], say: '登录页现在只支持邮箱。后端已经有发送验证码的接口，可以直接用。' },
  { text: '加手机号和验证码输入框', tools: [edit('src/Login.tsx'), edit('src/login.css')] },
  { text: '接上发送和校验验证码的接口', tools: [edit('src/auth.ts'), run('npm test auth')], say: '手机号登录已经能走通，接着处理验证码过期和发送太频繁的情况。' },
  { text: '处理验证码过期和发送次数限制', tools: [edit('src/auth.ts'), edit('src/Login.tsx')] },
  { text: '补测试', tools: [edit('src/auth.test.ts'), run('npm test')] },
  { text: '在亮色、暗色和窄窗口里各看一遍', tools: [run('截图检查三种情况')] },
  { text: '更新说明文档', tools: [edit('docs/login.md')] },
]
const PRICES = ['查 Cursor 的定价和额度', '查 Codex 的定价和额度', '查 Antigravity 的定价和额度', '统一成每月价格', '写对比表和结论']
  .map((text, index) => ({ text, tools: index < 3 ? [['web_search', { query: text.slice(2) }]] : [edit('compare.md')] }))
const MOVE = ['列出所有用到旧配置的文件', '新建配置读取模块', '迁移启动流程', '迁移窗口与菜单', '迁移快捷键', '迁移外观设置', '迁移代理设置',
  '迁移伙伴目录：先读旧位置，读不到再读新位置，两边都有时以修改时间较新的一份为准', '迁移模型来源', '迁移自动更新', '兼容 Windows 的目录写法', '迁移日志目录', '删掉旧配置模块', '补迁移失败时的提示',
  '补单元测试', '在 macOS 上从旧版本升级一次', '在 Windows 上从旧版本升级一次', '更新说明文档'].map(text => ({ text, tools: [edit('config.mjs')] }))

const at = (steps, done, doing = 1, dropped = []) => steps.map((step, index) => ({ ...step,
  state: dropped.includes(index) ? 'dropped' : index < done ? 'done' : index < done + doing ? 'doing' : 'todo' }))
const ASK = '登录页加上手机号登录，验证码过期、发送太频繁都要处理好', PLAN = '好，我先看现在的登录页是怎么写的。'

export const SCENES = {
  going: { name: '进行中', ask: ASK, intro: PLAN, answer: '手机号登录加好了。验证码 5 分钟过期，同一个号码一分钟只能发一次，两种情况都有提示。', steps: at(LOGIN, 2) },
  several: { name: '同时几步', ask: '对比三家的定价，做成一张表', intro: '三家互不影响，我同时查。', answer: '对比表写在 compare.md，按每月价格排好了。', steps: at(PRICES, 0, 3) },
  many: { name: '很多步', ask: '把配置目录整个迁到新位置，旧版本升级上来不能丢设置', intro: '涉及的地方比较多，我分步做。', answer: '迁移完成，旧版本升级后设置都在。', steps: at(MOVE, 7, 1, [8]) },
  queue: { name: '有排队', ask: ASK, intro: PLAN, answer: '手机号登录加好了。', steps: at(LOGIN, 2), queue: ['顺便把「忘记密码」的入口也放出来'] },
  stopped: { name: '停下了', ask: ASK, intro: PLAN, answer: '手机号登录加好了。', steps: at(LOGIN, 3), phase: 'stopped' },
  failed: { name: '出错了', ask: ASK, intro: PLAN, answer: '手机号登录加好了。', steps: at(LOGIN, 3), phase: 'failed' },
  partner: { name: '后台任务', partner: true, ask: ASK, intro: '好，我在后台做，你可以继续聊别的。', answer: '手机号登录加好了。', steps: at(LOGIN, 2) },
  none: { name: '没有清单', ask: '这个项目用的是哪个版本的 React？', intro: '', answer: '用的是 React 19.2。', steps: [], tools: [read('package.json')] },
}
/** The agent rethinks: one step comes in after the current one, one goes. */
export const rewrite = steps => {
  const now = steps.findIndex(step => step.state === 'doing')
  const added = { text: '让已有的邮箱账号能绑定手机号', state: 'todo', tools: [edit('src/account.ts')] }
  return steps.toSpliced(now + 1, 0, added).filter(step => step.text !== '更新说明文档')
}
export const KAI = { id: 'kai', kind: 'partner', avatar: 'gallery:kai', name: '陈野' }
