/** 本地生成 page calls. The App returns its existing `{ ok, value | error }` envelope. */
type Empty = Record<string, never>
type Id = { id: string }
type Stream = { streamId: string }
type Settings = { comfyuiUrl: string; comfyuiDir: string; telaBin: string; telaModelsDir: string; assetsDir: string }
type Operation<T> = [T, { ok: true; value: unknown } | { ok: false; error: { code: string; message: string; details: Record<string, unknown> } }]
export interface WinAigcCalls {
  'win-aigc/status/get': Operation<Empty>
  'win-aigc/doctor/run': Operation<Empty>
  'win-aigc/options/get': Operation<Empty>
  'win-aigc/models/folder': Operation<{ engine: 'comfyui' | 'tela'; category: string }>
  'win-aigc/loras/sample': Operation<{ name: string; asset_id: string }>
  'win-aigc/settings/get': Operation<Empty>
  'win-aigc/settings/update': Operation<{ values: Partial<Settings> }>
  'win-aigc/jobs/submit': Operation<{ request_id: string; workflow_id: string; prompt?: string; params?: Record<string, unknown>; inputs?: Record<string, string>; source?: Record<string, unknown> }>
  'win-aigc/batches/list': Operation<{ cursor?: string; limit?: number }>
  'win-aigc/jobs/list': Operation<{ since?: number; status?: string | string[]; batch_id?: string; limit?: number }>
  'win-aigc/jobs/get': Operation<Id>
  'win-aigc/jobs/cancel': Operation<Id>
  'win-aigc/jobs/retry': Operation<Id & { request_id?: string; new_seed?: boolean }>
  'win-aigc/queue/pause': Operation<Empty>
  'win-aigc/queue/resume': Operation<Empty>
  'win-aigc/engines/release': Operation<Id>
  'win-aigc/assets/folder': Operation<Empty>
  'win-aigc/assets/list': Operation<{ kind?: '' | 'image' | 'video'; q?: string; workflow_id?: string; lora?: string; ratio?: string; source?: 'me' | 'vora'; origin?: 'generated' | 'imported'; since?: number; until?: number; deleted?: 'exclude' | 'include' | 'only'; cursor?: string; limit?: number }>
  'win-aigc/assets/get': Operation<Id & { include_deleted?: boolean }>
  'win-aigc/assets/import': Operation<{ data: string; media_type?: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/bmp' }>
  'win-aigc/assets/delete': Operation<Id>
  'win-aigc/assets/restore': Operation<Id>
  'win-aigc/assets/reveal': Operation<Id>
  'win-aigc/media/open': [{ path: string; range?: string }, { status: number; headers?: Record<string, string>; streamId?: string }]
  'win-aigc/media/read': [Stream, { done: boolean; data?: string }]
  'win-aigc/media/close': [Stream, Empty]
}
