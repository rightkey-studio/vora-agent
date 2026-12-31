import assert from 'node:assert/strict'
import test from 'node:test'
import { copies as contextCopies } from '../context/words.mjs'
import { groupTree, homeRows, homely, partnerTree, projectTree, promptPlaces, skillOf, talksOf } from './trees.mjs'
import { copies } from './words.mjs'

const t = copies.zh, words = contextCopies.zh
const usage = (used, at) => ({ used, window: 1000, at, engine: 'codex' })
const partners = [{ id: 'p1', name: '苏可颂', jobTitle: '创意导演', preview: '好', updatedAt: 5 }, { id: 'p2', name: '陈野', updatedAt: 4 }]
const show = { t, words, system: [], ago: String, look: () => {}, faceOf: id => id, jobOf: id => partners.find(row => row.id === id)?.jobTitle ?? '' }
const skill = (dir, more) => ({ name: dir.split('/').at(-1), description: '做事', dir, real: dir, hash: dir, files: 1, modified: 1, problems: [], others: [], ...more })
const HOMES = [
  { id: 'codex', kind: 'agent', name: 'Codex', dir: '/a', skills: [skill('/a/draw'), skill('/a/write', { problems: ['differs'], others: ['p1'] })], broken: [{ name: 'gone', dir: '/a/gone', target: '/b/gone' }] },
  { id: 'p1', kind: 'partner', name: '苏可颂', ownerId: 'p1', dir: '/p1', skills: [skill('/p1/write')], broken: [] },
  { id: 'web', kind: 'project', name: '官网', ownerId: 'w', dir: '/w', skills: [skill('/w/ship')], broken: [] },
  { id: 'app', kind: 'app', name: '', dir: '/app', skills: [skill('/app/vora')], broken: [] },
]
const every = rows => rows.flatMap(row => [row, ...every(row.children ?? [])])

test('puts every conversation in one list, the latest first, with where it is had', () => {
  const talks = talksOf({
    partners, groups: [{ id: 'g', name: '元旦活动' }], tasks: [
      { id: 'c1', title: '改首页', partner: { id: 'p2' }, project: { id: 'w', name: '官网' }, updatedAt: 9 }, { id: 'c2', title: '', preview: '写好了', partner: null, project: null, group: { id: 'g', name: '元旦活动' }, updatedAt: 1 },
    ], latest: { chats: { p1: usage(10, 5), p2: null, c1: usage(30, 9) }, groups: [{ groupId: 'g', partnerId: 'p1', usage: usage(20, 7) }, { groupId: 'closed', partnerId: 'p1', usage: usage(1, 8) }] },
  }, { c2: usage(40, 1) }, t)
  assert.deepEqual(talks.map(({ name, where, usage }) => [name, where, usage?.used]), [['改首页', '项目「官网」', 30], ['苏可颂在「元旦活动」', '元旦活动', 20], ['苏可颂', '单聊', 10], ['对话', '元旦活动', 40]])
})

test('what a group handed out is found with the group, and says where it came from once the group is gone', () => {
  const errand = (id, group) => ({ id, title: id, preview: '好了', partner: { id: 'p1' }, project: { id: 'w', name: '官网' }, group, errand: { groupName: '元旦活动', by: 'p2' }, updatedAt: 1 })
  const groups = [{ id: 'g', name: '元旦活动' }], talks = talksOf({ partners: [], groups, tasks: [errand('海报', groups[0]), errand('旧海报', null)], latest: { chats: {}, groups: [] } }, {}, t)
  assert.deepEqual(talks.map(talk => [talk.name, talk.where, talk.fromGroup]), [['海报', '元旦活动', 'g'], ['旧海报', '元旦活动', null]])
  const tree = groupTree({ group: { id: 'g', name: '元旦活动', members: [], projectIds: [], answers: 'all', waitMinutes: 0, maxSpeakers: 3, goal: '出三版海报' }, projects: [], prompts: [], talks, labels: { everyone: '所有人', atOnce: '', upTo: String } }, show, {})
  assert.deepEqual(tree.find(row => row.id === 'handed').children.map(row => row.name), ['海报'])
  assert.equal(tree.find(row => row.id === 'group').children.find(row => row.id === 'goal').text, '出三版海报')
})

test('knows a partner’s skill by its file, else by a name only one of them has', () => {
  assert.equal(skillOf({ name: 'draw', path: '/a/draw/SKILL.md', origin: 'shared' }, HOMES, 'p1').skill.dir, '/a/draw')
  assert.equal(skillOf({ name: 'write', path: null, origin: 'own' }, HOMES, 'p1').skill.dir, '/p1/write')
  assert.equal(skillOf({ name: 'draw', path: '/elsewhere/SKILL.md', origin: 'shared' }, HOMES, 'p1'), null)
  assert.equal(skillOf({ name: 'draw', path: null, origin: 'shared' }, [HOMES[0], { ...HOMES[0], id: 'claude', skills: [skill('/c/draw')] }], 'p1'), null)
})

test('says what is wrong with a skill, and lets only the app keep the words it brought', () => {
  const at = { t, homes: HOMES, users: new Map([['/a/draw', ['苏可颂']]]), files: { read: () => {}, write: () => {} } }
  const [draw, write, gone] = homeRows(HOMES[0], at)
  assert.deepEqual([draw.warn, write.warn, gone.warn], [undefined, '内容不同', '链接失效'])
  assert.deepEqual([draw, write].map(row => row.facts[0]), [['谁能用', '苏可颂'], ['谁能用', '现在没有伙伴能用']])
  assert.ok(draw.write)
  const [shipped] = homeRows(HOMES[3], at)
  assert.equal(shipped.write, undefined)
  assert.ok(shipped.read)
})

test('gives a partner only the rules that reach it', () => {
  const rule = (id, only) => [[{ id, name: id, text: id, only }]]
  const sources = { name: [[{ id: 'name', name: '名字', text: '苏可颂' }]], identity: rule('identity'), 'task-rules': rule('task', 'default') }
  const rules = kind => partnerTree({ partner: { ...partners[0], kind }, sources, homes: HOMES, talks: [], folder: { path: '/Users/x/p1' } }, show, { files: {} }).find(row => row.id === 'rules').children.map(row => row.id)
  assert.deepEqual([rules('partner'), rules('default')], [['identity'], ['identity', 'task']])
  assert.deepEqual(Object.fromEntries(promptPlaces(sources, () => [], t).map(place => [place.id, place.rows.map(row => row.id)])), { everyone: ['identity'], vora: ['task'] })
})

test('every row has a name of its own among its neighbours', () => {
  const talks = talksOf({ partners, tasks: [{ id: 'c1', title: '改首页', partner: { id: 'p2' }, project: { id: 'w', name: '官网' }, updatedAt: 9 }], groups: [], latest: { chats: { c1: usage(3, 9) }, groups: [] } }, {}, t)
  const project = { id: 'w', name: '官网', partners: [{ id: 'p2', name: '陈野' }], folders: [{ path: '/Users/x/w', name: 'w' }] }
  const trees = [
    partnerTree({ partner: { ...partners[1], kind: 'partner' }, sources: {}, homes: HOMES, talks, skills: [{ name: 'draw', path: null, origin: 'shared', enabled: false, description: '' }], folder: { path: '/p2' }, memory: { enabled: true, entries: [{ filename: 'a.md', title: 'a', body: 'b', updatedAt: 1 }] } }, show, { files: {} }),
    projectTree({ project, guides: [], touched: new Map([['a.js', talks]]), homes: HOMES, talks }, show, { files: {}, guide: row => row }),
    groupTree({ group: { id: 'g', name: '群', members: [partners[0]], projectIds: ['w'], answers: 'all', waitMinutes: 2, maxSpeakers: 3, goal: null }, projects: [project], prompts: [], talks, labels: { everyone: '所有人', within: String, upTo: String } }, show, {}),
  ]
  for (const tree of trees) for (const rows of [tree, ...every(tree).map(row => row.children ?? [])]) assert.equal(new Set(rows.map(row => row.id)).size, rows.length)
  assert.equal(trees[1].find(row => row.id === 'talks').children[0].facts.at(-1)[1], 'a.js')
})

test('a path is written from the home folder, on either system', () => {
  assert.deepEqual(['/Users/x/a', 'C:\\Users\\x\\a', '/opt/a'].map(homely), ['~/a', '~\\a', '/opt/a'])
})
