/** Sample conversations. Every plan is what an agent would write; titles are its own. */
const read = path => ['read', { path }], edit = path => ['edit', { file_path: path }], run = description => ['bash', { description, command: description }]

export const ASK = '登录页加上手机号登录，验证码过期、发送太频繁都要处理好'
export const PLAN = { title: '登录页支持手机号登录', text: `登录页新增「手机号」方式，与邮箱登录并列；后端已有发送验证码的接口，只缺频率限制。

1. \`src/Login.tsx\`：加手机号和验证码两个输入框，沿用现有表单样式
2. \`src/auth.ts\`：接上发送和校验接口，验证码 5 分钟过期
3. 同一个号码 60 秒内只能发一次，按钮上显示倒计时
4. 过期、填错、发送太频繁各给一句提示
5. 补 \`src/auth.test.ts\` 的用例，在亮色和暗色下各看一遍

**不改**：邮箱登录、账号绑定。` }
export const REVISED = { title: '登录页支持手机号登录', text: `登录页新增「手机号」方式，并让已有的邮箱账号能绑定手机号。

1. \`src/Login.tsx\`：加手机号和验证码两个输入框，沿用现有表单样式
2. \`src/auth.ts\`：接上发送和校验接口，验证码 5 分钟过期
3. 同一个号码 60 秒内只能发一次，按钮上显示倒计时
4. 过期、填错、发送太频繁各给一句提示
5. \`src/Account.tsx\`：账号页新增「绑定手机号」
6. 补测试，在亮色和暗色下各看一遍

**不改**：邮箱登录。` }
const LONG = { title: '把配置目录迁到新位置', text: `旧版本升级上来，设置一项都不能丢；迁移失败时继续用旧目录。

## 现状

- 读写配置的地方有 14 处，其中 9 处直接拼路径
- 伙伴目录、模型来源和日志各有自己的位置

## 做法

1. 新建 \`config/location.mjs\`，全部路径从这里取
2. 首次启动时把旧目录复制到新位置，核对文件数和大小后再切换
3. 两边都有时，以修改时间较新的一份为准
4. 旧目录保留一个版本，下次更新时清理

| 内容 | 旧位置 | 新位置 |
| --- | --- | --- |
| 设置 | \`~/.vora\` | \`~/.vora-agent/settings\` |
| 伙伴 | \`~/.vora/partners\` | \`~/.vora-agent/partners\` |
| 日志 | \`~/.vora/logs\` | 系统日志目录 |

## 风险

- 迁移中途退出：标记写在最后一步，没写完就重来
- Windows 上目录被占用：跳过这次，下次启动再迁

## 验证

- 在 macOS 和 Windows 上各从旧版本升级一次
- 迁移中途强制退出，再启动，核对设置还在` }
export const QUESTION = { id: 'q', kind: 'question', questions: [{ id: 'bind', header: '账号', question: '已经用邮箱注册的人，要能绑定手机号吗？', multiSelect: false, options: [
  { label: '这次不做', description: '只加手机号登录，改动最小' }, { label: '一起做', description: '账号页新增「绑定手机号」' }] }] }
export const LOOK = [read('src/Login.tsx'), read('src/auth.ts'), run('查发送验证码的接口')]
export const STEPS = [['加手机号和验证码输入框', edit('src/Login.tsx')], ['接上发送和校验接口', edit('src/auth.ts')], ['限制发送频率', edit('src/auth.ts')], ['补齐三种提示', edit('src/Login.tsx')], ['补测试并检查亮暗两种主题', run('npm test')]]
export const ANSWER = '手机号登录加好了。验证码 5 分钟过期，同一个号码一分钟只能发一次，三种情况都有提示。'

const user = say => ({ kind: 'user', say }), work = (tools, live) => ({ kind: 'work', tools, live }), plan = (body, state = 'open') => ({ kind: 'plan', ...body, state })
const answered = { kind: 'answered', text: '已经用邮箱注册的人，要能绑定手机号吗？', answer: '这次不做' }
export const SCENES = {
  off: { name: '打开', mode: false, phase: 'idle', items: [user('这个项目的登录是怎么做的？'), { kind: 'say', say: '现在只有邮箱登录：`src/Login.tsx` 是表单，`src/auth.ts` 负责校验。' }] },
  planning: { name: '规划中', mode: true, phase: 'live', items: [user(ASK), work(LOOK, true)] },
  asking: { name: '提问', mode: true, phase: 'asking', items: [user(ASK), work(LOOK)] },
  ready: { name: '待确认', mode: true, phase: 'ready', items: [user(ASK), work(LOOK), answered, plan(PLAN)] },
  long: { name: '长计划', mode: true, phase: 'ready', items: [user('把配置目录整个迁到新位置，旧版本升级上来不能丢设置'), work([...LOOK, read('config.mjs')]), plan(LONG)] },
  revised: { name: '改过一次', mode: true, phase: 'ready', items: [user(ASK), work(LOOK), answered, plan(PLAN, 'old'), user('绑定手机号也一起做吧'), work([read('src/Account.tsx')]), plan(REVISED)] },
  running: { name: '执行中', mode: false, phase: 'live', at: 1, items: [user(ASK), work(LOOK), answered, plan(PLAN, 'approved'), { kind: 'steps' }, work([STEPS[0][1], STEPS[1][1]], true)] },
  far: { name: '做了很久', mode: false, phase: 'live', at: 3, items: [user(ASK), work(LOOK), answered, plan(PLAN, 'approved'), { kind: 'steps' }, work([STEPS[0][1]]), { kind: 'say', say: '两个输入框加好了，沿用了邮箱登录的表单样式。接下来接发送和校验接口。' }, work([STEPS[1][1], run('npm test'), edit('src/auth.ts')]),
    { kind: 'say', say: '接口接上了：验证码 5 分钟过期，填错和过期返回不同的错误码，页面可以分别提示。\n\n校验放在服务端，前端只负责倒计时。现在限制发送频率。' }, work([STEPS[2][1], read('server/limits.ts'), run('npm test')]), { kind: 'say', say: '同一个号码 60 秒内只能发一次，已经在本机试过连续点击。\n\n最后补三种提示的文字和样式。' }, work([STEPS[3][1]], true)] },
  stopped: { name: '规划时停下', mode: true, phase: 'stopped', items: [user(ASK), work(LOOK)] },
  absent: { name: '不支持的引擎', mode: false, phase: 'idle', engine: 'pi', items: [user('这个项目的登录是怎么做的？'), { kind: 'say', say: '现在只有邮箱登录：`src/Login.tsx` 是表单，`src/auth.ts` 负责校验。' }] },
}
