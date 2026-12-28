// What the product itself says and shows of the first talk (first-talk.js). The rest of it is the model's own words, and
// what the user may answer is suggested by the quick model like anywhere else (engine/suggestion.js).
// What she can show is sent as the user's words, so the host knows it by its text.

export const WORDS = {
  zh: {
    hello: '你好，我是 Vora。', who: '先认识一下，我该怎么称呼你？', connect: '先接一个模型，我们就能开始了。',
    callMe: name => `叫我 ${name}`,
    offers: { team: '帮我组一支团队', group: '拉个群聊一件事', play: '陪我演一场戏', daily: '每天早上给我讲一件事' },
  },
  en: {
    hello: 'Hi, I’m Vora.', who: 'First things first: what should I call you?', connect: 'Connect a model first, and we can start.',
    callMe: name => `Call me ${name}`,
    offers: { team: 'Build me a team', group: 'Start a group chat', play: 'Play out a scene with me', daily: 'Tell me something every morning' },
  },
}
