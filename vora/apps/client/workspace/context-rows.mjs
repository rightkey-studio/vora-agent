/** The parts of a message's context as the reader sees them: named, grouped and measured. */

// kind → its group, then its name in Chinese and English. The kinds come from packages/partners/core/engine/message-context.js
// and the engines' own readers (core/codex/context.js, runtime-adapter/dsh-context.mjs).
const KINDS = {
  profile: ['user', '用户档案', 'User profile'],
  identity: ['partner', '身份规则', 'Identity rules'],
  name: ['partner', '名字', 'Name'],
  'job-title': ['partner', '岗位', 'Job title'],
  description: ['partner', '岗位职责', 'Responsibilities'],
  origin: ['partner', '来历', 'Where it comes from'],
  soul: ['partner', '人格', 'Personality'],
  'partner-instructions': ['partner', '补充说明', 'Extra instructions'],
  'memory-rules': ['partner', '记忆规则', 'Memory rules'],
  memory: ['partner', '记忆索引', 'Memory index'],
  'task-rules': ['partner', '任务规则', 'Task rules'],
  'quick-rules': ['partner', '快速回复规则', 'Quick reply rules'],
  projects: ['project', '关联的项目', 'Linked projects'],
  project: ['project', '当前项目', 'Current project'],
  'project-rules': ['project', '说明文件', 'Instruction files'],
  tool: ['tools', '工具', 'Tool'],
  skill: ['tools', '技能', 'Skill'],
  'engine-skills': ['tools', '引擎的技能清单', "Engine's skill list"],
  base: ['engine', '基础提示词', 'Base prompt'],
  permissions: ['engine', '权限说明', 'Permissions'],
  environment: ['engine', '运行环境', 'Environment'],
  instructions: ['engine', '附加指令', 'Added instructions'],
  engine: ['engine', '引擎附加', 'Added by the engine'],
  summary: ['talk', '压缩后的摘要', 'Compaction summary'],
  assistant: ['talk', '回答', 'Answer'],
  thinking: ['talk', '思考', 'Reasoning'],
  'tool-call': ['talk', '调用', 'Call'],
  'tool-result': ['talk', '结果', 'Result'],
  handoff: ['talk', '交接说明', 'Handoff'],
  lead: ['talk', '当前情况', 'Current situation'],
  clock: ['talk', '时间', 'Time'],
  attachment: ['talk', '附件', 'Attachment'],
  input: ['talk', '用户消息', 'User message'],
}
// A part of the talk belongs to the history, to the message itself, or to what the turn read after its first answer.
const TALK = { before: 'history', now: 'message', after: 'after' }
const GROUPS = ['user', 'partner', 'project', 'tools', 'engine', 'history', 'message', 'after']

// A rough count: the engines' tokenizers differ, and only their total is exact.
const CJK = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/gu
export function tokensIn(text) {
  const wide = text.match(CJK)?.length ?? 0
  return Math.ceil(wide * 0.7 + (text.length - wide) / 4)
}

/** @returns {string} A token count in at most three digits and a unit. */
export function countText(count) {
  return count < 1000 ? String(count) : `${(count / 1000).toFixed(count < 10_000 ? 1 : 0).replace(/\.0$/, '')}k`
}

/**
 * @param {object[]} rows - what `partners/context` answers.
 * @param {'zh' | 'en'} lang
 * @returns {{ key: string, group: string, label: string, name: string, preview: string, text: string, tokens: number, source: string, stale: boolean, deferred?: boolean, length?: number }[]}
 */
export function contextRows(rows, lang) {
  return rows.map((row, index) => {
    const [group, zh, en] = KINDS[row.kind] ?? KINDS.engine
    // A cut text still weighs what all of it did; a tool left for later weighs nothing yet.
    const tokens = row.deferred ? 0 : Math.round(tokensIn(row.text) * (row.length ? row.length / row.text.length : 1))
    return {
      ...row, key: String(index), group: group === 'talk' ? TALK[row.section] : group, label: lang === 'en' ? en : zh, name: row.name ?? '',
      preview: row.text.slice(0, 200).replace(/\s+/g, ' ').trim(), tokens, stale: row.stale === true,
    }
  })
}

/** @returns {{ id: string, rows: ReturnType<typeof contextRows>, tokens: number }[]} The groups that have something, in reading order. */
export function contextGroups(rows) {
  return GROUPS.map(id => {
    const own = rows.filter(row => row.group === id)
    return { id, rows: own, tokens: own.reduce((sum, row) => sum + row.tokens, 0) }
  }).filter(group => group.rows.length)
}
