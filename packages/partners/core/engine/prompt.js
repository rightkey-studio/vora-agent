import { originText } from '../greeting/words.js'
import { memoryEnabled, partnerLanguage } from './capabilities.js'
import { LANGUAGE_NAMES } from './spoken.js'

// The partner's model-facing identity: editable framing rules from
// prompts/rules.json around the partner's own files. Read on every request, so
// an edited SOUL.md or a new memory reaches the next model call without a new
// session. Only this partner's files and the user's profile, which everyone
// shares, are read; project and global memory are never part of it.

/**
 * Reads the partner-owned sources of its prompt.
 * @param {string} sessionId - the product session the prompt is for.
 */
export function partnerPromptParts(registry, partnerId, sessionId) {
  const partner = registry.get(partnerId)
  const projectId = sessionId ? registry.session(sessionId).projectId : null
  const home = registry.home(partnerId)
  return {
    name: partner.name,
    jobTitle: partner.jobTitle,
    description: partner.description.trim(),
    origin: originText(registry.originOf(partnerId)),
    // The user's main assistant is the default partner's canonical session:
    // the one session other plugins hand their work to (partners-plan §9, A-110).
    mainTask: partner.kind === 'default' && sessionId === partner.canonicalSessionId,
    soul: home.readSoul().trim(),
    systemPrompt: home.readSystemPrompt().trim(),
    user: registry.user.text(),
    // Only its own chat has the tool that says something aloud (voice-message.js).
    spokenLanguage: sessionId && !registry.isTask(sessionId) ? partnerLanguage(registry.capabilities(partnerId)) : null,
    // With memory switched off the index and its rule stay out of the prompt.
    memoryEnabled: memoryEnabled(registry.capabilities(partnerId)),
    memoryIndex: home.memory.index().trim(),
    // A project task reaches the folders of its own project only, so it is told of no other.
    project: projectId ? registry.project(projectId) : null,
    projects: projectId ? [] : registry.partnerProjects(partnerId),
  }
}

// The linked projects as the model reads them: every folder is the partner's to read and write.
function linkedProjects(projects) {
  if (!projects.length) return ''
  const lines = projects.map(project => (project.folders.length ? `- ${project.name}：${project.folders.join('、')}` : `- ${project.name}：还没有文件夹`))
  return `<linked-projects>\n用户给你关联了以下项目，这些文件夹你都可以读写：\n${lines.join('\n')}\n</linked-projects>`
}

// The Apps the partner has on. An engine may name their tools to the model without saying what they do, or not at all
// until it looks for them (Codex defers every MCP tool), so what they are for has to stand where it is always read.
function appsOn(apps) {
  const lines = apps.filter(app => app.tools.length).map(({ name, description, tools }) => `- ${name}${description ? `：${description}` : ''}（工具：${tools.join('、')}）`)
  if (!lines.length) return ''
  return `<apps>\n用户在 Vora 里开着这些应用，它们的工具你都能用。用户要做的事属于哪个应用，就直接用它的工具，不用等用户提到应用的名字，也不要先自己另找办法；工具没有直接列出来时，按名字去找。\n${lines.join('\n')}\n</apps>`
}

/**
 * A partner's prompt as the pieces it is made of, each under the name the context view shows it by (message-context.js).
 * @param {ReturnType<typeof partnerPromptParts>} parts
 * @param {{ partnerPersona: string, partnerMemory: string, mainRules: string }} rules - effective rule texts.
 * @param {{ name: string, description: string, tools: string[] }[]} [apps] - the Apps it has on (products.js). Only who does the work is
 *   told of them: a model that only talks brings main rules of its own (quick.js, groups/voice.js).
 * @returns {Record<keyof import('./interface.js').PartnerPrompt, { kind: string, text: string }[]>}
 */
export function partnerPromptBlocks(parts, rules, apps = []) {
  const written = blocks => blocks.filter(block => block.text)
  return {
    persona: written([
      { kind: 'identity', text: rules.partnerPersona },
      { kind: 'name', text: `你的名字是「${parts.name}」。` },
      { kind: 'job-title', text: parts.jobTitle ? `你的岗位是「${parts.jobTitle}」。` : '' },
      { kind: 'description', text: parts.description ? `<profile-description>\n${parts.description}\n</profile-description>` : '' },
      { kind: 'origin', text: parts.origin },
      { kind: 'soul', text: `<soul>\n${parts.soul}\n</soul>` },
      { kind: 'partner-instructions', text: parts.systemPrompt ? `<partner-instructions>\n${parts.systemPrompt}\n</partner-instructions>` : '' },
      { kind: 'spoken-language', text: parts.spokenLanguage ? `用户设定你发语音消息时说${LANGUAGE_NAMES[parts.spokenLanguage]}：不管打字聊的是哪种语言，语音里的话都写成${LANGUAGE_NAMES[parts.spokenLanguage]}。用户当场要你用别的语言说，就照那一次说的来。打字不受影响。` : '' },
    ]),
    memory: written([
      { kind: 'memory-rules', text: parts.memoryEnabled ? rules.partnerMemory : '' },
      { kind: 'profile', text: userProfile(parts.user || '（暂无）') },
      { kind: 'memory', text: parts.memoryEnabled ? `<memory-index>\n${parts.memoryIndex || '（暂无记忆）'}\n</memory-index>` : '' },
      { kind: 'projects', text: linkedProjects(parts.projects) },
    ]),
    mainRules: written([{ kind: 'task-rules', text: parts.mainTask ? rules.mainRules : '' }, { kind: 'apps', text: appsOn(apps) }]),
    project: written([{ kind: 'project', text: parts.project ? composeProjectPrompt(parts.project) : '' }]),
  }
}

/**
 * The prompt an engine is handed, from its pieces.
 * @param {ReturnType<typeof partnerPromptBlocks>} blocks
 * @returns {import('./interface.js').PartnerPrompt}
 */
export function composePartnerPrompt({ persona, memory, mainRules, project }) {
  const joined = blocks => blocks.map(block => block.text).join('\n\n')
  return { persona: joined(persona), memory: joined(memory), mainRules: joined(mainRules), ...(project.length ? { project: joined(project) } : {}) }
}

const userProfile = text => `<user-profile>\n${text}\n</user-profile>`

/**
 * What a task of no partner's is told of the user.
 * @param {string} text - the user's profile; empty when there is none.
 */
export const composeUserPrompt = text => (text ? `下面是关于用户的资料，回答时照着做：\n${userProfile(text)}` : '')

/**
 * Composes the model-facing folder list for a project task.
 * @param {{ name: string, folders: string[] }} project
 * @returns {string}
 */
export function composeProjectPrompt(project) {
  const safeName = project.name.replace(/"/g, '&quot;')
  if (!project.folders.length) {
    return `<project name="${safeName}">\n本会话属于项目「${project.name}」，目前没有关联任何文件夹。\n</project>`
  }
  const lines = project.folders.map((folder, index) => (index === 0 ? `- 主文件夹（当前工作目录）：${folder}` : `- ${folder}`))
  return `<project name="${safeName}">\n本会话属于项目「${project.name}」。你可以读写以下文件夹：\n${lines.join('\n')}\n</project>`
}
