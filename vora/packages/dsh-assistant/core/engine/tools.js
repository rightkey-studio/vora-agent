import { PartnerError } from '../partners/errors.js'
import { CURATED_MEMORY_TYPES, MEMORY_LIMITS, MEMORY_TYPES } from '../partners/memory.js'
import { readableProjects } from '../partners/workbench.js'
import { memoryEnabled } from './capabilities.js'
import { PROJECT_TEXT_MAX_LENGTH, insideProject, projectEntry } from './projects.js'
import { selfTools } from './self-tools.js'
import { tool } from './tool.js'

// Partner tools in engine-neutral form. Every tool is bound to one partner
// when its session is composed: the partner is never an argument, so a model
// can only reach its own memories and its own history.

const STRING = { type: 'string' }
const INTEGER = { type: 'integer' }
const HISTORY_LIMIT = 20
const MEMORY_PAGE = 100
const MEMORY_SEARCH_LIMIT = 10
const WINDOW_LIMIT = 10

const summary = entry => ({ filename: entry.filename, type: entry.type, title: entry.title, description: entry.description, updatedAt: entry.updatedAt })
const entryView = entry => ({ ...summary(entry), body: entry.body })
const textOf = message => (typeof message.content?.text === 'string' ? message.content.text : '')

function excerptAround(text, query, radius = 60) {
  const at = Math.max(text.toLowerCase().indexOf(query.toLowerCase()), 0)
  const start = Math.max(0, at - radius)
  return `${start > 0 ? '…' : ''}${text.slice(start, at + query.length + radius)}${at + query.length + radius < text.length ? '…' : ''}`
}

/**
 * What a model reads of a partner tool's refusal that carries a stable code:
 * the message and the code. Null for any other error.
 */
export function codedToolMessage(error) {
  return typeof error?.code === 'string' && /^[a-z-]+$/.test(error.code) ? `${error.message}（${error.code}）` : null
}

/**
 * @param {import('../partners/registry.js').PartnerRegistry} registry
 * @param {string} partnerId
 * @param {() => { path: string }[]} registeredProjects - the host's registered projects, read on every call.
 * @param {() => void} onSkillSaved - tells the live session its own skills changed.
 * @param {import('./settings.js').PartnerSettings | null} [settings] - the settings' write service; with it the
 *   partner also gets self_profile and self_profile_update, which change only itself and only through it.
 * @returns {import('./interface.js').PartnerTool[]}
 */
export function partnerTools(registry, partnerId, registeredProjects, onSkillSaved, settings = null) {
  // Memory switched off: a session composed then gets no memory tools, and one
  // composed before the switch has them refuse.
  const memory = () => {
    if (!memoryEnabled(registry.capabilities(partnerId))) throw new PartnerError('memory-disabled', '记忆已关闭，不能读取或保存记忆')
    return registry.memory(partnerId)
  }
  const projects = () => readableProjects(registry.home(partnerId).workbench, registeredProjects())
  const project = name => {
    const found = projects().find(row => row.name === name || row.path === name)
    if (!found) throw new PartnerError('not-linked', `没有关联名为「${name}」的项目`)
    return found
  }
  const memoryTools = [
    tool('memory_list', `列出你自己的长期记忆条目（标题与摘要），默认是记忆索引里的那几类；type 为 digest 时列归档记忆。每次最多 ${MEMORY_PAGE} 条，用 offset 翻页。正文用 memory_read 读取。`, {
      type: { ...STRING, enum: [...MEMORY_TYPES], description: '只列这一类' },
      offset: { ...INTEGER, description: '从第几条开始，默认 0' },
    }, [], ({ type, offset = 0 }) => {
      const entries = memory().list().filter(entry => (type ? entry.type === type : CURATED_MEMORY_TYPES.includes(entry.type)))
      const start = Math.max(offset, 0)
      return { entries: entries.slice(start, start + MEMORY_PAGE).map(summary), total: entries.length, ...(start + MEMORY_PAGE < entries.length ? { nextOffset: start + MEMORY_PAGE } : {}) }
    }),
    tool('memory_search', `按关键词检索你自己的全部长期记忆，包括不进索引的归档记忆（digest）；多个词用空格分开，条目须全部包含。最多返回 ${MEMORY_SEARCH_LIMIT} 条。`, {
      query: { ...STRING, description: '要找的词' },
    }, ['query'], ({ query }) => ({
      hits: memory().search(query, { limit: MEMORY_SEARCH_LIMIT }).map(entry => ({ ...summary(entry), excerpt: excerptAround(entry.body, query.trim().split(/\s+/)[0]) })),
    })),
    tool('memory_read', '读取你自己的一条长期记忆的全文。', { filename: { ...STRING, description: '记忆文件名，如 feedback_brevity.md' } }, ['filename'],
      ({ filename }) => entryView(memory().read(filename))),
    tool('memory_write', `写入你自己的一条长期记忆。类型：${CURATED_MEMORY_TYPES.join('、')}；name 是小写英文标识。新建用 create，改写用 update，补充用 append。写前先 memory_search 或 memory_list 去重。`, {
      type: { ...STRING, enum: [...CURATED_MEMORY_TYPES] },
      name: { ...STRING, description: `小写字母、数字、- 或 _，最长 ${MEMORY_LIMITS.slug} 个字符，不带类型前缀` },
      title: { ...STRING, description: `一行标题，最长 ${MEMORY_LIMITS.title} 个字` },
      description: { ...STRING, description: `可选的一行摘要，最长 ${MEMORY_LIMITS.description} 个字；省略时取正文首句` },
      body: STRING,
      mode: { ...STRING, enum: ['create', 'update', 'append'] },
    }, ['type', 'name', 'title', 'body'], args => ({ saved: summary(memory().write(args)) })),
    tool('memory_delete', '删除你自己的一条长期记忆。', { filename: STRING }, ['filename'], ({ filename }) => {
      memory().remove(filename)
      return { deleted: filename }
    }),
  ]
  return [
    ...(memoryEnabled(registry.capabilities(partnerId)) ? memoryTools : []),
    tool('skill_save', '把这次学会、以后还会用到的做法存成你自己的技能（skills/<name>/SKILL.md），之后会出现在你的技能列表里。同名技能会被改写。只存经过验证、可复用的做法。', {
      name: { ...STRING, description: '小写英文与 - 组成的技能名，如 weekly-report' },
      description: { ...STRING, description: '一行说明：什么时候该用这个技能' },
      content: { ...STRING, description: '技能正文（Markdown）：步骤、要点与注意事项' },
    }, ['name', 'description', 'content'], ({ name, description, content }) => {
      const skill = registry.home(partnerId).ownSkills.save({ name, description, content })
      onSkillSaved()
      return { saved: { name: skill.name, description: skill.description } }
    }),
    tool('history_search', '按话题检索你自己过去的对话（主任务及你名下的其他会话），返回命中的消息位置与摘录。上下文里看不到的旧事先检索再回答。', {
      query: { ...STRING, description: '要找的词或短语' },
      limit: { ...INTEGER, description: `最多返回几条，默认 8，最多 ${HISTORY_LIMIT}` },
    }, ['query'], ({ query, limit = 8 }) => ({
      hits: registry.searchMessages(partnerId, query, { limit: Math.min(Math.max(limit, 1), HISTORY_LIMIT) }).map(message => ({
        sessionId: message.sessionId, sessionRole: message.linkRole, seq: message.seq, role: message.role,
        createdAt: new Date(message.createdAt).toISOString(), excerpt: excerptAround(textOf(message), query.trim()),
      })),
    })),
    tool('history_read', '读取 history_search 命中位置前后的原文。', {
      sessionId: STRING,
      seq: INTEGER,
      before: { ...INTEGER, description: `命中前读几条，默认 2，最多 ${WINDOW_LIMIT}` },
      after: { ...INTEGER, description: `命中后读几条，默认 2，最多 ${WINDOW_LIMIT}` },
    }, ['sessionId', 'seq'], ({ sessionId, seq, before = 2, after = 2 }) => ({
      messages: registry.messageWindow(partnerId, sessionId, seq, {
        before: Math.min(Math.max(before, 0), WINDOW_LIMIT), after: Math.min(Math.max(after, 0), WINDOW_LIMIT),
      }).filter(message => ['user', 'assistant'].includes(message.role)).map(message => ({
        seq: message.seq, role: message.role, createdAt: new Date(message.createdAt).toISOString(), text: textOf(message),
      })),
    })),
    tool('project_list', '列出用户给你关联的项目（名称与路径）。关联项目只供按需读取资料，不是你的工作目录，也不授权你改动它。', {}, [],
      () => ({ projects: projects().map(row => ({ name: row.name, path: row.path })) })),
    tool('project_read', `读取一个关联项目里的文本文件或目录列表，例如 README.md、AGENTS.md 或 docs/。文件最多返回前 ${PROJECT_TEXT_MAX_LENGTH} 个字；目录列表里 kind 为 other 的条目不是普通文件，不能读取。用户消息里的「@项目名/路径」指这个关联项目里的文件或目录。`, {
      project: { ...STRING, description: 'project_list 给出的项目名称或路径' },
      path: { ...STRING, description: '相对于项目根目录的路径；留空读根目录列表' },
    }, ['project'], async ({ project: name, path = '' }) => {
      const linked = project(name)
      return { project: linked.name, path, ...(await projectEntry(await insideProject(linked, path))) }
    }),
    ...(settings ? selfTools(settings, partnerId) : []),
  ]
}
