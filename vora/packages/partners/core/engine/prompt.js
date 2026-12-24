import { memoryEnabled } from './capabilities.js'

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
    description: partner.description.trim(),
    // The user's main assistant is the default partner's canonical session:
    // the one session other plugins hand their work to (partners-plan §9, A-110).
    mainTask: partner.kind === 'default' && sessionId === partner.canonicalSessionId,
    soul: home.readSoul().trim(),
    systemPrompt: home.readSystemPrompt().trim(),
    user: registry.user.text(),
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

/**
 * @param {ReturnType<typeof partnerPromptParts>} parts
 * @param {{ partnerPersona: string, partnerMemory: string, mainRules: string }} rules - effective rule texts.
 * @returns {import('./interface.js').PartnerPrompt}
 */
export function composePartnerPrompt(parts, rules) {
  const persona = [
    rules.partnerPersona,
    `你的名字是「${parts.name}」。`,
    parts.description ? `<profile-description>\n${parts.description}\n</profile-description>` : '',
    `<soul>\n${parts.soul}\n</soul>`,
    parts.systemPrompt ? `<partner-instructions>\n${parts.systemPrompt}\n</partner-instructions>` : '',
  ]
  const memory = [
    parts.memoryEnabled ? rules.partnerMemory : '',
    userProfile(parts.user || '（暂无）'),
    parts.memoryEnabled ? `<memory-index>\n${parts.memoryIndex || '（暂无记忆）'}\n</memory-index>` : '',
    linkedProjects(parts.projects),
  ]
  return { persona: persona.filter(Boolean).join('\n\n'), memory: memory.filter(Boolean).join('\n\n'), mainRules: parts.mainTask ? rules.mainRules : '', ...(parts.project ? { project: composeProjectPrompt(parts.project) } : {}) }
}

const userProfile = text => `<user-profile>\n${text}\n</user-profile>`

/**
 * What a task of no partner's is told of the user.
 * @param {string} text - the user's profile; empty when there is none.
 */
export const composeUserPrompt = text => (text ? `下面是用户在设置里写的关于自己的事，回答时照着做：\n${userProfile(text)}` : '')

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
