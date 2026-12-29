/** What each engine is and on what terms it runs (About.jsx), in words. */
import release from '../../../release.json' with { type: 'json' }

const NODE = '22.19', HARNESS = release.upstream.tag.replace(/^dsh-v/u, '')
const SOURCE = { dsh: 'https://github.com/deepseek-ai/deepseek-harness', opencode: 'https://github.com/anomalyco/opencode', pi: 'https://github.com/earendil-works/pi' }
const DOCS = {
  zen: 'https://opencode.ai/docs/zen', codex: 'https://learn.chatgpt.com/docs/app-server', openai: 'https://help.openai.com/en/articles/7947663-chatgpt-and-openai-api-supported-countries-and-territories',
  terms: 'https://antigravity.google/terms', google: 'https://antigravity.google/docs/faq#what-is-google-antigravitys-geographical-availability',
}
export const NODE_DOWNLOAD = { zh: 'https://nodejs.org/zh-cn/download', en: 'https://nodejs.org/en/download' }

// Every statement was read in the publisher's own pages on 2026-12-29 (docs/onboarding/README.md): the licences, what the
// free models do with a conversation, where OpenAI and Google offer theirs.
export const words = {
  zh: {
    label: name => name + '的说明', failed: '没有打开网页，请重试',
    dsh: { text: ['深度求索开源的 Agent 引擎，许可证允许随软件分发，所以直接内置。模型使用你自己的 DeepSeek 账号或密钥。'], facts: ['内置版本 ' + HARNESS, 'MIT 许可证'], links: [['源码', SOURCE.dsh]] },
    opencode: { text: ['开源的 AI 编程助手，自带限时免费模型。有些免费模型会用对话做改进，默认的 DeepSeek V4.1 Flash 不会。'], facts: ['MIT 许可证'], links: [['官网', 'https://opencode.ai'], ['源码', SOURCE.opencode], ['免费模型', DOCS.zen]] },
    chatgpt: {
      text: ['直接启动 ChatGPT 桌面版自带的 Codex，不是反代，不读取登录凭证，使用你自己的套餐额度。', '仅在 OpenAI 开放的地区可用，不含中国大陆、香港和澳门；在名单外使用，账号可能被停用。能否使用以 OpenAI 为准，Vora 不作保证。'],
      links: [['官网', 'https://chatgpt.com/download'], ['OpenAI 接入文档', DOCS.codex], ['开放地区', DOCS.openai]],
    },
    antigravity: {
      text: ['桌面版不带命令行工具，要另外安装 agy。Vora 直接启动它，不是反代，不读取登录凭证，使用你自己的 Google 套餐额度。', '仅在 Google 开放的地区可用，不含中国大陆；账号所属地区也要在名单内。能否使用以 Google 为准，Vora 不作保证。'],
      links: [['官网', 'https://antigravity.google'], ['Google 服务条款', DOCS.terms], ['开放地区', DOCS.google]],
    },
    pi: { text: [`开源的命令行 Agent，运行你填写的 API 密钥。需要 Node.js ${NODE} 或更高版本，由你自己安装或升级。`], facts: ['MIT 许可证'], links: [['官网', 'https://pi.dev'], ['源码', SOURCE.pi], ['Node.js', NODE_DOWNLOAD.zh]] },
    piNative: { text: ['开源的命令行 Agent。Vora 下载 Windows 原生版，安装后在设置里填写 API 密钥即可使用。'], facts: ['MIT 许可证'], links: [['官网', 'https://pi.dev'], ['源码', SOURCE.pi]] },
  },
  en: {
    label: name => 'About ' + name, failed: 'The page did not open. Try again',
    dsh: { text: ['DeepSeek’s open-source agent engine. Its licence allows shipping it with other software, so it is built in. Models run on your own DeepSeek account or key.'], facts: ['Built-in version ' + HARNESS, 'MIT licence'], links: [['Source', SOURCE.dsh]] },
    opencode: { text: ['An open-source coding assistant with free models for a limited time. Some of them learn from conversations; the default, DeepSeek V4.1 Flash, does not.'], facts: ['MIT licence'], links: [['Website', 'https://opencode.ai'], ['Source', SOURCE.opencode], ['Free models', DOCS.zen]] },
    chatgpt: {
      text: ['Vora starts the Codex that comes with the ChatGPT app. It is no proxy, never reads your sign-in, and uses your own plan.', 'Only where OpenAI offers it, which leaves out mainland China, Hong Kong and Macau. Using it elsewhere may get your account suspended. OpenAI decides whether it works; Vora makes no guarantee.'],
      links: [['Website', 'https://chatgpt.com/download'], ['OpenAI integration docs', DOCS.codex], ['Supported regions', DOCS.openai]],
    },
    antigravity: {
      text: ['The desktop app has no command-line tool, so agy is installed separately. Vora starts it directly. It is no proxy, never reads your sign-in, and uses your own Google plan.', 'Only where Google offers it, which leaves out mainland China. Your account’s region must be supported too. Google decides whether it works; Vora makes no guarantee.'],
      links: [['Website', 'https://antigravity.google'], ['Google terms', DOCS.terms], ['Supported regions', DOCS.google]],
    },
    pi: { text: [`An open-source command-line agent that runs your API keys. It needs Node.js ${NODE} or later, which you install or update yourself.`], facts: ['MIT licence'], links: [['Website', 'https://pi.dev'], ['Source', SOURCE.pi], ['Node.js', NODE_DOWNLOAD.en]] },
    piNative: { text: ['An open-source command-line agent. Vora downloads the native Windows version. Add an API key in Settings to use it.'], facts: ['MIT licence'], links: [['Website', 'https://pi.dev'], ['Source', SOURCE.pi]] },
  },
}
