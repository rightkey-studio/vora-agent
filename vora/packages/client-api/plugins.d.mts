type PluginInfo = { id: string; package: string; version: string; enabled: boolean; revision: string; config: Record<string, unknown> }
type Bundle = { issue: 'activation-failed' | 'startup-interrupted' | null; name: string; version: string; enabled: boolean; active: boolean }
type Catalog = { plugins: PluginInfo[]; extensions: Bundle[]; builtins: { name: string; enabled: boolean }[] }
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
