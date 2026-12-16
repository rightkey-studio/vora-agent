// Read-only tools for Vora's main task (assistantMain.provideCapabilities):
// what skills this computer has, where they are and what is wrong with them.
// Installing, removing and updating stay in the map, where the person clicks.

const LIMIT = 20

function problems(s) {
  const out = []
  if (s.variants > 1) out.push(`${s.copies.length} 份副本内容不一致`)
  if (s.agents.length && !s.source && !s.copies.some((c) => c.git?.tracked)) out.push('查不到来源，也没有提交到 git')
  if (s.update === 'behind') out.push('上游有更新')
  if (s.update === 'gone') out.push('上游已经没有它了')
  if (s.copies.some((c) => c.update?.missing)) out.push('缺文件')
  return out
}

function summary(map, s) {
  const agentName = (id) => map.agents.find((a) => a.id === id)?.name ?? id
  return {
    name: s.name, description: s.description, note: s.note, purpose: s.purpose, owner: s.owner, tags: s.tags,
    installedIn: s.agents.map(agentName), projects: s.projects, voraAgentCanUse: s.vora, problems: problems(s),
  }
}

function tool(name, description, properties, required, execute) {
  return {
    name,
    description,
    parameters: { type: 'object', properties, required, additionalProperties: false },
    async execute(args, call) {
      call.signal.throwIfAborted()
      return execute(args)
    },
  }
}

export function createAssistantTools(skillMap) {
  return [
    tool('skill_map_search', '在技能地图里查这台电脑上的技能（各 Agent 全局装的和项目里的）：按名字、说明、备注、标签、用途或归属的关键词查，返回装在哪些 Agent、Vora Agent 能不能用、有什么问题。回答「有没有做 X 的技能」「哪些技能有问题」前先查这里。query 留空时列出全部，可配合 onlyProblems。', {
      query: { type: 'string', description: '关键词，留空列出全部' },
      onlyProblems: { type: 'boolean', description: '只要有问题的（副本不一致、来源不明、有更新、上游移除、缺文件）' },
      limit: { type: 'integer', minimum: 1, maximum: 100, description: `默认 ${LIMIT}` },
    }, [], async ({ query = '', onlyProblems = false, limit = LIMIT }) => {
      const map = await skillMap.map()
      const q = query.trim().toLowerCase()
      const hits = map.skills
        .filter((s) => !q || [s.name, s.description, s.note, s.purpose, s.owner, ...s.tags].join(' ').toLowerCase().includes(q))
        .filter((s) => !onlyProblems || problems(s).length > 0)
      return { total: hits.length, scannedAt: map.scannedAt, updatesCheckedAt: map.checkedAt || null, skills: hits.slice(0, limit).map((s) => summary(map, s)) }
    }),
    tool('skill_map_get', '读技能地图里一个技能的详情：每份副本的位置、修改时间、文件数和脚本数、更新检查结果，以及它和其他技能的关系（属于谁、下面有谁、提到谁、被谁提到）。', {
      name: { type: 'string', description: '技能名' },
    }, ['name'], async ({ name }) => {
      const map = await skillMap.map()
      const s = map.skills.find((x) => x.name === name) ?? map.skills.find((x) => x.name.toLowerCase() === name.trim().toLowerCase())
      if (!s) throw new Error(`技能地图里没有 ${name}；先用 skill_map_search 查名字`)
      const agentName = (id) => map.agents.find((a) => a.id === id)?.name ?? id
      return {
        ...summary(map, s),
        source: s.source || null,
        copies: s.copies.map((c) => ({
          path: c.path, places: c.places.map((p) => (p.agent ? agentName(p.agent) : `项目 ${p.project}`)), modified: c.mtime,
          files: c.files, scripts: c.scripts, voraAgentUses: c.vora, update: c.update ? { state: c.update.state, changed: c.update.changed, added: c.update.added, removed: c.update.removed, missing: c.update.missing, why: c.update.why } : null,
        })),
        belongsTo: s.parent || null,
        contains: map.skills.filter((x) => x.parent === s.id).map((x) => x.name),
        mentions: s.refs,
        mentionedBy: map.skills.filter((x) => x.refs.includes(s.id)).map((x) => x.name),
      }
    }),
  ]
}
