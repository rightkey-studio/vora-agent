/** Tiles, the wall and 做同款 of 精选. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { caseFiles, caseTile, columnsOf, plainPrompt, promptParts, remake } from './cases.mjs'
import { readCanvas, withCanvas } from './handover.mjs'

const file = (id, width, height, video = false) => ({ asset: { kind: 'case', id: 'k1', file: id, video }, width, height })
const work = {
  id: 'k1', kind: 'image', title: { zh: '香水', en: 'Perfume' }, cover: 'f2', crop: null,
  works: [{ prompt: { zh: '一瓶{{香水}}放在{{石头}}上', en: 'A {{perfume}}' }, files: [file('f1', 900, 1200)] }, { prompt: { zh: '第二张', en: 'Second' }, files: [file('f2', 1000, 1000)] }],
}

test('A prompt is read without its marks, and the marks say what to replace', () => {
  assert.deepEqual(promptParts('一瓶{{香水}}，{单括号}'), [{ text: '一瓶', slot: false }, { text: '香水', slot: true }, { text: '，{单括号}', slot: false }])
  assert.equal(plainPrompt(work.works[0].prompt.zh), '一瓶香水放在石头上')
  assert.deepEqual(promptParts(''), [])
})

test('A card shows the cover as its author cut it, and the viewer every file with its own prompt', () => {
  assert.deepEqual(caseFiles(work, 'zh').map(tile => [tile.asset.file, tile.prompt, tile.ratio]), [['f1', '一瓶{{香水}}放在{{石头}}上', .75], ['f2', '第二张', 1]])
  const plain = caseTile(work, 'en')
  assert.deepEqual([plain.key, plain.name, plain.ratio, plain.view, plain.files], ['case:f2', 'Perfume', 1, null, 2])
  const cut = caseTile({ ...work, crop: { x: .1, y: .2, w: .5, h: .25 } }, 'zh')
  assert.deepEqual([cut.ratio, cut.view], [2, 'inset(20% 40% 55% 10%)'])
  assert.equal(caseTile({ ...work, works: [{ prompt: { zh: '', en: '' }, files: [file('f2', null, null)] }] }, 'zh').ratio, 1)
})

test('Tiles read later go below those already placed', () => {
  const tiles = [1, .5, 1, 2, .75, 1].map((ratio, index) => ({ ratio, index }))
  const all = columnsOf(tiles, 3), some = columnsOf(tiles.slice(0, 4), 3)
  some.forEach((column, index) => assert.deepEqual(all[index].slice(0, column.length), column))
  assert.deepEqual(some.map(column => column.map(tile => tile.index)), [[0, 3], [1], [2]])
  assert.equal(all.flat().length, 6)
})

test('做同款 fills an empty draft, replaces an untouched one and never drops what the user wrote', () => {
  const [first, second] = caseFiles(work, 'zh'), own = { key: 'upload:u1', name: '我的图', source: { kind: 'upload', id: 'u1' } }
  const once = remake({ text: '', references: [own], files: [1] }, first)
  assert.deepEqual([once.text, once.references, once.files], ['一瓶香水放在石头上', [own, first], [1]])
  assert.equal(once.text.slice(once.select.start, once.select.end), '香水')
  const twice = remake(once, second)
  assert.deepEqual([twice.text, twice.references, twice.select], ['第二张', [own, second], { start: 3, end: 3 }])
  const changed = remake({ ...once, text: '一瓶我的香水' }, first)
  assert.deepEqual([changed.text, changed.references], ['一瓶我的香水\n\n一瓶香水放在石头上', [own, first]])
  assert.equal(changed.text.slice(changed.select.start, changed.select.end), '香水')
  assert.equal(remake({ text: '照这个', references: [] }, { ...first, prompt: '' }).text, '照这个')
})

test('A work taken along is named by its case, and the conversation draws it again', () => {
  const [tile] = caseFiles({ ...work, kind: 'video', works: [{ prompt: { zh: '', en: '' }, files: [file('v1', 1280, 720, true)] }] }, 'zh')
  const message = withCanvas('做同款', { name: 'n', url: 'https://vora.example/projects/p1/canvases/c1' }, 'zh', [tile])
  assert(message.includes('{"case_id":"k1","file_id":"v1","media_type":"video"}'))
  assert.deepEqual(readCanvas(message).canvas.references, [{ name: '香水', asset: tile.asset }])
})
