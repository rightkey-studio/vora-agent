/** Renderer-facing calls use the existing content plugin envelope. */
type Empty = Record<string, never>
type Source = { platform: 'douyin' | 'xiaohongshu' }
type Works = Source & ({ scope: 'favorites' | 'likes' } | { scope: 'folder'; folderId: string })
type Item = { id: string }
type Stream = { streamId: string }
type Operation<T> = [T, { ok: true; value: unknown } | { ok: false; error: { code: string; message: string; details: Record<string, unknown> } }]
export interface ContentCalls {
  'content/social/status': Operation<Empty>
  'content/social/connect': Operation<Source>
  'content/social/open-window': Operation<Source>
  'content/social/cancel-auth': Operation<Source>
  'content/social/verify': Operation<Source>
  'content/social/disconnect': Operation<Source>
  'content/social/folders': Operation<Source & { cursor?: string }>
  'content/social/works': Operation<Works & { cursor?: string }>
  'content/social/refresh': Operation<Works>
  'content/social/detail': Operation<Source & Item>
  'content/social/capture': Operation<Source & Item & { projectId?: string }>
  'content/parse/records': Operation<Empty>
  'content/parse/submit': Operation<{ text: string }>
  'content/parse/stop': Operation<Item>
  'content/parse/reread': Operation<Item>
  'content/parse/delete': Operation<{ ids: string[] }>
  'content/parse/export': Operation<{ files: (Item & { media: number; variant: number })[] }>
  'content/parse/reveal': Operation<{ path: string }>
  'content/parse/tiktok-status': Operation<Empty>
  'content/parse/tiktok-login': Operation<Empty>
  'content/parse/tiktok-logout': Operation<Empty>
  'content/media/open': [{ path: string; range?: string }, { status: number; headers?: Record<string, string>; streamId?: string }]
  'content/media/read': [Stream, { done: boolean; data?: string }]
  'content/media/close': [Stream, Empty]
}
export const contentOperations: Record<keyof ContentCalls, (value: unknown) => boolean>
export const contentExamples: { [K in keyof ContentCalls]: ContentCalls[K][0] }
