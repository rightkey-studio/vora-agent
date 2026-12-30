// What the product itself says of the first talk (first-talk.js), before the user's first answer. The rest is the model's own
// words, and what the user may answer is suggested by the quick model like anywhere else (engine/suggestion.js).
// `voice` was recorded word for word (apps/host/voice/recorded/hello-<language>.wav): with other words here, record it again.

export const WORDS = {
  zh: {
    hello: '你好，我是 Vora。',
    voice: '终于见面啦。我会记得你说过的话，也会慢慢熟悉你的习惯。不管是想聊聊天，还是有事要做，随时来找我，我都在。',
    who: '不方便听的话，右键上面那条语音，可以转文字。\n\n先认识一下，我该怎么称呼你？',
    callMe: name => `叫我 ${name}`,
  },
  en: {
    hello: 'Hi, I’m Vora.',
    voice: 'There you are, at last. I’ll remember what you tell me, and get to know your habits as we go. Whether you just feel like talking or have something to get done, come find me. I’m always here.',
    who: 'Can’t listen right now? Right-click the voice message to read it.\n\nFirst things first: what should I call you?',
    callMe: name => `Call me ${name}`,
  },
}
