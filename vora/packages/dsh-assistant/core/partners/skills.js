import { lstatSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { basename, isAbsolute, join } from 'node:path'
import yaml from 'js-yaml'
import { PartnerError } from './errors.js'
import { assertRealDirectory, isMissing, readOwnedText, writeTextAtomic } from './files.js'

// The same grammar the engines use for skill names: kebab-case, so a name is
// also a safe directory name.
export const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SKILL_FILE = 'SKILL.md'
const FRONTMATTER = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/
const DESCRIPTION_MAX_LENGTH = 1024

// A bundle's SKILL.md as a skill named after its directory, or null when its
// frontmatter has no description or names another skill.
function parseSkill(raw, name, path) {
  const match = FRONTMATTER.exec(raw.replace(/\r\n/g, '\n'))
  if (!match) return null
  let header
  try { header = yaml.load(match[1], { schema: yaml.JSON_SCHEMA }) } catch { return null }
  if (!header || typeof header !== 'object' || typeof header.description !== 'string' || !header.description.trim()) return null
  if (header.name !== undefined && header.name !== name) return null
  return { name, description: [...header.description.trim()].slice(0, DESCRIPTION_MAX_LENGTH).join(''), path, content: match[2].trim() }
}

/**
 * A skill bundle a product plugin ships in its own package
 * (`<directory>/SKILL.md`, named after the directory). Unlike a partner's own
 * skill it is not the partner's file, so it is read as it is; a bundle that is
 * not a usable skill is refused.
 */
export function readBundledSkill(directory) {
  if (typeof directory !== 'string' || !isAbsolute(directory)) throw new PartnerError('invalid-skill', '技能目录必须是绝对路径')
  const name = basename(directory)
  if (!SKILL_NAME.test(name)) throw new PartnerError('invalid-skill', `技能目录名「${name}」不是有效的技能名`)
  const path = join(directory, SKILL_FILE)
  let raw
  try { raw = readFileSync(path, 'utf8') } catch (error) {
    if (isMissing(error)) throw new PartnerError('invalid-skill', `技能「${name}」没有 ${SKILL_FILE}`)
    throw error
  }
  const skill = parseSkill(raw, name, path)
  if (!skill) throw new PartnerError('invalid-skill', `技能「${name}」的 ${SKILL_FILE} 缺少说明或名称不符`)
  return skill
}

// A partner's own skills: `skills/<name>/SKILL.md`, frontmatter `name` and
// `description` like any local skill bundle. A bundle that cannot be read is
// left out of the list instead of hiding the others.
export class PartnerSkills {
  constructor(home) {
    this.home = home
    this.directory = join(home, 'skills')
  }

  list() {
    assertRealDirectory(this.home)
    let names
    try { names = readdirSync(this.directory).sort() } catch (error) {
      if (isMissing(error)) return []
      throw error
    }
    const skills = []
    for (const name of names) {
      if (!SKILL_NAME.test(name)) continue
      try {
        const skill = this.read(name)
        if (skill) skills.push(skill)
      } catch (error) {
        if (!(error instanceof PartnerError)) throw error
      }
    }
    return skills
  }

  // One bundle with its body, or null when it is not a usable skill.
  read(name) {
    if (typeof name !== 'string' || !SKILL_NAME.test(name)) throw new PartnerError('invalid-skill', '技能名称无效')
    assertRealDirectory(this.directory)
    const bundle = join(this.directory, name)
    try {
      if (!lstatSync(bundle).isDirectory()) return null
    } catch (error) {
      if (isMissing(error)) return null
      throw error
    }
    const path = join(bundle, SKILL_FILE)
    const raw = readOwnedText(path)
    return raw === null ? null : parseSkill(raw, name, path)
  }

  // A partner saves what it learned as its own skill (Cindy's
  // save_teammate_skill): a new bundle, or a rewrite of one it already owns.
  save({ name, description, content }) {
    if (typeof name !== 'string' || !SKILL_NAME.test(name)) throw new PartnerError('invalid-skill', '技能名称只能用小写字母、数字和 -')
    if (typeof description !== 'string' || !description.trim() || /[\r\n]/.test(description)) throw new PartnerError('invalid-skill', '技能说明必须是一行文字')
    if ([...description.trim()].length > DESCRIPTION_MAX_LENGTH) throw new PartnerError('invalid-skill', `技能说明不能超过 ${DESCRIPTION_MAX_LENGTH} 个字`)
    if (typeof content !== 'string' || !content.trim()) throw new PartnerError('invalid-skill', '技能正文不能为空')
    assertRealDirectory(this.home)
    for (const directory of [this.directory, join(this.directory, name)]) {
      try { mkdirSync(directory, { mode: 0o700 }) } catch (error) { if (error.code !== 'EEXIST') throw error }
      assertRealDirectory(directory)
    }
    const header = `---\nname: ${JSON.stringify(name)}\ndescription: ${JSON.stringify(description.trim())}\n---\n`
    writeTextAtomic(join(this.directory, name, SKILL_FILE), `${header}${content.trim()}\n`)
    return this.read(name)
  }

  remove(name) {
    if (!this.read(name)) throw new PartnerError('not-found', '没有这个技能')
    rmSync(join(this.directory, name), { recursive: true })
  }
}
