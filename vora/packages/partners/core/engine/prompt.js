import { readableProjects } from '../partners/workbench.js'
import { memoryEnabled } from './capabilities.js'

// The partner's model-facing identity: editable framing rules from
// prompts/rules.json around the partner's own files. Read on every request, so
// an edited SOUL.md or a new memory reaches the next model call without a new
// session. Only this partner's files are read; project and global memory are
// never part of it.

/**
 * Reads the partner-owned sources of its prompt.
 * @param {{ path: string }[]} registered - the host's registered projects; only linked ones among them are named.
 * @param {string} sessionId - the product session the prompt is for.
 */
export function partnerPromptParts(registry, partnerId, registered, sessionId) {
  const partner = registry.get(partnerId)
  const home = registry.home(partnerId)
  return {
    name: partner.name,
    description: partner.description.trim(),
    // The user's main assistant is the default partner's canonical session:
    // the one session other plugins hand their work to (partners-plan §9, A-110).
    mainTask: partner.kind === 'default' && sessionId === partner.canonicalSessionId,
    soul: home.readSoul().trim(),
    systemPrompt: home.readSystemPrompt().trim(),
    user: home.memory.readUser().trim(),
    // With memory switched off the index and its rule stay out of the prompt.
    memoryEnabled: memoryEnabled(registry.capabilities(partnerId)),
    memoryIndex: home.memory.index().trim(),
    projects: linkedProjects(home, registered),
  }
}

// A damaged workbench.json leaves the projects out of the prompt; the settings page reports it.
function linkedProjects(home, registered) {
  try { return readableProjects(home.workbench, registered) } catch { return [] }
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
    `<user-profile>\n${parts.user || '（暂无）'}\n</user-profile>`,
    parts.memoryEnabled ? `<memory-index>\n${parts.memoryIndex || '（暂无记忆）'}\n</memory-index>` : '',
    parts.projects.length ? `<linked-projects>\n${parts.projects.map(project => `- ${project.name}：${project.path}`).join('\n')}\n</linked-projects>` : '',
  ]
  return { persona: persona.filter(Boolean).join('\n\n'), memory: memory.filter(Boolean).join('\n\n'), mainRules: parts.mainTask ? rules.mainRules : '' }
}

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
