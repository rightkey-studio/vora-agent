/** Code in a reply: what its button copies, which lines break, and when a long block is folded. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { page } from './test-page.mjs'

const fence = (text, language = '') => '```' + language + '\n' + text + '\n```'
const LONG = Array.from({ length: 30 }, (_, at) => 'line ' + at).join('\n')

async function reply(t, text, { talk = false, refuse = false } = {}) {
  const window = await page(t, `
    import { UIProvider } from '../../../packages/ui/index.jsx'
    import { ReplyContext } from './ReplyFile.jsx'
    import { MarkdownText } from './Text.jsx'
    const value = { t: {}, notify() {}, fileOf: () => null, ...(window.talk && { onUnfold: () => window.unfolded++ }) }
    createRoot(document.getElementById('root')).render(<UIProvider><ReplyContext.Provider value={value}><MarkdownText text={window.words} /></ReplyContext.Provider></UIProvider>)
  `, window => {
    Object.assign(window, { words: text, talk, unfolded: 0, copied: [] })
    window.document.documentElement.lang = 'zh-CN'
    window.navigator.clipboard = { writeText: async words => { if (refuse) throw Error('refused'); window.copied.push(words) } }
  })
  return { window, blocks: [...window.document.querySelectorAll('.pc-fence')], press: async node => { node.click(); await delay(30) } }
}
const named = (block, name) => [...block.querySelectorAll('button')].find(node => (node.getAttribute('aria-label') ?? node.textContent) === name)

test('the button copies the code as it was written and says so', { timeout: 20_000 }, async t => {
  const code = 'if (a < b && c) {\n\n  go("`x`")\n}'
  const { window, blocks, press } = await reply(t, '看：\n\n' + fence(code, 'js') + '\n\n和 `inline`')
  assert.equal(blocks.length, 1)
  await press(named(blocks[0], '复制'))
  assert.deepEqual([...window.copied], [code])
  assert.ok(named(blocks[0], '已复制'))
})

test('a clipboard that refuses is told of', { timeout: 20_000 }, async t => {
  const { window, blocks, press } = await reply(t, fence('a'), { refuse: true })
  await press(named(blocks[0], '复制'))
  assert.ok(named(blocks[0], '复制'))
  assert.match(window.document.body.textContent, /没有复制成功/u)
})

test('lines of words break; code and what is drawn with lines stay as they are', { timeout: 20_000 }, async t => {
  const { blocks } = await reply(t, [fence('一段提示词'), fence('# 标题', 'markdown'), fence('let a', 'js'), fence('a/\n└── b')].join('\n\n'))
  assert.deepEqual(blocks.map(block => 'wrap' in block.querySelector('pre').dataset), [true, true, false, false])
})

test('long code is folded in a talk alone, and copied whole', { timeout: 20_000 }, async t => {
  const work = await reply(t, fence(LONG))
  assert.equal(named(work.blocks[0], '展开全部'), undefined)
  const { window, blocks: [block], press } = await reply(t, fence(LONG), { talk: true }), folded = () => 'folded' in block.querySelector('pre').dataset
  assert.ok(folded())
  await press(named(block, '复制'))
  assert.deepEqual([...window.copied], [LONG])
  await press(named(block, '展开全部'))
  assert.deepEqual([folded(), window.unfolded], [false, 1])
  await press(named(block, '收起'))
  assert.deepEqual([folded(), window.unfolded], [true, 1])
  const short = await reply(t, fence('npm test'), { talk: true })
  assert.equal(named(short.blocks[0], '展开全部'), undefined)
})
