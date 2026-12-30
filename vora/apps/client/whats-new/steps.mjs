/**
 * What the guide after an update shows. One guide at a time: the next replaces these steps, plays.mjs and `VERSION` (docs/whats-new).
 * A step with a `play` is acted out on the stage, and `aim` is what in it the card points at: a part, or how far down. The others light a part of the window.
 */
/** The version these changes come with. */
export const VERSION = '0.1.15'

const copy = {
  zh: {
    log: '更新日志', demo: '演示', message: name => name === 'Vora' ? '给 Vora 发消息' : `给${name}发消息`,
    canvas: ['画布', '更新好了，先看==画布==。\n这里操作的就是==在线版的画布==，改了、删了，网页上也会变。\n文件都存在==云端==，不在这台电脑上。'],
    partner: ['新伙伴', '我建好一位伙伴，会递给你==一张卡片==。\n点进去，TA 会先==打招呼==。'],
    work: ['群里派活', '派出去的活，每件只占==一行==。\n过程不刷屏，做完在群里==报结果==。'],
    ask: ['等你批准', '要你点头的事，就在那位伙伴的==消息下面==。\n点一下==批准==试试。'],
    allowed: '就是这样，批完 TA 就==接着做==。', rejected: '拒绝也行，TA 会==停下来==等你。',
    child: ['子会话', '点开那一行，就是这件活的==全过程==。\n做完了，也能在这里==补充要求==。'],
    context: ['上下文', '每段对话右侧都能打开==上下文==。\n发给模型的==是什么==、==占了多少==，都在这里。'],
    tools: ['开发者工具', '在==更多==里打开。\n每位伙伴、每个技能、每段提示词，由什么组成、在哪改，都==看得见==。'],
    toolsOnTop: '在==侧栏==里打开。\n每位伙伴、每个技能、每段提示词，由什么组成、在哪改，都==看得见==。',
  },
  en: {
    log: 'Changelog', demo: 'Demo', message: name => `Message ${name}`,
    canvas: ['Canvases', 'You’re up to date. First, ==canvases==.\nThese are your ==online canvases==: what you change or delete here changes on the web too.\nFiles are kept in the ==cloud==, not on this computer.'],
    partner: ['New partners', 'When I make a partner you get ==a card==.\nOpen it and they ==say hello== first.'],
    work: ['Work in groups', 'Each task handed out takes ==one line==.\nNo running commentary: the ==result== comes back to the group.'],
    ask: ['Your approval', 'What needs your OK is right ==below the message== of that partner.\nPress ==Approve== to try it.'],
    allowed: 'That’s it. They ==carry on== right away.', rejected: 'That works too. They ==stop== and wait for you.',
    child: ['Side chats', 'Open that line to see ==all of the work==.\nEven when it is done you can ==ask for more== here.'],
    context: ['Context', 'Open ==Context== on the right of any chat.\nIt shows ==what== the model is sent and ==how much== room it takes.'],
    tools: ['Developer tools', 'Open them under ==More==.\n==See== what every partner, skill and prompt is made of, and where to change it.'],
    toolsOnTop: 'Open them in the ==sidebar==.\n==See== what every partner, skill and prompt is made of, and where to change it.',
  },
}
export const wordsOf = lang => copy[lang]

const STEPS = [
  { id: 'canvas', at: ['.mode-switch [data-value=canvas]'], round: 99, moods: ['happy', 'acknowledge'] },
  { id: 'partner', play: 'partner', aim: .78, moods: ['acknowledge', 'smile'] },
  { id: 'work', play: 'work', aim: .57, moods: ['acknowledge', 'smile'] },
  { id: 'ask', play: 'ask', aim: '[data-ask]', moods: ['question', 'acknowledge'] },
  { id: 'child', play: 'child', aim: .3, moods: ['happy', 'acknowledge'] },
  { id: 'context', at: ['.workspace-panel', '#open-workspace'], moods: ['question', 'smile'] },
  { id: 'tools', at: ['#nav-more', '.news-more', '#nav-developer-tools'], moods: ['happy', 'acknowledge'] },
]
/**
 * @param {'zh' | 'en'} lang
 * @param {{ next: string, start: string }} t The words of the buttons.
 * @param {'more' | 'top' | 'hidden'} tools Where the user keeps the developer tools; hidden, nothing is said of them.
 */
export const stepsOf = (lang, t, tools) => STEPS.filter(step => step.id !== 'tools' || tools !== 'hidden').map((step, index, all) => ({ at: [], round: 14, ...step,
  title: copy[lang][step.id][0], line: step.id === 'tools' && tools === 'top' ? copy[lang].toolsOnTop : copy[lang][step.id][1], next: index === all.length - 1 ? t.start : t.next }))
