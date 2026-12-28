// What the product itself says and offers in the first talk (first-talk.js). The rest of it is the model's own words.
// Whatever can be picked is sent as the user's words, so the host knows a pick by its text.

export const WORDS = {
  zh: {
    hello: '你好，我是 Vora。', who: '先认识一下，我该怎么称呼你？', connect: '先接一个模型，我们就能开始了。',
    skip: '先跳过', stop: '停', more: '再请一位', callMe: name => `叫我 ${name}`, keep: name => `就叫 ${name}`, think: '帮我想几个',
    styles: { plain: '干脆利落', kind: '温柔耐心', fun: '爱开玩笑' },
    offers: { team: '帮我组一支团队', group: '拉个群聊一件事', play: '陪我演一场戏', daily: '每天早上给我讲一件事' },
    scenes: ['深夜小酒馆', '被困空间站', '你来定'],
  },
  en: {
    hello: 'Hi, I’m Vora.', who: 'First things first: what should I call you?', connect: 'Connect a model first, and we can start.',
    skip: 'Skip', stop: 'Stop', more: 'Invite one more', callMe: name => `Call me ${name}`, keep: name => `Stay ${name}`, think: 'Suggest a few',
    styles: { plain: 'Short and direct', kind: 'Warm and patient', fun: 'Playful' },
    offers: { team: 'Build me a team', group: 'Start a group chat', play: 'Play out a scene with me', daily: 'Tell me something every morning' },
    scenes: ['Late-night bar', 'Stranded in space', 'You choose'],
  },
}

export const STYLES = {
  plain: '先说结论，句子短，不铺垫，不客套。',
  kind: '语气温和，慢慢说清楚；对方没听懂就换个说法再讲，不催。',
  fun: '可以开玩笑、打比方，但事情要说准；对方着急或难过时收起玩笑。',
}
