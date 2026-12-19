type Empty = Record<string, never>
type AgentId = 'claude' | 'agents' | 'vora' | 'codex' | 'cursor' | 'gemini' | 'openclaw'
type Settings = { projectRoots: string; ownOrgs: string }
type Marks = { purpose?: string; owner?: string; note?: string; tags?: string[]; addTag?: string }
type Operation<Input> = [Input, { ok: true; value: unknown } | { ok: false; error: { code: string; message: string; details?: Record<string, unknown> } }]

export interface SkillMapCalls {
  'skill-map/map/get': Operation<Empty>
  'skill-map/map/scan': Operation<Empty>
  'skill-map/updates/check': Operation<Empty>
  'skill-map/progress/get': Operation<Empty>
  'skill-map/trash/list': Operation<Empty>
  'skill-map/settings/get': Operation<Empty>
  'skill-map/settings/update': Operation<{ values: Partial<Settings> }>
  'skill-map/skills/text': Operation<{ path: string }>
  'skill-map/marks/save': Operation<{ ids: string[]; set: Marks }>
  'skill-map/skills/place': Operation<{ ids: string[]; agent: AgentId; on: boolean }>
  'skill-map/skills/remove': Operation<{ ids: string[] }>
  'skill-map/skills/upgrade': Operation<{ ids: string[] }>
  'skill-map/trash/restore': Operation<{ id: string }>
  'skill-map/source/probe': Operation<{ source: string }>
  'skill-map/skills/install': Operation<{ id: string; names: string[]; agents: AgentId[] }>
}
