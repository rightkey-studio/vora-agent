/** 画布 operations over the user's cloud data. Pages receive the fields named here, never Vora's raw answer. */
import { canvasOperations } from '../../../packages/client-api/canvas.mjs'
import { createMediaStreams } from '../../host/media.mjs'
import { failure } from '../../host/state.mjs'
import { createBoard } from './board.mjs'
import { createDownloads } from './downloads.mjs'
import { createPictures } from './pictures.mjs'
import { createThumbnails } from './thumbnails.mjs'
import { createUploads } from './uploads.mjs'
import { canvasAddress, createVora, sharedAddress } from './vora.mjs'

const PAGE = 60
const PROJECT_PAGE = 100
// A list this long is drawn whole; the guard only ends a cursor that never runs out.
const PROJECT_PAGES = 50

const text = value => typeof value === 'string' ? value : ''
const number = value => Number.isFinite(value) && value > 0 ? value : null
const list = value => Array.isArray(value) ? value : []
const path = value => encodeURIComponent(value)

function query(values) {
  const pairs = Object.entries(values).filter(([, value]) => value !== undefined && value !== '')
  return pairs.length ? '?' + new URLSearchParams(pairs) : ''
}

/** @returns {object | null} How Vora signs this file, or null for one it does not sign for its owner (a text, an old exhibit). */
function asset(dto, video = false) {
  if (!dto?.id) return null
  const shown = { file: dto.id, video: video || text(dto.content_type).startsWith('video/') }
  if (dto.character_id) return { kind: 'character', id: dto.character_id, ...shown }
  if (dto.kind === 'upload') return { kind: 'upload', id: dto.id, ...shown }
  if (dto.kind === 'generation' && dto.generation_id) return { kind: 'generation', id: dto.generation_id, ...shown }
  return null
}

const cover = dto => list(dto.cover).map(item => asset(item)).filter(Boolean)
const project = dto => ({ id: dto.project_id, name: text(dto.name), updatedAt: dto.updated_at, canvasIds: list(dto.canvas_ids), cover: cover(dto),
  // 快速创作 belongs to the account itself: listed with the others, never renamed.
  system: Boolean(dto.system) })
const file = dto => ({
  kind: dto.kind, id: dto.id, name: text(dto.name), type: dto.media_type, asset: asset(dto.asset, dto.media_type === 'video'),
  width: number(dto.width), height: number(dto.height), durationMs: number(dto.duration_ms), createdAt: dto.created_at,
})
const subject = dto => ({
  id: dto.character_id, name: text(dto.name), type: dto.type,
  cover: dto.cover ? { kind: 'character', id: dto.character_id, file: dto.cover.id, video: false } : null,
})
/** The library file behind a picture of a subject, as a canvas node keeps it. */
const stored = dto => dto?.kind === 'upload' ? { kind: 'upload', id: dto.id } : dto?.kind === 'generation' && dto.generation_id ? { kind: 'generation', id: dto.id, generation_id: dto.generation_id } : null
const words = (zh, en) => ({ zh: text(zh) || text(en), en: text(en) || text(zh) })
const crop = box => box?.w > 0 && box.h > 0 ? { x: box.x || 0, y: box.y || 0, w: box.w, h: box.h } : null
/** @returns {object | null} A work of 精选, or null for one without files. */
function featured(dto) {
  const works = list(dto.works).map(work => ({
    prompt: words(work.prompt, work.prompt_en),
    files: list(work.files).map(item => ({
      asset: { kind: 'case', id: dto.case_id, file: item.file_id, video: text(item.content_type).startsWith('video/') }, width: number(item.width), height: number(item.height),
    })),
  })).filter(work => work.files.length)
  if (!works.length) return null
  const files = works.flatMap(work => work.files.map(item => item.asset.file))
  const covered = files.includes(dto.cover_file_id)
  return {
    id: dto.case_id, kind: dto.kind, title: words(dto.title, dto.title_en), author: text(dto.author_name), works,
    cover: covered ? dto.cover_file_id : files[0], crop: covered ? crop(dto.cover_crop) : null,
    likes: number(dto.likes) ?? 0, liked: Boolean(dto.liked), favorited: Boolean(dto.favorited),
  }
}
const node = ({ id, type, data = {} }) => ({
  id, type, title: text(data.title), text: text(data.text), asset: asset(data.asset, data.media_type === 'video'),
  width: number(data.width), height: number(data.height),
})

/**
 * @param {object} options
 * @param {object} options.account Who is signed in and their interface token (token.mjs).
 * @param {string} [options.origin] Vora web origin.
 * @param {typeof globalThis.fetch} [options.fetch] Transport, replaced in tests.
 * @param {string} [options.folder] Where thumbnails are kept between runs.
 * @param {(event: object) => void} [options.emit] Sends `canvas.board` and `canvas.transfer` events to the page.
 * @param {(name: string) => Promise<string | null>} [options.choosePath] Asks where a download goes, with a name to start from.
 * @param {(words: string, picture: Uint8Array) => Promise<void>} [options.copy] Puts a PNG beside the words on the clipboard, unless something else was copied since.
 * @param {() => () => void} [options.lease] Holds back an update of the app while a file is sent; returns what lets go.
 * @returns {Function & { accountChanged(change: { owner: string | null }): void, uploading(): number, settle(): Promise<void>, close(): void }} Handler for `canvasOperations`.
 *   `accountChanged` removes what is kept of anyone else. `uploading` is how many files are being sent. `settle`, before `close`, lets an open canvas write what is still due.
 */
export function createCanvas({ account, folder, emit = () => {}, follow, settle, choosePath = async () => null, copy = async () => {}, lease, still, ...transport }) {
  const canvas = dto => ({ id: dto.canvas_id, projectId: dto.project_id, name: text(dto.name), cover: cover(dto),
    url: canvasAddress(dto.project_id, dto.canvas_id, transport.origin) })
  const vora = createVora({ account, ...transport })
  const disk = folder ? createThumbnails(folder) : null
  const pictures = createPictures({ vora, disk, ...transport })
  const board = createBoard({ vora, canvas, emit, follow, settle })
  const media = createMediaStreams(pictures, 'canvas')
  const uploads = createUploads({ vora, lease, still, ...transport })
  const downloads = createDownloads({ pictures, choosePath, emit, still, retries: transport.retries })

  // What a canvas that was never shared starts from is Vora's own choice for the website.
  const shared = dto => ({ on: Boolean(dto?.on), link: dto?.token ? sharedAddress(dto.token, transport.origin) : null,
    prompt: dto?.allow_prompt ?? true, download: dto?.allow_download ?? false, clone: dto?.allow_clone ?? true })

  const react = kind => async ({ caseId, on }, signal) => ({
    case: featured((await vora.request('/cases/' + path(caseId) + '/' + kind, { method: on ? 'PUT' : 'DELETE', signal })).case),
  })

  const actions = {
    async 'projects/list'(_, signal) {
      const projects = []
      let cursor
      for (let page = 0; page < PROJECT_PAGES; page++) {
        const answer = await vora.request('/projects' + query({ limit: PROJECT_PAGE, cursor }), { signal })
        projects.push(...list(answer.projects).map(project))
        cursor = answer.next_cursor
        if (!cursor) break
      }
      return { projects }
    },
    // A project always opens on a canvas, so the first one is made with it. Its token follows from the project:
    // asking again after a lost answer finds both instead of making two.
    async 'projects/create'({ clientToken, name, canvasName }, signal) {
      const made = await vora.request('/projects', { method: 'POST', body: { client_token: clientToken, name: name.trim() }, signal })
      const first = await addCanvas(made.project.project_id, 'first:' + made.project.project_id, canvasName, signal)
      return { project: { ...project(made.project), canvasIds: [first.id] }, canvas: first }
    },
    async 'projects/rename'({ projectId, name }, signal) {
      const { project: current } = await vora.request('/projects/' + path(projectId), { signal })
      const saved = await vora.request('/projects/' + path(projectId), { method: 'PATCH', body: { base_revision: current.revision, name: name.trim() }, signal })
      return { project: project(saved.project) }
    },
    async 'canvases/list'({ projectId }, signal) {
      return { canvases: list((await vora.request('/projects/' + path(projectId) + '/canvases', { signal })).canvases).map(canvas) }
    },
    async 'canvases/create'({ projectId, clientToken, name }, signal) {
      return { canvas: await addCanvas(projectId, clientToken, name, signal) }
    },
    async 'canvases/rename'({ canvasId, name }, signal) {
      return { canvas: canvas((await vora.request('/canvases/' + path(canvasId), { method: 'PATCH', body: { name: name.trim() }, signal })).canvas) }
    },
    /** For good, with its history. The files on it stay in the library. */
    async 'canvases/delete'({ canvasId }, signal) {
      await vora.request('/canvases/' + path(canvasId), { method: 'DELETE', signal })
      return {}
    },
    async 'share/read'({ canvasId }, signal) {
      const answer = await vora.request('/canvases/' + path(canvasId) + '/public', { signal })
      return { share: { allowed: Boolean(answer.can_share), ...shared(answer.public) } }
    },
    async 'share/set'({ canvasId, on, prompt, download, clone }, signal) {
      const answer = await vora.request('/canvases/' + path(canvasId) + '/public', { method: 'PUT', body: { on, allow_prompt: prompt, allow_download: download, allow_clone: clone }, signal })
      return { share: shared(answer.public) }
    },
    async 'canvases/preview'({ canvasId, width }, signal) {
      const { canvas: { nodes }, files, states } = await vora.request('/canvases/' + path(canvasId) + '/preview' + query({ thumbnail_width: width }), { signal })
      pictures.keep(list(files))
      return { canvasId, nodes: list(nodes).map(node), states: states ?? {} }
    },
    async 'files/list'({ type, projectId, keyword, cursor }, signal) {
      const answer = await vora.request('/materials' + query({ media_type: type, project_id: projectId, keyword: keyword?.trim(), cursor, limit: PAGE }), { signal })
      return { files: list(answer.materials).map(file), cursor: answer.next_cursor ?? null }
    },
    async 'texts/read'({ textId }, signal) {
      return { text: text((await vora.request('/materials/text/' + path(textId), { signal })).material?.text?.body) }
    },
    async 'folders/list'(_, signal) {
      return { folders: list((await vora.request('/folders', { signal })).folders)
        .map(dto => ({ id: dto.folder_id, name: text(dto.name), parentId: dto.parent_id ?? null })) }
    },
    async 'folders/items'({ folderId, cursor }, signal) {
      const answer = await vora.request('/folders/' + path(folderId) + '/members' + query({ cursor, limit: PAGE }), { signal })
      return { cursor: answer.next_cursor ?? null, items: list(answer.members)
        .map(item => item.subject ? { subject: subject(item.subject) } : item.material ? { file: file(item.material) } : null).filter(Boolean) }
    },
    async 'folders/create'({ clientToken, name, parentId }, signal) {
      const { folder } = await vora.request('/folders', { method: 'POST', body: { client_token: clientToken, name: name.trim(), ...(parentId && { parent_id: parentId }) }, signal })
      return { folder: { id: folder.folder_id, name: text(folder.name), parentId: folder.parent_id ?? null } }
    },
    /** Puts a file into a folder, or takes it out. The file itself stays in the library either way. */
    async 'folders/put'({ folderId, kind, id, on }, signal) {
      await vora.request('/folders/' + path(folderId) + '/members/' + kind + '/' + path(id), { method: on ? 'PUT' : 'DELETE', signal })
      return {}
    },
    async 'files/copy'({ words, bytes }) { await copy(words, bytes); return {} },
    async 'files/read'({ kind, id }, signal) {
      const { material, locations } = (await vora.request('/materials/' + kind + '/' + path(id), { signal })).material
      return { file: file(material), favorite: Boolean(material.favorite), folders: list(locations).filter(place => place.kind === 'folder').map(place => place.id) }
    },
    async 'files/favorite'({ kind, id, on }, signal) {
      await vora.request('/favorites/' + kind + '/' + path(id), { method: on ? 'PUT' : 'DELETE', signal })
      return {}
    },
    async 'subjects/list'({ type, keyword, cursor }, signal) {
      const answer = await vora.request('/characters' + query({ type, keyword: keyword?.trim(), cursor, limit: PAGE }), { signal })
      return { subjects: list(answer.characters).map(subject), cursor: answer.next_cursor ?? null }
    },
    async 'subjects/read'({ subjectId }, signal) {
      const { sections, content } = (await vora.request('/characters/' + path(subjectId), { signal })).character
      return { pictures: list(sections).flatMap(section => list(content?.[section.id]?.items).map(item => ({
        id: item.id, subjectId, name: text(item.name) || text(section.name), asset: { kind: 'character', id: subjectId, file: item.id, video: false },
        width: number(item.width), height: number(item.height), stored: stored(item.asset),
      }))) }
    },
    // What is marked 18+ is left out by Vora unless it is asked for, and nothing here asks.
    async 'cases/list'({ kind, industry, keyword, favorites, cursor }, signal) {
      const page = Number(cursor ?? 1)
      if (!Number.isInteger(page) || page < 1) throw failure('invalid-argument')
      const answer = await vora.request('/cases' + query({ kind, industry, keyword: keyword?.trim(), favorites: favorites ? 1 : undefined, page, page_size: PAGE }), { signal })
      return { cases: list(answer.cases).map(featured).filter(Boolean), cursor: page * PAGE < answer.total ? String(page + 1) : null }
    },
    async 'cases/industries'({ kind, keyword, favorites }, signal) {
      const { taxa } = await vora.request('/case-taxonomy' + query({ counts: 1, kind, keyword: keyword?.trim(), favorites: favorites ? 1 : undefined }), { signal })
      return { industries: list(taxa).filter(taxon => taxon.type === 'industry' && taxon.enabled).sort((a, b) => a.sort_order - b.sort_order)
        .map(taxon => ({ code: taxon.code, name: words(taxon.name, taxon.name_en), count: number(taxon.count) ?? 0 })) }
    },
    'cases/like': react('like'),
    'cases/favorite': react('favorite'),
    ...board.actions,
    ...uploads.actions,
    ...downloads.actions,
  }

  async function addCanvas(projectId, clientToken, name, signal) {
    return canvas((await vora.request('/projects/' + path(projectId) + '/canvases', { method: 'POST', body: { client_token: clientToken, name: name.trim() }, signal })).canvas)
  }

  async function request(operation, payload, signal = new AbortController().signal) {
    signal.throwIfAborted()
    if (!Object.hasOwn(canvasOperations, operation) || !canvasOperations[operation](payload)) throw failure('invalid-argument')
    if (operation.startsWith('canvas/media/')) return media(operation, payload, signal)
    vora.owner()
    return actions[operation.slice('canvas/'.length)](payload, signal)
  }
  return Object.assign(request, {
    accountChanged({ owner }) {
      board.close()
      uploads.close(owner)
      disk?.account(owner)
    },
    uploading: uploads.count,
    settle: board.settle,
    close() {
      board.close()
      uploads.close()
      media.closeAll()
    },
  })
}
