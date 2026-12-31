import assert from 'node:assert/strict'
import { test } from 'node:test'
import { duplicateNodes } from './graph.mjs'
import { nodeIn, nodeOut } from './nodes.mjs'
import { oversizedNodeIds } from './state.mjs'
const gen = (data = {}) => ({ id: 'gen', type: 'generate', position: { x: 0, y: 0 }, data: { title: '生图', ...data } })

test('a generation node stores its main image, never the tasks it read; a copy keeps only the record of its main image', () => {
  const node = gen({ generation_ids: ['g1', 'g2'], selected: 'f2', tasks: [{ generation_id: 'g1', status: 'succeeded', images: [{ file_id: 'f1' }, { file_id: 'f2' }] }] })
  assert.deepEqual(nodeOut(node).data, { title: '生图', generation_ids: ['g1', 'g2'], selected: 'f2' })
  assert.equal(nodeIn(nodeOut(node)).data.selected, 'f2')
  // The copy shows the same picture: the record that made it, that image chosen, no other record.
  const task = node.data.tasks[0]
  assert.deepEqual(duplicateNodes([node], [], ['gen']).nodes[0].data, { title: '生图', generation_ids: ['g1'], selected: 'f2', tasks: [task] })
  assert.deepEqual(nodeOut(duplicateNodes([node], [], ['gen']).nodes[0]).data, { title: '生图', generation_ids: ['g1'], selected: 'f2' })
  // With no finished picture (nothing read yet, or nothing made) the copy is a fresh node.
  assert.deepEqual(duplicateNodes([gen({ generation_ids: ['g1'] })], [], ['gen']).nodes[0].data, { title: '生图' })
  // A copy of a text node leaves the text material: it gets one of its own with the same name and words.
  const text = { id: 'txt', type: 'text', position: { x: 0, y: 0 }, data: { title: '开场白', text: '雨夜', asset: { kind: 'text', id: 't1' } } }
  assert.deepEqual(duplicateNodes([text], [], ['txt']).nodes[0].data, { title: '开场白', text: '雨夜' })
})

test('every node type stores its note; a blank note is not stored; copies keep it', () => {
  const nodes = [
    { id: 'm', type: 'media', position: { x: 0, y: 0 }, data: { title: '外部图', asset: { kind: 'upload', id: 'u1' }, note: '提示词：雨夜街头' } },
    { id: 't', type: 'text', position: { x: 0, y: 0 }, data: { title: '文案', text: 'x', asset: { kind: 'text', id: 't1' }, note: '对应右边那张图' } },
    { id: 'g', type: 'generate', position: { x: 0, y: 0 }, data: { title: '生图', note: '第二版' } },
  ]
  assert.equal(nodeOut(nodes[0]).data.note, '提示词：雨夜街头')
  assert.deepEqual(nodeOut(nodes[1]).data, { asset: { kind: 'text', id: 't1' }, note: '对应右边那张图' })
  assert.equal(nodeIn(nodeOut(nodes[2])).data.note, '第二版')
  assert.equal('note' in nodeOut({ ...nodes[2], data: { title: '生图', note: '  \n ' } }).data, false)
  assert.equal(duplicateNodes(nodes, [], ['m', 'g']).nodes.every((node, index) => node.data.note === [nodes[0], nodes[2]][index].data.note), true)
  assert.deepEqual(oversizedNodeIds([{ id: 'big', type: 'generate', data: { note: 'x'.repeat(20001) } }]), ['big'])
})

test('a generation node never takes a stored size; text and media nodes keep theirs', async () => {
  const { nodeIn } = await import('./nodes.mjs')
  const at = { x: 0, y: 0 }
  const gen = nodeIn({ id: 'g', type: 'generate', position: at, width: 460, height: 550, data: { draft: { segments: [{ text: 'a' }, { node_id: 'm' }] } } })
  assert.equal('width' in gen || 'height' in gen, false)
  assert.deepEqual(gen.data.draft.segments, ['a', { ref: 'm' }])
  const text = nodeIn({ id: 't', type: 'text', position: at, width: 400, height: 550, data: {} })
  assert.deepEqual([text.width, text.height], [400, 550])
})

// A save converts the board to its stored shape, then writes each changed node out again (httpRepository.js opOut).
test('a media node written out twice keeps its type and length', () => {
  for (const [flag, media_type, duration_ms] of [['video', 'video', 5000], ['audio', 'audio', 9000], ['gif', 'gif', undefined]]) {
    const node = { id: 'm1', type: 'media', position: { x: 0, y: 0 }, data: { title: 'm', asset: { kind: 'asset', id: 'a1' }, [flag]: true, ...(duration_ms ? { duration_ms } : {}) } }
    const stored = nodeOut(node)
    assert.equal(stored.data.media_type, media_type)
    assert.equal(stored.data.duration_ms, duration_ms)
    assert.deepEqual(nodeOut(stored), stored)
    assert.equal(nodeIn(nodeOut(stored)).data[flag], true)
  }
})

test('a node of a type this client does not know keeps everything it holds, but nothing the page put on it', () => {
  const stored = { id: 'x', type: 'storyboard', position: { x: 1, y: 2 }, width: 400, height: 300, data: { title: '分镜', shots: [{ at: 1, ref: { id: 'u' } }] } }
  const page = nodeIn({ ...stored, creator: { kind: 'agent', id: 'a' } })
  assert.equal(page.data.author.creator.id, 'a')
  assert.deepEqual(nodeOut(page), stored)
})

test('an app run and a group with workflow parameters are written back as they came', () => {
  const run = { id: 'r', type: 'app_run', position: { x: 0, y: 0 }, height: 500, data: { title: '换装', run_id: 'run1', asset: { kind: 'upload', id: 'u' }, width: 9, height: 16, media_type: 'video' } }
  assert.deepEqual(nodeOut(nodeIn(run)), run)
  const form = { params: [{ key: 'v1', kind: 'variable', title: '颜色', defaults: ['红'] }], order: ['v1', 'n1'], app: { v1: { state: 'required' } } }
  const group = { id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 500, height: 400, data: { title: '组', form } }
  assert.deepEqual(nodeOut(nodeIn(group)), group)
})
