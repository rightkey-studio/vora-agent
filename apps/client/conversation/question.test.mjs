/** The question card: how it goes from one question to the next, what it sends, and what it leaves behind. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { page } from './test-page.mjs'

const color = { id: 'color', question: '用哪种颜色？', options: [{ label: '红 (Recommended)', description: '暖色' }, { label: '蓝' }], multiSelect: false }
const fruit = { id: 'fruit', question: '哪些水果？', options: [{ label: '苹果' }, { label: '梨' }], multiSelect: true }
const name = { id: 'name', question: '叫什么？', options: [], multiSelect: false }
const layout = { id: 'layout', question: '哪种布局？', options: [{ label: '左右', preview: '┌左┬右┐' }, { label: '上下（推荐）', preview: '┌──┐' }], multiSelect: false }

const LATER = 260
async function ask(t, questions, { places = 1, lang = 'zh' } = {}) {
  const window = await page(t, `
    import { UIProvider } from '../../../packages/ui/index.jsx'
    import { GeneralProvider } from '../general/index.jsx'
    import { generalSettings } from '../general/preferences.mjs'
    import { Question, Replied } from './Question.jsx'
    import { draftOf } from './question-draft.mjs'
    window.sent = []; window.answers = []; window.ears = []; window.draftOf = draftOf
    const source = hear => { const ear = { hear, level: () => .5, finish() {}, cancel() {} }; window.ears.push(ear); return ear }
    const onAnswer = answer => { window.sent.push(answer); return new Promise((resolve, reject) => window.answers.push({ resolve, reject })) }
    function App() {
      const [state, set] = React.useState({ open: true, places: ${places} })
      window.show = set
      return <UIProvider><GeneralProvider preferences={{ ...generalSettings(), lang: '${lang}' }} update={() => {}} onCommand={() => false} onPage={() => {}} notify={() => {}}>
        {state.open && Array.from({ length: state.places }, (_, at) => <main key={at}><Question interaction={{ id: 'i', questions: window.questions }} onAnswer={onAnswer} source={source} /></main>)}
        {state.replied && <Replied id="i" questions={window.questions} {...state.replied} />}
      </GeneralProvider></UIProvider>
    }
    createRoot(document.getElementById('root')).render(<App />)
  `, window => { window.questions = questions })
  const { document } = window
  const at = (place = 0) => {
    const card = document.querySelectorAll('main')[place], all = selector => [...card.querySelectorAll(selector)], button = label => all('button').find(node => (node.getAttribute('aria-label') ?? node.textContent) === label)
    return {
      card, button, field: card.querySelector('textarea'),
      get title() { return card.querySelector('h3').textContent },
      get page() { return card.querySelector('nav span')?.textContent },
      get note() { return card.querySelector('footer > small')?.textContent },
      get chosen() { return all('[aria-pressed=true][data-answer] b').map(node => node.firstChild.textContent) },
      get actions() { return all('footer > div button').map(node => node.textContent + (node.disabled ? ' 0' : '')) },
      option: label => all('button[data-answer]').find(node => node.querySelector('b').textContent.startsWith(label)),
      async press(node, wait = 20) { node.focus(); node.click(); await delay(wait) },
      async key(name, init = {}) { document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })); await delay(20) },
      async type(words) {
        const field = card.querySelector('textarea')
        field.focus()
        Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(field, words)
        field.dispatchEvent(new window.Event('input', { bubbles: true }))
        await delay(20)
      },
    }
  }
  return { window, document, at, sent: () => JSON.parse(JSON.stringify(window.sent)), show: async state => { window.show(state); await delay(30) } }
}

test('a single question is answered by one press, once, with the label as the engine wrote it', { timeout: 20_000 }, async t => {
  const { window, at, sent, show } = await ask(t, [color]), card = at()
  assert.deepEqual([card.option('红').querySelector('b').textContent, card.option('红').querySelector('em').textContent, card.page], ['红 推荐', '推荐', undefined])
  await card.press(card.option('红'))
  assert.deepEqual([card.chosen, sent()], [['红'], []], 'the choice is seen first')
  await delay(LATER)
  assert.deepEqual(sent(), [{ answers: [{ id: 'color', selected: ['红 (Recommended)'] }] }])
  await card.press(card.option('蓝'), LATER)
  assert.deepEqual([sent().length, card.chosen, card.button('发送').getAttribute('aria-busy')], [1, ['红'], 'true'], 'on its way it cannot be changed')
  window.answers[0].reject(Error('没送到'))
  await delay(20)
  await card.press(card.option('蓝'), LATER)
  assert.deepEqual(sent()[1], { answers: [{ id: 'color', selected: ['蓝'] }] })
  window.answers[1].resolve()
  await delay(20)
  await show({ open: false })
  assert.deepEqual(Object.keys(window.draftOf('i').picked), [], 'answered and gone, nothing of it is kept')
})

test('several questions go one at a time to the next open one, and are sent only when all are settled and the user says so', { timeout: 20_000 }, async t => {
  const { at, sent } = await ask(t, [color, fruit, name]), card = at()
  assert.deepEqual([card.title, card.page, card.actions], ['用哪种颜色？', '第 1 项，共 3 项', ['跳过']])
  await card.press(card.option('蓝'), LATER)
  assert.deepEqual([card.title, card.page, card.note, card.actions], ['哪些水果？', '第 2 项，共 3 项', '已选择 0 项', ['跳过', '下一步 0']])
  await card.press(card.option('苹果'))
  await card.press(card.option('梨'))
  await card.type('桃')
  assert.deepEqual([card.chosen, card.note, card.actions], [['苹果', '梨'], '已选择 3 项', ['下一步']])
  await card.press(card.option('梨'), LATER)
  assert.equal(card.title, '哪些水果？', 'more may be chosen, so nothing goes on by itself')
  await card.press(card.button('下一步'))
  assert.equal(card.title, '叫什么？')
  await card.press(card.button('跳过'))
  assert.deepEqual([card.title, card.note, card.actions, sent()], ['叫什么？', '已跳过', ['全部发送'], []])
  // Going back, what was chosen is there and can be changed; the words of one's own replace a single choice.
  await card.press(card.button('上一题'))
  await card.press(card.button('上一题'))
  assert.deepEqual([card.title, card.chosen], ['用哪种颜色？', ['蓝']])
  await card.type(' 紫 ')
  assert.deepEqual(card.chosen, [])
  await card.press(card.button('全部发送'))
  assert.deepEqual(sent(), [{ answers: [{ id: 'color', selected: [], custom: '紫' }, { id: 'fruit', selected: ['苹果'], custom: '桃' }, { id: 'name', selected: [] }] }])
})

test('the only question can be skipped, which tells the partner so', { timeout: 20_000 }, async t => {
  const { at, sent } = await ask(t, [color]), card = at()
  await card.press(card.button('跳过'))
  assert.deepEqual(sent(), [{ answers: [{ id: 'color', selected: [] }] }])
})

test('the same question in two places is one draft, and both are held while it is sent', { timeout: 20_000 }, async t => {
  const { window, at, sent, show } = await ask(t, [color, fruit], { places: 2 }), [here, there] = [at(0), at(1)]
  await here.press(here.option('红'), LATER)
  assert.deepEqual([here.title, there.title], ['哪些水果？', '哪些水果？'])
  await there.press(there.option('梨'))
  assert.deepEqual(here.chosen, ['梨'])
  await show({ open: true, places: 1 })
  assert.deepEqual([at().title, at().chosen], ['哪些水果？', ['梨']])
  await show({ open: false })
  await show({ open: true, places: 2 })
  assert.deepEqual([at(1).title, at(1).chosen], ['哪些水果？', ['梨']], 'left and come back to, it is as it was')
  await at(0).press(at(0).button('全部发送'))
  assert.equal(at(1).button('全部发送').getAttribute('aria-busy'), 'true')
  await at(1).press(at(1).button('全部发送'))
  assert.equal(sent().length, 1)
  // Answered or taken back elsewhere, its record ends the draft here too.
  await show({ open: false, replied: { answer: null, outcome: 'cancelled' } })
  assert.deepEqual(Object.keys(window.draftOf('i').picked), [])
})

test('the keyboard moves between choices and questions, takes a letter, and goes on with Return', { timeout: 20_000 }, async t => {
  const { document, at, sent } = await ask(t, [color, fruit, name]), card = at()
  const on = () => document.activeElement.querySelector('b')?.firstChild.textContent ?? document.activeElement.tagName
  card.option('红').focus()
  await card.key('ArrowDown')
  assert.equal(on(), '蓝')
  await card.key('ArrowDown')
  assert.equal(on(), 'TEXTAREA')
  await card.key('ArrowDown')
  assert.equal(on(), '红')
  await card.key('b')
  assert.deepEqual(card.chosen, ['蓝'])
  await delay(LATER)
  assert.deepEqual([card.title, on()], ['哪些水果？', '苹果'], 'the focus goes along')
  await card.key('a')
  assert.deepEqual(card.chosen, [], 'boxes have no letters')
  await card.key('ArrowLeft')
  assert.deepEqual([card.title, on()], ['用哪种颜色？', '蓝'])
  await card.key('ArrowRight')
  await card.press(card.option('梨'))
  await card.key('Enter')
  assert.deepEqual([card.title, on()], ['叫什么？', 'TEXTAREA'])
  await card.type('小红')
  await card.key('Enter', { isComposing: true })
  assert.deepEqual(sent(), [], 'a word being composed is not sent')
  await card.key('Enter')
  assert.deepEqual(sent(), [{ answers: [{ id: 'color', selected: ['蓝'] }, { id: 'fruit', selected: ['梨'] }, { id: 'name', selected: [], custom: '小红' }] }])
})

test('an example is shown for the choice pointed at, wide characters taking two places', { timeout: 20_000 }, async t => {
  const { window, at } = await ask(t, [layout]), card = at()
  const example = () => [card.card.querySelector('.pc-ask-preview').getAttribute('aria-label'), card.card.querySelector('pre').textContent]
  assert.deepEqual(example(), ['左右的示例', '┌左┬右┐'])
  assert.deepEqual([...card.card.querySelectorAll('pre i')].map(node => node.textContent), ['左', '右'])
  card.option('上下').dispatchEvent(new window.PointerEvent('pointerover', { bubbles: true }))
  await delay(20)
  assert.deepEqual(example(), ['上下的示例', '┌──┐'])
})

test('an answer of one\'s own can be spoken, and nothing is sent meanwhile', { timeout: 20_000 }, async t => {
  const { window, at, sent } = await ask(t, [color]), card = at()
  await card.press(card.button('语音输入'))
  window.ears[0].hear({ state: 'listening' })
  await delay(20)
  window.ears[0].hear({ state: 'heard', text: '深一点' })
  await delay(20)
  assert.deepEqual([card.card.querySelector('.pc-ask-field > span').textContent, card.field.value, card.button('跳过').disabled], ['深一点', '', true])
  await card.press(card.option('红'), LATER)
  assert.deepEqual([card.chosen, sent()], [[], []])
  window.ears[0].hear({ state: 'done', text: '深一点的红' })
  await delay(30)
  assert.deepEqual([card.field.value, card.actions], ['深一点的红', ['发送']])
  await card.press(card.button('发送'))
  assert.deepEqual(sent(), [{ answers: [{ id: 'color', selected: [], custom: '深一点的红' }] }])
})

test('what was answered stays as questions and answers, and folds to a line', { timeout: 20_000 }, async t => {
  const answer = { answers: [{ id: 'color', selected: ['红 (Recommended)'] }, { id: 'fruit', selected: ['苹果', '梨'], custom: '桃' }, { id: 'name', selected: [] }] }
  const { document, show } = await ask(t, [color, fruit, name])
  const text = () => [...document.querySelectorAll('.pc-replied dl > *')].map(node => node.textContent), fold = () => document.querySelector('.pc-replied > button')
  await show({ open: false, replied: { answer, by: 'iPhone' } })
  assert.deepEqual(text(), ['用哪种颜色？红', '哪些水果？苹果、梨、桃', '叫什么？已跳过', '已回答 2 个，跳过 1 个（iPhone）'])
  fold().click()
  await delay(20)
  assert.deepEqual([text(), fold().textContent, fold().getAttribute('aria-expanded')], [[], '已回答 2 个，跳过 1 个（iPhone）红；苹果、梨、桃', 'false'])
  await show({ open: false, replied: { answer: null, outcome: 'cancelled', name: '林一' } })
  assert.equal(document.querySelector('.pc-decision').textContent, '林一的提问已取消')
})

test('the card speaks English where the client does', { timeout: 20_000 }, async t => {
  const { at } = await ask(t, [color, fruit], { lang: 'en' }), card = at()
  assert.deepEqual([card.page, card.actions, card.option('红').querySelector('em').textContent, card.field.placeholder], ['1 of 2', ['Skip'], 'Recommended', 'Other answer'])
})
