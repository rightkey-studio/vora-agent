/** The skills on this computer, for the developer tools and, read-only, for the partners. */
import { LocalSkills, agentHomes, createSkillTools } from '../../packages/app-skills/index.mjs'
import { dirname } from 'node:path'

// The id is what a partner's switch of this App is stored by.
const APP = { id: 'skill-map', description: '查看这台电脑上有哪些技能、放在哪里' }

/**
 * @param {{ registry: object, conductor: object, capabilities: { provideCapabilities: Function } }} options
 * @returns {{ request(operation: string, payload: object): Promise<unknown>, close(): void }}
 */
export function createSkills({ registry, conductor, capabilities }) {
  const homes = () => {
    const shipped = conductor.products.skills().map(skill => dirname(skill.path))
    return [
      ...agentHomes(),
      ...registry.list({ includeHidden: true }).map(partner => ({ id: 'partner-' + partner.id, kind: 'partner', name: partner.name, ownerId: partner.id, dir: registry.home(partner.id).ownSkills.directory })),
      ...registry.projects().flatMap(project => project.folders.map((dir, index) => ({ id: `project-${project.id}-${index}`, kind: 'project', name: project.name, ownerId: project.id, dir }))),
      ...(shipped.length ? [{ id: 'app', kind: 'app', name: 'Vora Agent', dir: dirname(shipped[0]), only: shipped }] : []),
    ]
  }
  const skills = new LocalSkills(homes)
  const withdraw = capabilities.provideCapabilities('技能', { ...APP, tools: createSkillTools(skills) })
  return {
    async request(operation, { dir, text, revision }) {
      if (operation === 'skills/list') return { homes: await skills.scan() }
      return operation === 'skills/read' ? skills.read(dir) : skills.save(dir, text, revision)
    },
    close() { withdraw(); skills.close() },
  }
}
