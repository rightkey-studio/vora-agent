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
export type CanvasSubjectPicture = { id: string; subjectId: string; name: string; asset: CanvasAsset; width: number | null; height: number | null
  /** The file of the library behind it, as a canvas node keeps it; null when there is none. */
  stored: { kind: 'upload' | 'generation'; id: string; generation_id?: string } | null }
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
/** A node or link as Vora stores it. The page keeps the fields it does not know and writes them back. */
export type CanvasBoardNode = { id: string; type: string; position: { x: number; y: number }; data?: Record<string, any>; [field: string]: any }
export type CanvasBoardEdge = { id: string; source: string; target: string; [field: string]: any }
export type CanvasBoardChange = { op: string; [field: string]: any }
export type CanvasBoardEvent = { revision: number; kind: string; changes: CanvasBoardChange[] }
/** A run of a generation node or an image tool, under Vora's own field names. */
export type CanvasRun = { status: string; [field: string]: any }
/** Sent to the page while a canvas is followed. `ended` is the last one. */
/** `leaving`: the app is about to quit; the page writes what is due and answers with `canvas/board/settled`. */
export type CanvasBoardMessage = { type: 'canvas.board'; kind: 'leaving' } | { type: 'canvas.board'; canvasId: string } & (
  { kind: 'event'; event: CanvasBoardEvent & { actor: { kind: string; id: string } | null } } | { kind: 'presence'; presence: Record<string, any> } | { kind: 'ended'; code: string })
/** A file of a generation. For a video `role` says what it is there. */
export type CanvasInput = { kind: 'upload' | 'generation'; id: string; generationId?: string; role?: 'first_frame' | 'last_frame' | 'edit_video' | 'reference_image' | 'reference_video' | 'reference_audio' }
export type CanvasVideoMode = 'reference' | 'frames' | 'edit'
/** `amount` is what is held, `list` what it would be without a discount. A video's unit is a second: `seconds` are those made, `referenceSeconds` those of the videos given. */
export type CanvasQuote = { amount: number; list: number; breakdown: { unit: string; unitAmount: number; unitList: number; rate: number | null; count: number; conditions: Record<string, string>
  references: number; referenceAmount: number; seconds: number; referenceSeconds: number; prices: { conditions: Record<string, string>; amount: number; rate: number | null; referenceAmount: number }[] } | null }
/** A refusal is certain: nothing was made or charged. A failed call says neither; sending the same token again is safe. */
export type CanvasSubmission = { generation: CanvasRun; refusal?: undefined } | { generation?: undefined; refusal: { reason: string; [field: string]: any } }
/** A setting an image tool declares. An empty `default` leaves it to the tool; it counts only while each setting in `when` has that value. */
export type CanvasToolParameter = { name: string; kind: 'enum' | 'bool' | 'number'; values: string[]; min: number; max: number; step: number; default: string; when: Record<string, string> }
export type CanvasTool = { tool: string; available: boolean; charged: boolean; parameters: CanvasToolParameter[] }
type Refused = { refusal: { reason: string; [field: string]: any } }
/** How far a download is: bytes of one file, with `total` null while unknown, or files of an archive. */
export type CanvasTransfer = { type: 'canvas.transfer'; transferId: string; done: number; total: number | null }
/** A file of the library by what it is there, whatever shows it. */
export type CanvasMaterial = { kind: 'upload' | 'generation' | 'text'; id: string }
type Page = { cursor: string | null }
/** Whether anyone with the link may open a canvas, and what they may do there. `allowed`: whether this account may share at all. `link` is null until it was open once. */
export type CanvasShare = { allowed: boolean; on: boolean; link: string | null; prompt: boolean; download: boolean; clone: boolean }

export interface CanvasCalls {
  'canvas/projects/list': [Empty, { projects: CanvasProject[] }]
  'canvas/projects/create': [{ clientToken: string; name: string; canvasName: string }, { project: CanvasProject; canvas: Canvas }]
  'canvas/projects/rename': [{ projectId: string; name: string }, { project: CanvasProject }]
  'canvas/canvases/list': [{ projectId: string }, { canvases: Canvas[] }]
  'canvas/canvases/create': [{ projectId: string; clientToken: string; name: string }, { canvas: Canvas }]
  'canvas/canvases/rename': [{ canvasId: string; name: string }, { canvas: Canvas }]
  'canvas/canvases/delete': [{ canvasId: string }, Empty]
  'canvas/canvases/preview': [{ canvasId: string; width: number }, CanvasPreview]
  'canvas/share/read': [{ canvasId: string }, { share: CanvasShare }]
  'canvas/share/set': [{ canvasId: string; on: boolean; prompt: boolean; download: boolean; clone: boolean }, { share: Omit<CanvasShare, 'allowed'> }]
  'canvas/board/read': [{ canvasId: string }, { canvas: Canvas; revision: number; nodes: CanvasBoardNode[]; edges: CanvasBoardEdge[]; viewport: { x: number; y: number; zoom: number } | null; history: string }]
  'canvas/board/commit': [{ canvasId: string; ops: CanvasBoardChange[]; viewport?: { x: number; y: number; zoom: number } }, { event: CanvasBoardEvent | null }]
  'canvas/board/history': [{ canvasId: string; history: string }, Empty]
  'canvas/board/results': [{ generations?: string[]; tasks?: string[] }, { generations: CanvasRun[]; tasks: CanvasRun[] }]
  'canvas/board/models': [Empty, { settings: { capabilities?: string; retired_models?: Record<string, string>; enabled?: boolean; paused?: boolean; model?: string; max_references?: number } }]
  'canvas/board/text': [{ canvasId: string; nodeId: string; title: string; body: string }, { text: { id: string; title: string; body: string } }]
  'canvas/board/follow': [{ canvasId: string; after: number }, Empty]
  'canvas/board/unfollow': [{ canvasId: string }, Empty]
  'canvas/board/settled': [Empty, Empty]
  /** For a picture `references` counts the pictures given; for a video `mode` is needed, and `inputs` are the videos given. A refusal says why these videos have no price. */
  'canvas/board/quote': [{ model: string; parameters: Record<string, string>; references?: number; mode?: CanvasVideoMode; inputs?: CanvasInput[] }, (CanvasQuote & { refusal?: undefined }) | { refusal: { reason: string; [field: string]: any } }]
  'canvas/board/generate': [{ canvasId: string; projectId: string; nodeId: string; clientToken: string; model: string; prompt: string; parameters: Record<string, string>; inputs: CanvasInput[]; mode?: CanvasVideoMode }, CanvasSubmission]
  'canvas/board/retry': [{ generationId: string; slot: number; clientToken: string }, CanvasSubmission]
  'canvas/board/tools': [Empty, { tools: CanvasTool[] }]
  /** `width` and `height` are those of the result. */
  'canvas/board/tool-quote': [{ tool: string; source: { kind: 'upload' | 'generation'; id: string }; parameters: Record<string, string> }, (CanvasQuote & { width: number; height: number; refusal?: undefined }) | Refused]
  /** As with a generation, a refusal is certain and the same token makes one run. */
  'canvas/board/tool-run': [{ canvasId: string; projectId: string; nodeId: string; clientToken: string; tool: string; source: { kind: 'upload' | 'generation'; id: string }; parameters: Record<string, string> }, { task: CanvasRun; refusal?: undefined } | (Refused & { task?: undefined })]
  /** Bytes the account may still store; null without a limit. */
  'canvas/board/room': [Empty, { free: number | null }]
  'canvas/board/facts': [{ files: { kind: 'upload' | 'generation'; id: string }[] }, { files: { kind: string; id: string; size: number; type: string }[] }]
  'canvas/uploads/start': [{ name: string; type: string; size: number; width?: number; height?: number; durationMs?: number }, { uploadId: string }]
  'canvas/uploads/send': [{ uploadId: string; bytes: Uint8Array }, Empty]
  'canvas/uploads/finish': [{ uploadId: string }, { asset: { kind: 'upload'; id: string; content_type: string } }]
  'canvas/uploads/cancel': [{ uploadId: string }, Empty]
  'canvas/files/save': [{ transferId: string; path: string; name: string }, { saved: string | null }]
  'canvas/files/pack': [{ transferId: string; files: { path: string; name: string }[]; name: string }, { saved: string | null; packed: number; failed: number }]
  'canvas/files/copy': [{ words: string; bytes: Uint8Array }, Empty]
  'canvas/files/read': [CanvasMaterial, { file: CanvasFile; favorite: boolean; folders: string[] }]
  'canvas/files/favorite': [CanvasMaterial & { on: boolean }, Empty]
  'canvas/files/list': [{ type?: string; projectId?: string; keyword?: string; cursor?: string }, Page & { files: CanvasFile[] }]
  'canvas/texts/read': [{ textId: string }, { text: string }]
  'canvas/folders/list': [Empty, { folders: CanvasFolder[] }]
  'canvas/folders/items': [{ folderId: string; cursor?: string }, Page & { items: ({ file: CanvasFile } | { subject: CanvasSubject })[] }]
  'canvas/folders/create': [{ clientToken: string; name: string; parentId?: string }, { folder: CanvasFolder }]
  'canvas/folders/put': [CanvasMaterial & { folderId: string; on: boolean }, Empty]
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
