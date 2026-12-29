import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EDIT, GENERATE } from './models.mjs'
import { editorParameters, fitParameters, keepForModel, paramsLayout, valueAllowed, withChoice } from './params.mjs'
import { pricesOf, priceOf } from './price.mjs'
import { draftOf, promptOf, referencesOf, submissionOf } from './submission.mjs'

const enumOf = (values, more) => ({ type: 'enum', values: values.map(value => typeof value === 'string' ? { value } : value), ...more })
const parameters = {
  aspect_ratio: enumOf(['auto', '1:1', '16:9'], { default: 'auto' }), resolution: enumOf(['1K', '2K', '8K'], { default: '1K' }),
  output_format: enumOf(['png', { value: 'jpeg', allowed_when: { background: ['auto', 'opaque'] } }], { default: 'png', default_when: [{ when: { resolution: ['8K'] }, value: 'jpeg' }] }),
  background: enumOf(['auto', 'opaque', 'transparent'], { default: 'auto' }), n: { type: 'integer', min: 1, max: 4, default: 1 },
  fidelity: enumOf(['low', 'high'], { default: 'low', applies_when: { resolution: ['8K'] } }), stream: { type: 'boolean' },
}
const operation = { parameters, prompt: { max_chars: 40 } }
const model = (name, more = {}) => ({ model: name, display_name: name.toUpperCase(), operations: { [GENERATE]: operation, [EDIT]: { ...operation, max_images: 2 } }, ...more })
const settingsOf = (...models) => ({ enabled: true, paused: false, model: 'image-1', capabilities: JSON.stringify({ schema_version: 1, models }) })
const settings = settingsOf(model('image-1', { input_max_bytes: { image: 1000 } }), model('locked', { access: { need: 'pro', locked: true } }), model('resting', { available: false }))
const label = n => '图' + n

const picture = (id, more = {}) => ({ id, type: 'media', position: { x: 0, y: 0 }, data: { title: id, asset: { kind: 'upload', id: 'u-' + id }, width: 10, height: 10, ...more } })
const words = (id, text) => ({ id, type: 'text', position: { x: 0, y: 0 }, data: { title: id, text } })
const maker = (draft, more = {}) => ({ id: 'n', type: 'generate', position: { x: 0, y: 0 }, data: { draft, ...more } })
const into = (...sources) => sources.map(source => ({ id: 'e-' + source, source, target: 'n' }))
const press = (node, nodes = [], edges = [], more = {}) => submissionOf({ node, nodes: [node, ...nodes], edges, settings, label, ...more })

test('A press sends what the model takes, with the pictures in the order of their links', () => {
  const node = maker({ model: 'image-1', parameters: { resolution: '2K' }, segments: ['画 ', { ref: 'b' }, ' 和 ', { ref: 'a' }, '，', { ref: 't' }] })
  const { request } = press(node, [picture('a'), picture('b'), words('t', '夜里'), words('more', '下雨')], into('a', 't', 'b', 'more'))
  assert.equal(request.prompt, '画 图2 和 图1，夜里\n\n下雨')
  assert.deepEqual(request.inputs, [{ kind: 'upload', id: 'u-a' }, { kind: 'upload', id: 'u-b' }])
  // What takes no effect at 2K is left out, and so is what Vora sets itself.
  assert.deepEqual(Object.keys(request.parameters).filter(name => ['fidelity', 'stream'].includes(name)), [])
  assert.equal(request.parameters.resolution, '2K')
})

test('A made picture is sent as the result its node shows', () => {
  const task = { generation_id: 'g', status: 'succeeded', images: [{ file_id: 'f1', content_type: 'image/png', size_bytes: 9 }, { file_id: 'f2', content_type: 'image/png', size_bytes: 9 }] }
  const source = { id: 'a', type: 'generate', data: { tasks: [task], selected: 'f2' } }
  assert.deepEqual(press(maker({ segments: ['x'] }), [source], into('a')).request.inputs, [{ kind: 'generation', id: 'f2', generationId: 'g' }])
})

test('Each thing that holds a press back is named, and a reference by its link', () => {
  const why = (...rest) => press(...rest).refusal
  const plain = maker({ segments: ['猫'] })
  assert.equal(submissionOf({ node: plain, nodes: [], edges: [], settings: null, label }).refusal.reason, 'settingsUnread')
  assert.equal(why(plain, [], [], { settings: { ...settings, paused: true } }).reason, 'paused')
  assert.equal(why(plain, [], [], { settings: settingsOf() }).reason, 'noModel')
  assert.equal(why(maker({ model: 'resting', segments: ['猫'] })).reason, 'model')
  assert.deepEqual(why(maker({ model: 'locked', segments: ['猫'] })), { reason: 'plan', model: 'LOCKED', need: 'pro' })
  assert.equal(why(maker({ segments: ['  '] })).reason, 'noPrompt')
  assert.deepEqual(why(maker({ segments: ['长'.repeat(41)] })), { reason: 'longPrompt', count: 40 })
  assert.equal(why(maker({ segments: [{ ref: 'gone' }] })).reason, 'brokenReference')
  assert.deepEqual(why(plain, [{ id: 'a', type: 'generate', data: {} }], into('a')), { reason: 'pendingReference', edge: 'e-a' })
  assert.deepEqual(why(plain, [picture('a', { video: true })], into('a')), { reason: 'videoReference', edge: 'e-a' })
  assert.equal(why(plain, [picture('a', { gif: true })], into('a')).issue.type, 'image/gif')
  assert.deepEqual(why(plain, [picture('a')], into('a'), { factOf: () => ({ size: 2000, type: 'image/png' }) }), { reason: 'input', edge: 'e-a', issue: { reason: 'too_large', size: 2000, limit: 1000, type: 'image/png' } })
  assert.deepEqual(why(plain, [picture('a'), picture('b'), picture('c')], into('a', 'b', 'c')), { reason: 'tooManyReferences', count: 2 })
  assert.equal(why(maker({ segments: ['猫'] }, { generation_ids: Array.from({ length: 100 }, String) })).reason, 'nodeFull')
  assert.equal(why(maker({ segments: ['猫'], parameters: { resolution: '16K' } })).reason, 'unsupported')
})

test('A prompt in a group is filled with what the group sets', () => {
  const group = { id: 'group', type: 'group', data: { form: { params: [{ key: 'v1', kind: 'variable', title: '主角', defaults: ['小猫'] }] } } }
  assert.equal(press({ ...maker({ segments: [{ var: 'v1' }, ' 跑步'] }), parentId: 'group' }, [group]).request.prompt, '小猫 跑步')
})

test('A node starts on the model Vora names, and keeps a choice that is gone so that it can be said', () => {
  assert.equal(draftOf({}, settings, []).model, 'image-1')
  const gone = draftOf({ draft: { model: 'old' } }, settings, [])
  assert.deepEqual([gone.model, gone.entry, gone.unsupported], ['old', null, ['model']])
  assert.equal(draftOf({}, null, []).model, '')
  assert.equal(referencesOf('n', [], into('a')).length, 0)
  assert.equal(promptOf(undefined, [], label), '')
})

test('Choices that rule each other out are put right', () => {
  assert.equal(valueAllowed(operation, { background: 'transparent' }, 'output_format', 'jpeg'), false)
  assert.equal(withChoice(operation, { output_format: 'jpeg' }, 'background', 'transparent').output_format, 'png')
  assert.equal(editorParameters(operation, withChoice(operation, { output_format: 'png' }, 'resolution', '8K')).output_format, undefined)
  assert.deepEqual(fitParameters(operation, { size: '1024x1024', parameters: { resolution: '4K' } }), { params: { resolution: '4K' }, unsupported: ['resolution'] })
  assert.deepEqual(keepForModel(operation, { resolution: '4K', n: '2', other: 'x' }), { n: '2', other: 'x' })
  const layout = paramsLayout(operation, {})
  assert.deepEqual([layout.ratio.name, layout.resolution.name, layout.count.name, layout.more.map(spec => spec.name)], ['aspect_ratio', 'resolution', 'n', ['output_format', 'background']])
})

test('The button says the price of one picture, or the sum when references are charged', () => {
  const breakdown = { unit: 'image', unitAmount: 4, unitList: 5, referenceAmount: 0, conditions: { resolution: '2K' }, prices: [{ conditions: {}, amount: 9, rate: null }, { conditions: { resolution: '2K' }, amount: 5, rate: .8 }, { conditions: { resolution: '1K' }, amount: 3, rate: null }] }
  assert.deepEqual(priceOf({ amount: 8, list: 10, breakdown }), { shown: 4, was: 5, each: true })
  assert.deepEqual(priceOf({ amount: 8, list: 8, breakdown: { ...breakdown, referenceAmount: 1 } }), { shown: 8, was: null, each: false })
  assert.deepEqual(pricesOf(breakdown).map(row => [row.now, row.current]), [[3, false], [4, true], [9, false]])
})

const VIDEO = '/v1/videos'
const film = {
  model: 'film', display_name: 'Film', input_max_bytes: { video: 100 },
  modes: [{ mode: 'reference', max_images: 2, max_videos: 1, max_audios: 1, max_total: 3 }, { mode: 'frames', first_frame: 'required', max_images: 2 }, { mode: 'edit', max_images: 1, max_videos: 2, max_total: 3, max_video_seconds: 10, parameters: { aspect_ratio: enumOf(['adaptive'], { default: 'adaptive' }) } }],
  operations: { [VIDEO]: { parameters: { aspect_ratio: enumOf(['16:9', '9:16'], { default: '16:9' }), resolution: enumOf(['720p'], { default: '720p' }), seconds: { type: 'integer', min: 4, max: 12, default: 5 }, audio: { type: 'boolean', default: true }, n: { type: 'integer', min: 1, max: 4, default: 1 }, seed: { type: 'integer' } } } },
}
const films = settingsOf(model('image-1'), film)
const clip = (id, ms, more = {}) => ({ id, type: 'media', position: { x: 0, y: 0 }, data: { title: id, asset: { kind: 'upload', id: 'u-' + id }, video: true, duration_ms: ms, ...more } })
const sound = id => ({ id, type: 'media', position: { x: 0, y: 0 }, data: { title: id, asset: { kind: 'upload', id: 'u-' + id }, audio: true } })
const filming = (mode, nodes = [], links = [], draft = {}, more = {}) => {
  const node = maker({ output: 'video', model: 'film', mode, segments: ['跑'], ...draft })
  return submissionOf({ node, nodes: [node, ...nodes], edges: links.map(([source, slot, of = mode]) => ({ id: 'e-' + source, source, target: 'n', mode: of, ...(slot && { slot }) })), settings: films, label, ...more })
}

test('A video says its mode, what each file is there, and only the settings a video has', () => {
  const { request, sent } = filming('reference', [picture('a'), clip('v', 3000), sound('s')], [['v'], ['a'], ['s']], { segments: [{ ref: 'a' }, '跟着', { ref: 'v' }, '和', { ref: 's' }], parameters: { seconds: '8', seed: '7' } })
  assert.deepEqual([request.mode, request.prompt], ['reference', '图1跟着视频1和音频1'])
  assert.deepEqual(request.inputs.map(item => [item.id, item.role]), [['u-v', 'reference_video'], ['u-a', 'reference_image'], ['u-s', 'reference_audio']])
  // What is left at its default is left to Vora.
  assert.deepEqual(request.parameters, { seconds: '8' })
  assert.deepEqual(sent.map(item => item.edge), ['e-v', 'e-a', 'e-s'])
  assert.equal('mode' in press(maker({ segments: ['x'] })).request, false)
})

test('Frames go first before last, whatever was linked first, and links of other modes stay behind', () => {
  const { request } = filming('frames', [picture('a'), picture('b'), clip('v', 1000)], [['b', 'last'], ['a', 'first'], ['v', '', 'reference']])
  assert.deepEqual(request.inputs.map(item => [item.id, item.role]), [['u-a', 'first_frame'], ['u-b', 'last_frame']])
})

test('An edit sends its video first, with no length and the shape the mode takes, and keeps what was chosen for the others', () => {
  const made = filming('edit', [clip('v', 4000), clip('w', 3000), picture('a')], [['w'], ['a'], ['v', 'source']], { segments: [{ ref: 'v' }, '里换成', { ref: 'a' }, '，像', { ref: 'w' }], parameters: { aspect_ratio: '9:16', seconds: '8' } })
  assert.deepEqual(made.request.inputs.map(item => [item.id, item.role]), [['u-v', 'edit_video'], ['u-w', 'reference_video'], ['u-a', 'reference_image']])
  assert.equal(made.request.prompt, '视频1里换成图1，像视频2')
  assert.deepEqual(made.request.parameters, {})
  const draft = draftOf({ draft: { output: 'video', model: 'film', mode: 'edit', parameters: { aspect_ratio: '9:16', resolution: '8K' } } }, films)
  assert.deepEqual([draft.stored.parameters.aspect_ratio, draft.unsupported], ['9:16', ['resolution']])
})

test('A video is held back for what its mode is short of', () => {
  const why = (...rest) => filming(...rest).refusal
  assert.equal(why('frames').reason, 'canvas.video.framesNeeded')
  assert.equal(why('frames', [picture('a')], [['a', 'last']]).reason, 'canvas.video.firstFrameRequired')
  assert.equal(why('edit', [picture('a')], [['a']]).reason, 'canvas.video.editSourceNeeded')
  assert.deepEqual(why('edit', [clip('v', 7000), clip('w', 4000)], [['v', 'source'], ['w']]), { reason: 'canvas.video.editTooLong', limit: 10 })
  assert.equal(why('reference', [clip('v', 1), clip('w', 1)], [['v'], ['w']]).reason, 'canvas.video.limitVideos')
  assert.equal(why('reference', [{ id: 'v', type: 'generate', data: { draft: { output: 'video' } } }], [['v']]).reason, 'pendingReference')
  assert.deepEqual(why('reference', [clip('v', 1)], [['v']], {}, { factOf: () => ({ size: 200, type: 'video/mp4' }) }).issue, { reason: 'too_large', size: 200, limit: 100, type: 'video/mp4' })
})

test('A video node without a model starts on one that makes video, never on the one for pictures', () => {
  assert.equal(draftOf({ draft: { output: 'video' } }, films).model, 'film')
  assert.equal(draftOf({ draft: { output: 'video', model: 'image-1' } }, films).model, 'film')
  const none = draftOf({ draft: { output: 'video' } }, settings)
  assert.deepEqual([none.model, none.entry, none.mode], ['', null, 'reference'])
})
