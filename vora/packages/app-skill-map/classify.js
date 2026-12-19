// The automatic purpose and owner are a first draft: a value the person set in the map always wins.
export const PURPOSES = ['界面与设计', '图片与人物', '视频与动效', '办公与飞书', '工程开发', 'Agent 工作方法', '内容与运营', '发布与运维', '其他']
export const OWNERS = ['Vora', 'Margin', 'Banana', '共用平台', '自研通用', '第三方', '待确认']

const NAME_RULES = [
  [/^(pr-creator|experience-pr|issue-suggestions|doc-coauthoring)$|^passport|cloudbase|miniprogram|sandbox/, '工程开发'],
  [/^(docx|pptx|xlsx|pdf|internal-comms|organizer)$|^office/, '办公与飞书'],
  [/(skill|plugin|persona)-creator|skill-distiller/, 'Agent 工作方法'],
  [/^algorithmic-art$|slack-gif/, '图片与人物'],
  [/suno/, '视频与动效'],
  [/theme-factory|mcp-builder/, '工程开发'],
  [/^lark-|feishu/, '办公与飞书'],
  [/release|deploy|prod-|onboarding|shadowrocket|hysteria|passport-(build|setup|device)|pre-push|monitor/, '发布与运维'],
  [/^(remotion|hyperframes|gsap|byted-mediakit)|motion|animat|video|seedance|wan3|^nuwa-(dance|vlog|bts|showcase|studio|polish)|shotcraft|anidoodle|hypit|tts|cosyvoice|speech|audio|media-use/, '视频与动效'],
  [/^nuwa|image|nano-banana|photo|character|live2d|sprite|realism|painterly|pose-|img-gen|upscale|ins-layout|xhs-visual|sculta|3d-|blend|anatomy/, '图片与人物'],
  [/design|\bui\b|-ui|taste|impeccable|hallmark|logo|radix|shadcn|tailwind|cordis-styling|clone-website|wireframe|artwork|slides|web-design/, '界面与设计'],
  [/^cheat|creator|margin-operator|vora-(collect|curation)|title|content|store-analytics|wander|social|passport|plays|health-record|mihome/, '内容与运营'],
  [/caveman|cavecrew|ponytail|superpowers|brainstorm|plan|grill|leader|clarity|clearly|notebook|skill|agent-notes|subagent|parallel-agents|verif|investigate|lean-build|surgical|simplif|hygiene|openspec|axm|harness|inbox|notify|retro|recent-work|wwud|^run$/, 'Agent 工作方法'],
  [/^go\b|^Go$|golang|eino|react|review|refactor|test|debug|i18n|playwright|api|migration|worktree|branch|pr\b|pr-creator|prs$|waffo|rust|docs?\b|dsh|banana|license|reverse|vora-rebrand|pocketbase|tui|native-feel/, '工程开发'],
]
const TEXT_RULES = [
  [/飞书|lark/i, '办公与飞书'], [/视频|动效|video|animation/i, '视频与动效'], [/图片|生图|人物|image|photo/i, '图片与人物'],
  [/界面|设计|\bUI\b|design/i, '界面与设计'], [/部署|发布到|deploy/i, '发布与运维'], [/文章|选题|运营|content/i, '内容与运营'],
  [/code|代码|test|repository|git/i, '工程开发'], [/agent|workflow/i, 'Agent 工作方法'],
]

// Repositories that hold only one's own skills; another own repository may carry a third-party skill along with its project.
const OWN_SKILL_REPOS = /\/(skills|nuwa|axiom|personal-ui-style|product-taste)$/
const KNOWN_THIRD = /^(gsap|remotion|caveman|cavecrew|ponytail|hyperframes|eino|golang|byted|openspec|dsh-|cordis|cloudbase|go-concurrency|vercel|shadcn|office|playwright$|seedance|huashu)|superpowers|^(docx|pptx|xlsx|pdf|algorithmic-art|brand-guidelines|canvas-design|doc-coauthoring|internal-comms|mcp-builder|skill-creator|slack-gif-creator|theme-factory|web-artifacts-builder|webapp-testing|template-skill|frontend-design|brainstorming|dispatching-parallel-agents|executing-plans|finishing-a-development-branch|receiving-code-review|requesting-code-review|subagent-driven-development|systematic-debugging|test-driven-development|using-git-worktrees|verification-before-completion|writing-plans|writing-skills|find-skills|impeccable|ui-ux-pro-max)$/

/** @param {string[]} ownOrgs - lower-case GitHub owners whose repositories count as one's own. */
export function classify(s, ownOrgs) {
  const purpose = NAME_RULES.find(([re]) => re.test(s.name))?.[1] || TEXT_RULES.find(([re]) => re.test(s.description))?.[1] || '其他'
  const remotes = s.copies.map((c) => (c.git?.tracked ? c.git.remote : '')).filter(Boolean)
  const isOwn = (r) => ownOrgs.includes(r.split('/')[0].toLowerCase())
  let owner = '待确认'
  if (/^vora-/.test(s.name)) owner = 'Vora'
  else if (/^margin-/.test(s.name)) owner = 'Margin'
  else if (/^banana-/.test(s.name)) owner = 'Banana'
  else if (/^ms-/.test(s.name)) owner = '共用平台'
  else if (remotes.some((r) => isOwn(r) && OWN_SKILL_REPOS.test(r))) owner = '自研通用'
  else if ((s.source && !isOwn(s.source)) || remotes.some((r) => !isOwn(r)) || KNOWN_THIRD.test(s.name)) owner = '第三方'
  return { purpose, owner }
}
