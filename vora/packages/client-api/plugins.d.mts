type LocalizedText = string | { readonly en: string; readonly [locale: string]: string }
type PluginMeta = { title?: LocalizedText; description?: LocalizedText; icon?: string; error?: string }
type PluginFiberPhase = 'pending' | 'loading' | 'active' | 'failed' | 'unloading' | null
type BuiltinReadOnlyReason = 'management-required' | 'unaddressable' | 'core-required' | null
type PluginInfo = { id: string; package: string; version: string; enabled: boolean; revision: string; config: Record<string, unknown> }
type Bundle = { issue: 'activation-failed' | 'startup-interrupted' | null; name: string; version: string; enabled: boolean; active: boolean }
type BuiltinPlugin = {
  entryId: string
  moduleName: string
  name: string
  enabled: boolean
  active: boolean
  fiberPhase: PluginFiberPhase
  diagnostic?: string
  meta?: PluginMeta
  manageable: boolean
  readOnlyReason: BuiltinReadOnlyReason
}
type AgentPresetRow = {
  entryId: string | null
  moduleName: string
  enabled: boolean | 'conditional'
  condition?: string
  fiberPhase: PluginFiberPhase
  meta?: PluginMeta
}
type AgentPresetGroup = {
  id: string
  name?: string
  isDefault: boolean
  broken?: string
  rows: AgentPresetRow[]
}
type Catalog = { plugins: PluginInfo[]; extensions: Bundle[]; builtins: BuiltinPlugin[]; agentPresets: AgentPresetGroup[] }
type Change = { restart: boolean; name: string }
type Candidate = { name: string; version: string; digest: string; compatible: true } | { compatible: false; reason: string }
export interface PluginCalls {
  'plugins/catalog': [Record<string, never>, Catalog]
  'plugins/inspect': [{ path: string }, Candidate]
  'plugins/install': [{ path: string; digest: string }, Change]
  'plugins/remove': [{ name: string }, Change]
  'plugins/toggle': [{ name: string; enabled: boolean }, Change]
  'plugins/config': [{ plugin: string; revision: string; config: Record<string, string | number | boolean | null> }, { plugins: PluginInfo[] }]
  'plugins/context': [{ channel: '/dsh-news' | '/dsh-call' | '/dsh-assistant'; method: 'context/preview' | 'context/usage'; payload: { date?: string; model?: string; callId?: string } }, Record<string, unknown>]
}
export const pluginOperations: Record<keyof PluginCalls, (payload: unknown) => boolean>
export const pluginExamples: { [K in keyof PluginCalls]: PluginCalls[K][0] }
