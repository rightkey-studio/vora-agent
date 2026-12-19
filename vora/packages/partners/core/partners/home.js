import { lstatSync, mkdirSync, readFileSync, rmSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { PartnerError } from './errors.js'
import { PartnerAttachments } from './attachments.js'
import { PartnerAvatars } from './avatars.js'
import { assertRealDirectory, isMissing, readOwnedText, writeTextAtomic } from './files.js'
import { INDEX_FILE, PartnerMemory, USER_FILE } from './memory.js'
import { PartnerSkills } from './skills.js'
import { PartnerWorkbench, WORKBENCH_FILE } from './workbench.js'

// Seed for a partner created with only a name: a generic identity that invents
// no background or personality (Cindy's rule for name-only creation).
export const DEFAULT_SOUL = readFileSync(new URL('./default-soul.md', import.meta.url), 'utf8')

const PARTNER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const FILES = Object.freeze({ soul: 'SOUL.md', systemPrompt: 'system_prompt.md', workbench: WORKBENCH_FILE })
const DIRECTORIES = Object.freeze({ workspace: 'workspace', memories: 'memories', skills: 'skills' })

export function assertPartnerId(id) {
  if (typeof id !== 'string' || !PARTNER_ID.test(id)) throw new PartnerError('invalid-id', '伙伴 ID 无效')
  return id
}

// One directory per partner under `partners/`, named by its generated ID. The
// directory is the durable content boundary; workspace/ is only the default cwd.
export class PartnerHome {
  constructor(partnersRoot, id, options) {
    this.id = assertPartnerId(id)
    this.root = join(partnersRoot, id)
    this.options = options
    this.memory = new PartnerMemory(this.root, options)
  }

  get workspace() { return join(this.root, DIRECTORIES.workspace) }
  get skills() { return join(this.root, DIRECTORIES.skills) }
  // Created on the first image the user sends, so a new home has only the §4.1 layout.
  get attachments() { return new PartnerAttachments(this.root) }
  // Created on the first upload, like attachments/.
  get avatars() { return new PartnerAvatars(this.root) }
  get ownSkills() { return new PartnerSkills(this.root) }
  get workbench() { return new PartnerWorkbench(this.file(FILES.workbench), this.options) }

  // Exclusive creation: an existing directory with this name is never adopted,
  // so old preset folders or a colliding ID fail instead of being written into.
  create({ soul = DEFAULT_SOUL } = {}) {
    try { mkdirSync(this.root, { mode: 0o700 }) } catch (error) {
      if (error.code === 'EEXIST') throw new PartnerError('home-exists', '伙伴目录已存在')
      throw error
    }
    try {
      for (const name of Object.values(DIRECTORIES)) mkdirSync(join(this.root, name), { mode: 0o700 })
      writeTextAtomic(join(this.root, FILES.systemPrompt), '')
      writeTextAtomic(join(this.root, FILES.workbench), `${JSON.stringify({ directories: [] }, null, 2)}\n`)
      writeTextAtomic(join(this.memory.directory, USER_FILE), '')
      writeTextAtomic(join(this.memory.directory, INDEX_FILE), '')
      // SOUL.md last: its presence marks a completely seeded home.
      writeTextAtomic(join(this.root, FILES.soul), soul)
    } catch (error) {
      this.remove()
      throw error
    }
  }

  file(name) {
    assertRealDirectory(this.root)
    return join(this.root, name)
  }

  readSoul() { return readOwnedText(this.file(FILES.soul)) ?? '' }
  writeSoul(text) { writeTextAtomic(this.file(FILES.soul), text) }
  readSystemPrompt() { return readOwnedText(this.file(FILES.systemPrompt)) ?? '' }
  writeSystemPrompt(text) { writeTextAtomic(this.file(FILES.systemPrompt), text) }

  // A link in place of the home is removed as a link; its target is never followed.
  remove() {
    let stat
    try { stat = lstatSync(this.root) } catch (error) {
      if (isMissing(error)) return
      throw error
    }
    if (stat.isDirectory()) rmSync(this.root, { recursive: true, force: true })
    else unlinkSync(this.root)
  }
}
