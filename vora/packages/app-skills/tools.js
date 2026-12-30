// Read-only tools for the partners (engine-neutral App capabilities): what skills this computer has, where they are and
// what is wrong with them.
const LIMIT = 20
const KINDS = { agent: name => name || '通用文件夹', partner: name => `${name}自己的`, project: name => `项目「${name}」`, app: () => 'Vora 自带' }
const PROBLEMS = { differs: '别处有同名但内容不同的', undescribed: 'SKILL.md 里没有 description' }
const placeOf = home => KINDS[home.kind](home.name)

function tool(name, description, properties, required, execute) {
  return { name, description, parameters: { type: 'object', properties, required, additionalProperties: false }, async execute(args, call) {
    call.signal.throwIfAborted()
    return execute(args)
  } }
}

/** @param {import('./service.js').LocalSkills} skills */
export function createSkillTools(skills) {
  // One line per name, with every place that keeps one.
  const named = async () => [...Map.groupBy((await skills.scan()).flatMap(home => home.skills.map(skill => ({ home, skill }))), ({ skill }) => skill.name)]
  return [
    tool('local_skills_search', '查这台电脑上的技能，包括各个 AI 工具文件夹里的、伙伴自己的和项目里的。按名字或说明里的词查，返回放在哪里、有什么问题。回答「有没有做 X 的技能」「哪些技能有问题」前先查这里。query 留空时列出全部，可配合 onlyProblems。', {
      query: { type: 'string', description: '关键词，留空列出全部' },
      onlyProblems: { type: 'boolean', description: '只要有问题的' },
      limit: { type: 'integer', minimum: 1, maximum: 100, description: `默认 ${LIMIT}` },
    }, [], async ({ query = '', onlyProblems = false, limit = LIMIT }) => {
      const words = query.trim().toLowerCase()
      const rows = (await named()).map(([name, copies]) => ({
        name, description: copies[0].skill.description, places: copies.map(({ home }) => placeOf(home)), problems: [...new Set(copies.flatMap(({ skill }) => skill.problems))].map(id => PROBLEMS[id]),
      })).filter(row => `${row.name} ${row.description}`.toLowerCase().includes(words) && (!onlyProblems || row.problems.length))
      return { total: rows.length, skills: rows.slice(0, limit) }
    }),
    tool('local_skills_get', '看一个技能的每一份：放在哪、有几个文件、什么时候改过、有什么问题。', {
      name: { type: 'string', description: '技能名' },
    }, ['name'], async ({ name }) => {
      const [, copies] = (await named()).find(([key]) => key.toLowerCase() === name.trim().toLowerCase()) ?? []
      if (!copies) throw new Error(`没有叫 ${name} 的技能；先用 local_skills_search 查名字`)
      return { name: copies[0].skill.name, copies: copies.map(({ home, skill }) => ({
        place: placeOf(home), path: skill.dir, ...(skill.real === skill.dir ? {} : { linkTo: skill.real }), description: skill.description, files: skill.files, modified: skill.modified, problems: skill.problems.map(id => PROBLEMS[id]),
      })) }
    }),
  ]
}
