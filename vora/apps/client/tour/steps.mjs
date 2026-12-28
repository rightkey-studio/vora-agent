/**
 * What the tour shows, one part of the window after the other. `at` names the parts that are lit, `side` where the card stands, `moods`
 * what Vora does once she has spoken; `==this==` in a line is the part that is marked. The canvas itself is still the website's: once the
 * app has its own, the sentence that says so goes.
 */
const copy = {
  zh: {
    skip: '跳过', back: '上一步', next: '下一步', start: '开始使用', chat: '开始聊天', place: (at, all) => `第 ${at} 步，共 ${all} 步`,
    canvas: ['画布模式', '做图、做视频用它，资产都存在==云端==。\n画布暂时要在==网页==里操作。\n需登录 ==Vora 账号==，消耗 ==Vora 积分==。'],
    work: ['全能模式', '其他事都在这里办，它是==本机模式==。\n直接操作你的电脑，数据都存在==本地==。'],
    fresh: ['新建对话', '单独做一件事，就==新建对话==。要用电脑里的文件，就建在==项目==里。'],
    partners: ['伙伴', '我们一直在这==一个聊天==里聊，我会记住你。'],
    assets: ['资产和精选', '你的文件都在==资产==里，找灵感看==精选==。'],
    first: ['第一张画布', '点==加号==自己新建，或者在下面说要做什么，我来排。'],
    bare: ['第一张画布', '点==加号==新建，在浏览器里打开。'],
  },
  en: {
    skip: 'Skip', back: 'Back', next: 'Next', start: 'Get started', chat: 'Start chatting', place: (at, all) => `Step ${at} of ${all}`,
    canvas: ['Canvas mode', 'For images and videos. Everything is kept in the ==cloud==.\nFor now, canvases open on the ==website==.\nNeeds a ==Vora account== and uses ==Vora credits==.'],
    work: ['General mode', 'For everything else. It works ==on this computer==.\nIt acts on your computer directly, and data stays ==local==.'],
    fresh: ['New chat', 'For one separate task, start a ==new chat==. To use files on your computer, start it in a ==project==.'],
    partners: ['Partners', 'You and I always talk in this ==one chat==, and I remember you.'],
    assets: ['Assets and Featured', 'Your files are all in ==Assets==. For ideas, look at ==Featured==.'],
    first: ['Your first canvas', 'Press the ==plus== to make one, or say below what you want and I’ll lay it out.'],
    bare: ['Your first canvas', 'Press the ==plus== to make one. It opens in the browser.'],
  },
}

/** How many steps are about the two modes, which are explained once. */
export const COMMON = 2

/**
 * @param {'work' | 'canvas'} mode
 * @param {'zh' | 'en'} lang
 * @param {boolean} ready Whether a model can be used, so that Vora can lay a canvas out.
 */
export function stepsOf(mode, lang, ready) {
  const t = copy[lang]
  const step = (words, rest) => ({ title: t[words][0], line: t[words][1], next: t.next, ...rest })
  const half = (value, moods) => step(value, { id: value, at: [`.mode-switch [data-value=${value}]`], pad: 5, round: 99, side: 'below', moods })
  return [
    half('canvas', ['question', 'acknowledge']), half('work', ['happy', 'acknowledge']),
    ...mode === 'work' ? [
      step('fresh', { id: 'new', at: ['#task-create'], pad: 4, round: 14, side: 'right', moods: ['acknowledge', 'question'] }),
      step('partners', { id: 'partners', at: ['#rail-partners'], pad: 4, round: 12, side: 'right', moods: ['happy', 'acknowledge'], next: t.chat }),
    ] : [
      step('assets', { id: 'assets', at: ['#nav-assets', '#nav-featured'], pad: 4, round: 12, side: 'right', moods: ['acknowledge', 'smile'] }),
      // Here the lit part can be used, and that ends the tour.
      step(ready ? 'first' : 'bare', { id: 'canvas', at: ['.canvas-stage', '.canvas-dock'], pad: 8, round: 30, side: 'left', open: true, moods: ['happy', 'question'], next: t.start }),
    ],
  ]
}
export const labelsOf = lang => copy[lang]
