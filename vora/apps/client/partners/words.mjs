/** What the settings of a partner say in both languages: the names of the pages, and the pages for its model and its voice. The other pages are Chinese only so far. */
export const WORDS = {
  zh: {
    settings: '伙伴设置', pages: { profile: '资料', environment: '环境', capabilities: '能力', model: '模型', voice: '音色', memory: '记忆', history: '聊天记录', advanced: '高级' },
    reading: '读取中', retry: '重试', cancel: '取消',
    model: {
      work: '工作模型', workHelp: '负责动手做事：读写文件、运行命令、上网查、写内容。没开快速模型时，聊天也由它回答。',
      quick: '快速模型', quickHelp: '开启后由它马上回话，要动手的事交给工作模型在后台做，期间可以继续聊天。', quickOn: '提示词建议也用它生成', quickOff: '现在只用来生成提示词建议',
      quickGone: (name, on) => `${name} 暂不可用，${on ? '现在由工作模型回答，' : ''}提示词建议已暂停`,
      pending: name => `下次做事时换到 ${name}，只带上最近几轮原话和更早对话的提要`, none: '暂无可用模型', connect: '接入引擎',
      ask: name => `换成「${name}」？`, change: '更换', askText: '会新开一段底层会话，只带上最近几轮原话和更早对话的提要，工具调用的细节不会带过去。',
      stops: '正在进行的这一轮会停止', waits: '等待发送的消息先暂停', and: parts => parts.length ? parts.join('，') + '。' : '',
    },
    voice: {
      language: '说话语言', languageHint: '语音消息和通话都用它，临时想换就直接告诉它', follow: '跟随对话', languages: { zh: '中文', en: '英语', ja: '日语', ko: '韩语' },
      messages: '语音消息', gone: '原来选的音色已经下架，请重新选一个', calls: '实时通话', own: '默认音色', ownSub: '由 MOSS 决定', callHint: '下一通电话开始使用', pick: '选择音色', using: '使用中', use: '使用', play: '试听', stop: '停止试听',
      find: '搜索音色', loading: '正在获取官方音色', nothing: '没有匹配的音色', none: 'MOSS 没有返回可用的音色', more: '更多', noKey: '还没有填写 MOSS 密钥', enter: '填写密钥', male: '男声', female: '女声', and: '、',
    },
  },
  en: {
    settings: 'Partner settings', pages: { profile: 'Profile', environment: 'Environment', capabilities: 'Abilities', model: 'Model', voice: 'Voice', memory: 'Memory', history: 'History', advanced: 'Advanced' },
    reading: 'Loading', retry: 'Retry', cancel: 'Cancel',
    model: {
      work: 'Work model', workHelp: 'Does the work: files, commands, web search, writing. It also answers the chat while the quick model is off.',
      quick: 'Quick model', quickHelp: 'Answers right away while the work model carries on in the background, so you can keep chatting.', quickOn: 'Also writes prompt suggestions', quickOff: 'Only writes prompt suggestions now',
      quickGone: (name, on) => `${name} is unavailable. ${on ? 'The work model answers for now, and suggestions' : 'Suggestions'} are paused`,
      pending: name => `Moves to ${name} the next time it works, with the last few messages and a summary of the rest`, none: 'No models available', connect: 'Connect an engine',
      ask: name => `Change to ${name}?`, change: 'Change', askText: 'This starts a new underlying session with the last few messages and a summary of the rest. Details of tool calls are not carried over.',
      stops: 'The turn under way stops.', waits: 'Messages waiting to be sent are held.', and: parts => parts.map(part => ' ' + part).join(''),
    },
    voice: {
      language: 'Spoken language', languageHint: 'For voice messages and calls. Just ask when you want another one for a moment', follow: 'Follow the chat', languages: { zh: 'Chinese', en: 'English', ja: 'Japanese', ko: 'Korean' },
      messages: 'Voice messages', gone: 'The chosen voice is no longer offered. Choose another', calls: 'Live calls', own: 'Default voice', ownSub: 'Chosen by MOSS', callHint: 'Used from the next call on', pick: 'Choose voice', using: 'In use', use: 'Use', play: 'Play', stop: 'Stop',
      find: 'Search voices', loading: 'Getting the voices', nothing: 'No matching voices', none: 'MOSS returned no voices', more: 'More', noKey: 'No MOSS key yet', enter: 'Enter key', male: 'Male', female: 'Female', and: ', ',
    },
  },
}
