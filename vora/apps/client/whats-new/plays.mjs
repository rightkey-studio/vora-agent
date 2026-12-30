/** The small plays of the guide, in either language. Each is where it begins and what happens then, in milliseconds after the one before; it rests at its end and begins again. All of it is made up. */
const words = {
  zh: {
    people: { vora: ['Vora', ''], clara: ['苏可颂', '创意导演'], claire: ['叶知微', '内容编辑'], kai: ['陈野', '全栈工程师'], nora: ['许雾', '交互设计师'], luna: ['林小满', '海报设计师'] }, party: '元旦活动',
    need: '元旦海报没人做，你安排一下', making: '海报要连着做几版，我建一位专门做海报的伙伴。', hello: '你好，我是林小满，Vora 刚把我建出来，帮你做元旦海报。先出三版方向，你想要热闹一点，还是安静一点？',
    kick: '元旦活动页要在零点上线，你们看怎么分', clara: '我来定方向，主打倒计时。@叶知微 写标题和活动说明。@陈野 先把页面搭起来。', claire: '好，先出两版标题。', kai: '页面我来搭，手机和电脑一起做。',
    copy: '写标题和说明', page: '写活动页', copied: '标题写好了：「零点见」。活动说明也在文档里。', done: '活动页好了，已经放到测试地址，手机和电脑都看过。', left: '好，先不放，页面留在我这边。需要时说一声。',
    aim: '把活动页放到测试地址', why: '手机要能打开看', handed: '@陈野 先把页面搭起来。手机和电脑都要能看，做完放到测试地址。', steps: ['读了官网项目的页面模板', '写了 6 个文件', '在电脑和手机尺寸下各看了一遍'],
    more: '标题再大一点，手机上不够醒目', again: '好，标题放大到两行，改完还放在原来的测试地址。',
  },
  en: {
    people: { vora: ['Vora', ''], clara: ['Clara', 'Creative director'], claire: ['Claire', 'Copy editor'], kai: ['Kai', 'Full-stack engineer'], nora: ['Nora', 'Interaction designer'], luna: ['Luna', 'Poster designer'] }, party: 'New Year event',
    need: 'Nobody is on the New Year posters. Can you sort it out?', making: 'They need a few rounds, so I’ll make a partner just for posters.', hello: 'Hi, I’m Luna. Vora just made me to do your New Year posters. I’ll start with three directions: lively, or calm?',
    kick: 'The New Year page goes live at midnight. How do you want to split it?', clara: 'I’ll set the direction: a countdown. @Claire write the headline and the details. @Kai start on the page.', claire: 'On it, two headlines first.', kai: 'I’ll build the page, for phone and desktop together.',
    copy: 'Write the headline and details', page: 'Build the event page', copied: 'Headline done: “See you at midnight”. The details are in the document too.', done: 'The page is ready on the test address. I checked it on phone and desktop.', left: 'All right, I’ll keep it here for now. Tell me when you want it up.',
    aim: 'Put the event page on the test address', why: 'It has to open on a phone', handed: '@Kai start on the page. It has to work on phone and desktop, and goes on the test address when done.', steps: ['Read the page templates of the website', 'Wrote 6 files', 'Checked it at phone and desktop size'],
    more: 'Make the headline bigger, it gets lost on a phone', again: 'Done. The headline now takes two lines, on the same test address.',
  },
}
const AVATARS = { luna: 'gallery:qingci' }

const mine = text => ({ by: 'me', text }), said = (by, text, job) => ({ by, text, job })
const add = (...rows) => state => ({ ...state, typing: null, rows: [...state.rows, ...rows] })
const typing = by => state => ({ ...state, typing: by })
const point = (at, press) => state => ({ ...state, point: { at, press } })
const job = (id, change) => state => ({ ...state, jobs: { ...state.jobs, [id]: { ...state.jobs[id], ...change } } })
const all = (...changes) => state => changes.reduce((now, change) => change(now), state)
const log = (...rows) => state => ({ ...state, log: [...state.log, ...rows] })

/** @param {'zh' | 'en'} lang @returns The sample partners, their group, the plays and what is asked for in one of them. */
function make(lang) {
  const w = words[lang], partners = Object.entries(w.people).map(([id, [name, jobTitle]]) => ({ id, name, jobTitle, kind: id === 'vora' ? 'default' : 'partner', avatar: id === 'vora' ? '' : AVATARS[id] ?? 'gallery:' + id }))
  const JOBS = { copy: { id: 'copy', who: 'claire', title: w.copy, state: 'running' }, page: { id: 'page', who: 'kai', title: w.page, state: 'running' } }
  const EMPTY = { chat: 'party', rows: [], jobs: {}, typing: null, point: null, side: false, log: [], draft: '' }
  const KICK = mine(w.kick)
  const SPLIT = [said('clara', w.clara), said('claire', w.claire, 'copy'), said('kai', w.kai, 'page')]
  const COPIED = said('claire', w.copied)
  const DONE = said('kai', w.done), LEFT = said('kai', w.left)
  const ASK = { id: 'deploy', aim: w.aim, why: w.why, code: 'pnpm --filter @site/new-year build && rsync -az dist/new-year/ preview@test.example.com:/srv/preview/new-year/' }

  const HALF = { ...EMPTY, rows: [KICK, ...SPLIT, COPIED], jobs: { copy: { ...JOBS.copy, state: 'done' }, page: JOBS.page } }
  const WHOLE = { ...HALF, rows: [...HALF.rows, DONE], jobs: { ...HALF.jobs, page: { ...JOBS.page, state: 'done', answer: 'allowed' } },
    log: [{ handed: w.handed }, { steps: [['folder', w.steps[0]], ['edit', w.steps[1]], ['globe', w.steps[2]]] }, { answer: 'allowed' }, said('kai', DONE.text), { sent: true }] }
  const MORE = w.more

  const PLAYS = {
    partner: { from: { ...EMPTY, chat: 'vora', rows: [mine(w.need), said('vora', w.making)] }, rest: 4200, then: [
      [1100, add({ made: 'luna' })], [1300, point('.gc-made > button')], [900, point('.gc-made > button', true)],
      [320, state => ({ ...state, chat: 'luna', rows: [], typing: 'luna', point: null })],
      [1500, add(said('luna', w.hello))]] },
    work: { from: { ...EMPTY, rows: [KICK] }, rest: 4200, then: [
      [700, typing('clara')], [1000, add(SPLIT[0])], [900, typing('claire')], [700, all(add(SPLIT[1]), job('copy', JOBS.copy))], [500, typing('kai')], [700, all(add(SPLIT[2]), job('page', JOBS.page))],
      [1700, all(add(COPIED), job('copy', { state: 'done' }))]] },
    ask: { from: { ...HALF, jobs: { ...HALF.jobs, page: { ...JOBS.page, asks: true } } }, then: [] },
    child: { from: WHOLE, rest: 3600, then: [
      [900, point('[data-job=page] .gc-job')], [900, point('[data-job=page] .gc-job', true)], [320, state => ({ ...state, side: true, point: null })],
      [2200, state => ({ ...state, draft: MORE.slice(0, Math.ceil(MORE.length / 2)) })], [350, state => ({ ...state, draft: MORE })], [700, all(log(mine(MORE)), state => ({ ...state, draft: '' }))],
      [600, state => ({ ...state, sideTyping: true })], [900, all(log(said('kai', w.again)), state => ({ ...state, sideTyping: false }))]] },
  }
  // What the user's answer sets off: the work goes on, or stops.
  const ANSWERED = {
    allowed: [[0, job('page', { asks: false, answer: 'allowed' })], [900, typing('kai')], [900, all(add(DONE), job('page', { state: 'done' }))]],
    rejected: [[0, job('page', { asks: false, answer: 'rejected' })], [900, typing('kai')], [900, all(add(LEFT), job('page', { state: 'stopped' }))]],
  }
  return { partners, nameOf: id => w.people[id]?.[0] ?? '', party: { id: 'party', name: w.party, avatar: 'icon:megaphone:25' }, task: w.page, PLAYS, ANSWERED, ASK }
}
const made = new Map()
export const sampleOf = lang => made.get(lang) ?? made.set(lang, make(lang)).get(lang)
