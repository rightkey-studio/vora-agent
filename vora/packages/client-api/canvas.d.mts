type Empty = Record<string, never>
/** Names one file for good. `pictureSource` turns it into the address a page shows. */
export type CanvasAsset = { kind: 'upload' | 'generation' | 'character' | 'case'; id: string; file: string; video: boolean }
export type CanvasProject = { id: string; name: string; updatedAt: number; canvasIds: string[]; cover: CanvasAsset[]; system: boolean }
/** `url` is where the canvas opens on the website. */
export type Canvas = { id: string; projectId: string; name: string; cover: CanvasAsset[]; url: string }
export type CanvasNode = { id: string; type: string; title: string; text: string; asset: CanvasAsset | null; width: number | null; height: number | null }
export type CanvasPreview = { canvasId: string; nodes: CanvasNode[]; states: Record<string, 'running' | 'failed' | 'waiting'> }
export type CanvasFile = { kind: string; id: string; name: string; type: string; asset: CanvasAsset | null; width: number | null; height: number | null; durationMs: number | null; createdAt: number }
/** A picture inside a subject. An unnamed one goes by the section it is kept in. */
export type CanvasSubjectPicture = { id: string; subjectId: string; name: string; asset: CanvasAsset }
export type CanvasFolder = { id: string; name: string; parentId: string | null }
export type CanvasSubject = { id: string; name: string; type: string; cover: CanvasAsset | null }
/** The same words in both languages; one that is missing repeats the other. */
export type CanvasWords = { zh: string; en: string }
export type CanvasCaseFile = { asset: CanvasAsset; width: number | null; height: number | null }
/** A published work of 精选. `{{…}}` in a prompt marks what is meant to be replaced. `crop` is the part of the cover a card shows, in fractions. */
export type CanvasCase = {
  id: string; kind: 'image' | 'video'; title: CanvasWords; author: string; likes: number; liked: boolean; favorited: boolean
  cover: string; crop: { x: number; y: number; w: number; h: number } | null; works: { prompt: CanvasWords; files: CanvasCaseFile[] }[]
}
type Page = { cursor: string | null }

export interface CanvasCalls {
  'canvas/projects/list': [Empty, { projects: CanvasProject[] }]
  'canvas/projects/create': [{ clientToken: string; name: string; canvasName: string }, { project: CanvasProject; canvas: Canvas }]
  'canvas/projects/rename': [{ projectId: string; name: string }, { project: CanvasProject }]
  'canvas/canvases/list': [{ projectId: string }, { canvases: Canvas[] }]
  'canvas/canvases/create': [{ projectId: string; clientToken: string; name: string }, { canvas: Canvas }]
  'canvas/canvases/rename': [{ canvasId: string; name: string }, { canvas: Canvas }]
  'canvas/canvases/preview': [{ canvasId: string; width: number }, CanvasPreview]
  'canvas/files/list': [{ type?: string; projectId?: string; keyword?: string; cursor?: string }, Page & { files: CanvasFile[] }]
  'canvas/texts/read': [{ textId: string }, { text: string }]
  'canvas/folders/list': [Empty, { folders: CanvasFolder[] }]
  'canvas/folders/items': [{ folderId: string; cursor?: string }, Page & { items: ({ file: CanvasFile } | { subject: CanvasSubject })[] }]
  'canvas/subjects/list': [{ type?: string; keyword?: string; cursor?: string }, Page & { subjects: CanvasSubject[] }]
  'canvas/subjects/read': [{ subjectId: string }, { pictures: CanvasSubjectPicture[] }]
  'canvas/cases/list': [{ kind: 'image' | 'video'; industry?: string; keyword?: string; favorites?: boolean; cursor?: string }, Page & { cases: CanvasCase[] }]
  'canvas/cases/industries': [{ kind: 'image' | 'video'; keyword?: string; favorites?: boolean }, { industries: { code: string; name: CanvasWords; count: number }[] }]
  'canvas/cases/like': [{ caseId: string; on: boolean }, { case: CanvasCase }]
  'canvas/cases/favorite': [{ caseId: string; on: boolean }, { case: CanvasCase }]
  'canvas/media/open': [{ path: string; range?: string }, { status: number; headers?: Record<string, string>; streamId?: string }]
  'canvas/media/read': [{ streamId: string }, { done: boolean; data?: string }]
  'canvas/media/close': [{ streamId: string }, Empty]
}
