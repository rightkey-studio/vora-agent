import assert from 'node:assert/strict'
import { test } from 'node:test'
import { edgeOut, sameLink } from './edges.mjs'
import { duplicateNodes } from './graph.mjs'
import { resolveModel } from './models.mjs'
import { TOOL_NODE_TYPES, nodeIn, nodeOut } from './nodes.mjs'
import { edgeLive, frameNames, isVideoGen, liveEdges, modeLimits, modesOf, nodeMode, openKinds, progressOf, resolveMode, sourceKind, swapFrames, switchMode, videoLink, videoModes } from './video.mjs'
// A video model as generation settings pass it on: the declaration under /v1/videos plus Vora's own `modes`.
const wan = {
  model: 'wan-3-0-video', display_name: 'Wan 3.0',
  modes: [{ mode: 'reference', max_images: 3, max_videos: 1, max_audios: 5, max_total: 3 }, { mode: 'frames', max_images: 2 }],
  operations: { '/v1/videos': { parameters: {
    aspect_ratio: { type: 'enum', values: [{ value: 'adaptive' }, { value: '16:9' }, { value: '9:16' }], default: 'adaptive' },
    resolution: { type: 'enum', values: [{ value: '480P' }, { value: '720P' }, { value: '1080P' }], default: '720P' },
    seconds: { type: 'integer', min: 2, max: 30, default: 5 },
    audio: { type: 'boolean', default: true },
    watermark: { type: 'boolean', default: false },
  } } },
}
const framesOnly = { model: 'frames-only', modes: [{ mode: 'frames', max_images: 2 }], operations: { '/v1/videos': { parameters: { seconds: { type: 'integer', min: 4, max: 8 } } } } }
const image = { model: 'gpt-image', operations: { '/v1/images/generations': { parameters: {} }, '/v1/images/edits': { parameters: {} } } }
const settings = { enabled: true, model: 'gpt-image', models: ['gpt-image'], max_references: 4, capabilities: JSON.stringify({ schema_version: 1, models: [image, wan, framesOnly] }) }

test('the modes are the model\'s, in its order; a mode it lacks falls to its first', () => {
  const entry = resolveModel(settings, 'wan-3-0-video', 'video')
  assert.deepEqual(modesOf(entry).map(item => item.mode), ['reference', 'frames'])
  assert.equal(resolveMode(entry, 'frames'), 'frames')
  assert.equal(resolveMode(entry, ''), 'reference')
  assert.equal(resolveMode(resolveModel(settings, 'frames-only', 'video'), 'reference'), 'frames')
  // A declaration without modes reads as the server's preset; unknown modes are left out.
  assert.deepEqual(modesOf({ operations: { '/v1/videos': {} } }).map(item => item.mode), ['reference', 'frames'])
  assert.deepEqual(modesOf({ operations: { '/v1/videos': {} }, modes: [{ mode: 'extend' }, { mode: 'frames' }, { mode: 'frames' }] }).map(item => item.mode), ['frames'])
  assert.deepEqual(modesOf(image), [])
  assert.deepEqual(modeLimits(entry, 'reference'), { images: 3, videos: 1, audios: 5, total: 3 })
  assert.deepEqual(modeLimits(entry, 'frames'), { images: 2, videos: 0, audios: 0, total: 2, first: 'optional', last: 'optional' })
})

test('a video node is a generation node whose draft says so and names its mode', () => {
  const node = { id: 'v', type: 'generate', data: { draft: { output: 'video', model: 'frames-only', mode: 'reference' } } }
  assert.equal(isVideoGen(node), true)
  assert.equal(isVideoGen({ type: 'generate', data: { draft: { mode: 'frames', parameters: { quality: 'high' } } } }), false)
  assert.equal(isVideoGen({ type: 'text', data: { draft: { output: 'video', mode: 'frames' } } }), false)
  // Stored as 参考, but its model only has 首尾帧: it is in 首尾帧. Before the models are read, the stored one.
  assert.equal(nodeMode(node, settings), 'frames')
  assert.equal(nodeMode(node, null), 'reference')
})

test('the canvas stores a video draft, each mode\'s prompt, and what a media node\'s file is', () => {
  const page = { id: 'v', type: 'generate', position: { x: 1, y: 2 }, data: { draft: { output: 'video', model: 'wan', mode: 'reference', parameters: { seconds: '8' }, segments: ['视频1里的人抱着', { ref: 'n-img' }], mode_segments: { frames: ['从首帧推到尾帧'], empty: [] } } } }
  const stored = nodeOut(page)
  assert.deepEqual(stored.data.draft, { output: 'video', model: 'wan', mode: 'reference', parameters: { seconds: '8' }, mode_segments: { frames: [{ text: '从首帧推到尾帧' }] }, segments: [{ text: '视频1里的人抱着' }, { node_id: 'n-img' }] })
  assert.deepEqual(nodeIn(stored).data.draft, { output: 'video', model: 'wan', mode: 'reference', parameters: { seconds: '8' }, segments: ['视频1里的人抱着', { ref: 'n-img' }], mode_segments: { frames: ['从首帧推到尾帧'] } })
  // An image node's draft says nothing of output or mode.
  assert.deepEqual(nodeOut({ id: 'g', type: 'generate', position: { x: 0, y: 0 }, data: { draft: { model: 'm', mode: 'frames', segments: ['x'] } } }).data.draft, { model: 'm', segments: [{ text: 'x' }] })
  const clip = { id: 'c', type: 'media', position: { x: 0, y: 0 }, data: { asset: { kind: 'upload', id: 'u1', content_type: 'video/mp4' }, width: 1280, height: 720, video: true, duration_ms: 8000.4 } }
  assert.deepEqual(nodeOut(clip).data, { asset: { kind: 'upload', id: 'u1' }, width: 1280, height: 720, media_type: 'video', duration_ms: 8000 })
  assert.deepEqual(nodeIn(nodeOut(clip)).data, { asset: { kind: 'upload', id: 'u1' }, width: 1280, height: 720, duration_ms: 8000, video: true })
  assert.equal(nodeOut({ ...clip, data: { asset: clip.data.asset, gif: true } }).data.media_type, 'gif')
  assert.equal(nodeIn({ ...clip, data: { asset: clip.data.asset, media_type: 'gif' } }).data.gif, true)
  // A picture writes no type (the server reads none as a picture), and reads back as one.
  assert.equal('media_type' in nodeOut({ ...clip, data: { asset: clip.data.asset, width: 10, height: 10 } }).data, false)
  assert.equal(nodeIn({ ...clip, data: { asset: clip.data.asset } }).data.video, undefined)
})

test('each mode keeps its own references on edges that say their mode and frame', () => {
  const nodes = [
    { id: 'v', type: 'generate', data: { draft: { output: 'video', model: 'wan-3-0-video', mode: 'frames' } } },
    { id: 'g', type: 'generate', data: {} },
  ]
  // One picture (a) feeds both modes: two edges.
  const edges = [
    { id: 'e1', source: 'a', target: 'v', mode: 'reference' }, { id: 'e2', source: 'a', target: 'v', mode: 'frames', slot: 'first' }, { id: 'e3', source: 'b', target: 'v', mode: 'frames', slot: 'last' },
    { id: 'e4', source: 't', target: 'v' }, { id: 'e5', source: 'a', target: 'g' },
  ]
  const live = mode => liveEdges(edges, new Map([['v', mode]])).map(edge => edge.id)
  assert.deepEqual([...videoModes(nodes, settings)], [['v', 'frames']])
  // The edge without a mode (a text node's) is every mode's; an image node's edges are never touched.
  assert.deepEqual(live('frames'), ['e2', 'e3', 'e4', 'e5'])
  assert.deepEqual(live('reference'), ['e1', 'e4', 'e5'])
  assert.equal(liveEdges(edges, new Map()), edges)
  assert.equal(edgeLive(edges[0], 'frames'), false)
  assert.equal(edgeLive(edges[0], ''), true)
  assert.equal(sameLink(edges[0], edges[1]), false)
  assert.equal(sameLink(edges[0], { id: 'e9', source: 'a', target: 'v', mode: 'reference' }), true)
  // What is stored of an edge: a slot only in frames mode, nothing the page added.
  assert.deepEqual(edgeOut({ ...edges[1], selected: true, hidden: false }), { id: 'e2', source: 'a', target: 'v', mode: 'frames', slot: 'first' })
  assert.deepEqual(edgeOut({ id: 'e', source: 'a', target: 'v', mode: 'reference', slot: 'first' }), { id: 'e', source: 'a', target: 'v', mode: 'reference' })
  assert.deepEqual(edgeOut({ id: 'e', source: 'a', target: 'v', slot: 'first' }), { id: 'e', source: 'a', target: 'v' })
  // A copy of the node and its sources keeps what each link was.
  globalThis.crypto ??= { randomUUID: () => '00000000-0000' }
  const copy = duplicateNodes([{ id: 'a', type: 'media', position: { x: 0, y: 0 }, data: {} }, { ...nodes[0], position: { x: 0, y: 0 } }], edges, ['a', 'v'])
  assert.deepEqual(copy.edges.map(edge => [edge.mode, edge.slot]), [['reference', undefined], ['frames', 'first']])
})

test('what a node would be as a video node\'s input', () => {
  assert.equal(sourceKind({ type: 'text', data: {} }), 'text')
  assert.equal(sourceKind({ type: 'media', data: { asset: { id: 'u' } } }), 'image')
  assert.equal(sourceKind({ type: 'media', data: { video: true } }), 'video')
  assert.equal(sourceKind({ type: 'media', data: { gif: true } }), 'gif')
  assert.equal(sourceKind({ type: 'group', data: {} }), '')
  // A generation node by its main result; with none yet, by what it makes.
  assert.equal(sourceKind({ type: 'generate', data: {} }, () => ({ image: { content_type: 'video/mp4' } })), 'video')
  assert.equal(sourceKind({ type: 'generate', data: {} }), 'image')
  assert.equal(sourceKind({ type: 'generate', data: { draft: { output: 'video', mode: 'frames' } } }), 'video')
  // An image tool node (高清放大, 转格式) passes on a picture, before its first run too.
  for (const type of TOOL_NODE_TYPES) assert.equal(sourceKind({ type, data: {} }), 'image')
  // An app run card is what its result is; with none yet it passes nothing.
  assert.equal(sourceKind({ type: 'app_run', data: { asset: { kind: 'upload', id: 'u' } } }), 'image')
  assert.equal(sourceKind({ type: 'app_run', data: { asset: { kind: 'upload', id: 'u' }, video: true } }), 'video')
  assert.equal(sourceKind({ type: 'app_run', data: {} }), '')
})

test('首尾帧 takes two still images into its two slots and nothing else', () => {
  const limits = { images: 2, videos: 0, audios: 0, total: 2, first: 'optional', last: 'optional' }
  const link = (kind, held = [], slot = '') => videoLink({ mode: 'frames', limits, kind, held, slot })
  assert.deepEqual(link('image'), { mode: 'frames', slot: 'first' })
  assert.deepEqual(link('image', [{ kind: 'image', slot: 'first' }]), { mode: 'frames', slot: 'last' })
  // An asked-for slot is taken when free; a taken one gives way to the free one.
  assert.deepEqual(link('image', [], 'last'), { mode: 'frames', slot: 'last' })
  assert.deepEqual(link('image', [{ kind: 'image', slot: 'last' }], 'last'), { mode: 'frames', slot: 'first' })
  assert.deepEqual(link('image', [{ kind: 'image', slot: 'first' }, { kind: 'image', slot: 'last' }]), { refusal: 'canvas.video.framesFull' })
  assert.deepEqual(link('video'), { refusal: 'canvas.video.framesImageOnly' })
  assert.deepEqual(link('gif'), { refusal: 'canvas.video.noGif' })
  // A text node's words work in both modes, on a plain edge.
  assert.deepEqual(link('text'), {})
})

test('参考 takes pictures and videos up to the mode\'s limits and says which one is reached', () => {
  const limits = { images: 2, videos: 1, audios: 5, total: 3 }
  const link = (kind, held = []) => videoLink({ mode: 'reference', limits, kind, held })
  const held = [{ kind: 'image' }, { kind: 'image' }, { kind: 'text' }]
  assert.deepEqual(link('image'), { mode: 'reference' })
  assert.deepEqual(link('image', held), { refusal: 'canvas.video.limitImages', values: { count: 2 } })
  assert.deepEqual(link('video', held), { mode: 'reference' })
  assert.deepEqual(link('video', [{ kind: 'video' }]), { refusal: 'canvas.video.limitVideos', values: { count: 1 } })
  assert.deepEqual(link('image', [{ kind: 'image' }, { kind: 'image' }, { kind: 'video' }]), { refusal: 'canvas.video.limitTotal', values: { count: 3 } })
  assert.deepEqual(videoLink({ mode: 'reference', limits: { ...limits, videos: 0 }, kind: 'video', held: [] }), { refusal: 'canvas.video.noVideos', values: { count: 0 } })
  assert.deepEqual(link('text', held), {})
  // An uploaded audio file is a reference audio: it counts toward the total and its own limit.
  assert.deepEqual(link('audio', [{ kind: 'image' }]), { mode: 'reference' })
  assert.deepEqual(link('audio', [{ kind: 'image' }, { kind: 'audio' }, { kind: 'video' }]), { refusal: 'canvas.video.limitTotal', values: { count: 3 } })
  assert.deepEqual(videoLink({ mode: 'reference', limits: { ...limits, audios: 1 }, kind: 'audio', held: [{ kind: 'audio' }] }), { refusal: 'canvas.video.limitAudios', values: { count: 1 } })
  assert.deepEqual(videoLink({ mode: 'reference', limits: { ...limits, audios: 0 }, kind: 'audio', held: [] }), { refusal: 'canvas.video.noAudios', values: { count: 0 } })
  assert.deepEqual(videoLink({ mode: 'frames', limits, kind: 'audio', held: [] }), { refusal: 'canvas.video.framesImageOnly' })
})

test('首尾帧 follows the rules the model declares; a model with no reference media takes none', () => {
  const entry = { operations: { '/v1/videos': { parameters: { aspect_ratio: { type: 'enum', values: [{ value: '16:9' }, { value: '21:9' }] } } } }, modes: [
    { mode: 'reference', max_images: 0, max_videos: 0, max_audios: 0, max_total: 0 },
    { mode: 'frames', max_images: 2, first_frame: 'required', last_frame: 'optional', parameters: { aspect_ratio: { type: 'enum', values: [{ value: '16:9' }] } } },
  ] }
  const frames = modeLimits(entry, 'frames')
  assert.equal(frames.first, 'required')
  const firstOnly = modeLimits({ ...entry, modes: [{ mode: 'frames', max_images: 2, first_frame: 'required', last_frame: 'unsupported' }] }, 'frames')
  assert.deepEqual(frameNames(firstOnly), ['first'])
  assert.deepEqual(modeLimits(entry, 'reference'), { images: 0, videos: 0, audios: 0, total: 0 })
})
// 视频编辑: only where the model declares it; one video to edit in the slot `source`.
const seedanceEdit = {
  model: 'seedance-2.5-flash',
  modes: [{ mode: 'reference', max_images: 9, max_videos: 3, max_audios: 3, max_total: 12, max_video_seconds: 30 }, { mode: 'frames', max_images: 2 },
    { mode: 'edit', max_images: 10, max_videos: 9, max_audios: 5, max_total: 21, max_video_seconds: 30, parameters: { aspect_ratio: { type: 'enum', values: [{ value: 'adaptive' }], default: 'adaptive' } } }],
  operations: { '/v1/videos': { parameters: {
    aspect_ratio: { type: 'enum', values: [{ value: 'adaptive' }, { value: '16:9' }], default: '16:9' },
    resolution: { type: 'enum', values: [{ value: '480P' }, { value: '720P' }], default: '720P' },
    seconds: { type: 'integer', min: 4, max: 30, default: 5 },
    audio: { type: 'boolean', default: true },
  } } },
}

test('视频编辑 links the first video as the one to edit and holds every video to the total length', () => {
  const limits = modeLimits(seedanceEdit, 'edit')
  assert.deepEqual(videoLink({ mode: 'edit', limits, kind: 'video', ms: 4000 }), { mode: 'edit', slot: 'source' })
  const held = [{ kind: 'video', slot: 'source', ms: 20000 }]
  assert.deepEqual(videoLink({ mode: 'edit', limits, kind: 'video', held, ms: 5000 }), { mode: 'edit' })
  assert.deepEqual(videoLink({ mode: 'edit', limits, kind: 'image', held }), { mode: 'edit' })
  assert.equal(videoLink({ mode: 'edit', limits, kind: 'video', held, ms: 11000 }).refusal, 'canvas.video.editTooLong')
  assert.equal(videoLink({ mode: 'edit', limits, kind: 'image', slot: 'source' }).refusal, 'canvas.video.editSourceVideoOnly')
  assert.equal(videoLink({ mode: 'edit', limits, kind: 'video', held, slot: 'source', ms: 1000 }).refusal, 'canvas.video.editSourceTaken')
})

test('each mode keeps its own words while another is used', () => {
  const words = { output: 'video', mode: 'reference', segments: ['甲'] }
  const away = switchMode(words, 'reference', 'frames')
  assert.deepEqual([away.mode, away.segments, away.mode_segments], ['frames', [], { reference: ['甲'] }])
  const back = switchMode({ ...away, segments: ['乙'] }, 'frames', 'reference')
  assert.deepEqual([back.segments, back.mode_segments], [['甲'], { frames: ['乙'] }])
})

test('frames change places, one alone moves over, and other links are left', () => {
  const edges = [{ id: '1', target: 'n', mode: 'frames', slot: 'first' }, { id: '2', target: 'n', mode: 'reference' }, { id: '3', target: 'm', mode: 'frames', slot: 'first' }]
  assert.deepEqual(swapFrames(edges, 'n').map(edge => edge.slot), ['last', undefined, 'first'])
})

test('what a node can still take leaves out the kinds that are full', () => {
  const limits = { images: 1, videos: 1, audios: 0, total: 3 }
  assert.deepEqual(openKinds('reference', limits, []), ['image', 'video'])
  assert.deepEqual(openKinds('reference', limits, [{ edge: '1', kind: 'image' }, { edge: '2', kind: 'text' }]), ['video'])
  assert.deepEqual(openKinds('edit', limits, [{ edge: '1', kind: 'video', slot: 'source' }]), ['image', 'video'])
  assert.deepEqual(openKinds('frames', limits, []), [])
})

test('progress is read in order and only while a run goes on', () => {
  const progress = [{ slot: 1, progress: 12.4 }, { slot: 0, progress: 80 }]
  assert.deepEqual([progressOf({ status: 'running', progress }), progressOf({ status: 'succeeded', progress }), progressOf({ status: 'running' })], [[80, 12], [], []])
})
