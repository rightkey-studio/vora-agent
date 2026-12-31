/** What the context view and the developer tools say, in both languages. */

export const count = value => Math.round(value).toLocaleString('en-US')
/** @returns {string} A count short enough for an axis or a sentence. */
export function short(value, lang) {
  const [unit, size] = lang === 'zh' ? [' 万', 10_000] : value >= 1_000_000 ? ['M', 1_000_000] : ['k', 1_000]
  return value >= 10_000 ? (value / size).toFixed(1).replace(/\.0$/, '') + unit : count(value)
}
export const share = (part, whole) => {
  const value = whole ? part / whole * 100 : 0
  return value > 0 && value < 1 ? '<1%' : Math.round(value) + '%'
}

/** What the reader sees each kind of a context's parts as. The kinds come from core/engine/message-context.js and the engines' readers. */
const kinds = {
  zh: {
    base: '基础提示词', permissions: '权限说明', environment: '运行环境', instructions: '附加指令', engine: '引擎附加',
    tool: '工具', skill: '技能', 'engine-skills': '技能清单',
    identity: '身份与边界', name: '名字', 'job-title': '岗位', description: '岗位职责', origin: '来历', soul: '人格', 'partner-instructions': '补充说明', 'spoken-language': '说话语言',
    'memory-rules': '记忆规则', memory: '记忆索引', 'task-rules': '工作规则', apps: '应用', 'quick-rules': '快速回复规则', 'group-rules': '群聊发言规则',
    profile: '关于你', projects: '关联的项目', project: '当前项目', 'project-rules': '说明文件',
    summary: '压缩后的摘要', assistant: '回答', thinking: '思考', 'tool-call': '调用', 'tool-result': '返回的内容',
    handoff: '交接说明', lead: '当前情况', clock: '时间', attachment: '附件', input: '你说的',
  },
  en: {
    base: 'Base prompt', permissions: 'Permissions', environment: 'Environment', instructions: 'Added instructions', engine: 'Added by the engine',
    tool: 'Tool', skill: 'Skill', 'engine-skills': 'Skill list',
    identity: 'Identity and limits', name: 'Name', 'job-title': 'Job title', description: 'Responsibilities', origin: 'Where it comes from', soul: 'Personality', 'partner-instructions': 'Extra instructions', 'spoken-language': 'Spoken language',
    'memory-rules': 'Memory rules', memory: 'Memory index', 'task-rules': 'Working rules', apps: 'Apps', 'quick-rules': 'Quick reply rules', 'group-rules': 'Group speaking rules',
    profile: 'About you', projects: 'Linked projects', project: 'Current project', 'project-rules': 'Instruction file',
    summary: 'Compaction summary', assistant: 'Answer', thinking: 'Reasoning', 'tool-call': 'Call', 'tool-result': 'Returned content',
    handoff: 'Handoff', lead: 'Current situation', clock: 'Time', attachment: 'Attachment', input: 'You said',
  },
}

const zh = {
  title: '上下文', comma: '，', order: '按发给模型的顺序', whichModel: '哪个模型', whichPartner: '哪位伙伴', what: '看什么', usage: '用量', parts: '结构',
  lanes: { work: '工作模型', quick: '快速模型', speak: '群里说话' },
  loading: '正在读取…', failed: '读取失败', retry: '重试', none: '还没有发过消息', noneInGroup: '伙伴还没有在群里说过话', noneOfPartner: '这位伙伴还没有在群里说过话', select: '选一段对话看上下文',
  past: number => `第 ${number} 条消息时的样子`, latest: '回到最新',
  notes: { unrecorded: '这条消息早于上下文记录，工具和技能没有列出', lost: engine => `没有找到 ${engine} 的会话记录，只列出 Vora 加进去的部分` },
  categories: { engine: '引擎', tools: '工具', partner: '伙伴', you: '你和项目', history: '聊天记录', message: '这条消息' },
  kinds: kinds.zh,
  engineTools: '引擎自带的工具', voraTools: 'Vora 的工具', uncounted: '未计入', deferred: '按需加载', copies: count => `历史副本（${count} 份）`, copy: number => `第 ${number} 份`,
  several: (name, count) => `${name}（${count} 份）`, thisTurn: '回答这条消息时', untitled: '没有文字的消息', profileName: '怎么称呼你', profileAbout: '习惯和偏好', profileLearned: 'Vora 了解到的', otherRules: '其他说明',
  rest: '未归类', unseen: '引擎未提供', used: '已用', of: size => `共 ${size} tokens`, usedShare: value => `已用 ${value}`, tokens: 'tokens',
  windowLabel: (used, size) => `已用 ${used}，共 ${size}`, estimated: '约', tidyingAt: (size, minutes) => `聊到 ${size}、又停了 ${minutes} 分钟，会自动整理一次`, tidying: '自动整理', tidyingPlace: '自动整理的位置',
  part: (name, value, part) => `${name} ${value}，${part}`, others: count => `另外 ${count} 项`,
  restNote: '引擎没说明的部分，比如它自己的思考，加上各部分按字数估算的误差。', unseenNote: engine => `${engine} 只告诉我们用了多少，不给内容。里面是它自己的提示词、工具和聊天记录。`,
  eachMessage: '每条消息', whichMessage: '第几条消息', nth: number => `第 ${number} 条`, nthInput: (number, value) => `第 ${number} 条，输入 ${value}`,
  input: '输入', kept: '命中缓存', missed: '未命中', output: '输出', requests: '请求', times: count => `${count} 次`, occupied: '占用',
  total: (input, kept, output) => `整段对话累计输入 ${input}，${kept} 命中缓存，输出 ${output}`,
  found: '可优化项', foundCopies: count => `规则有 ${count} 份历史副本`, foundCopiesNote: tokens => `占 ${tokens} tokens，新开一段对话可以清掉`,
  foundTurn: name => `「${name}」占用最多`, foundTurnNote: (tokens, files) => `${tokens} tokens${files ? '，多数是工具返回的内容' : ''}`,
  foundMissed: count => `${count} 条消息未命中缓存`, foundMissedNote: (numbers, tokens) => `第 ${numbers.join('、')} 条，重新处理了 ${tokens} tokens`,
  search: '搜索', searchLabel: '搜索内容', clear: '清除', only: '只看哪些', show: { all: '全部', can: '能改的', system: '系统自带', edited: '改过的' },
  empty: { can: '这里没有能改的', system: '这里没有系统自带的', edited: '这里还没有改过的' }, nothing: '没有找到', pick: '选一项看内容', helpOf: name => name + '的说明',
  next: '下一条生效', edited: '改过', canEdit: '能改', shipped: '系统自带',
  from: '来自', scope: '影响', file: '文件', setting: '设置', question: '问题', open: '打开', sentThen: '那条消息发出时的内容，只能看', viewOnly: '，只能看', noSetting: '没有对应的设置，直接在这里改',
  owners: { set: '你的内容，更新不会覆盖', file: '你的文件，更新不会覆盖', rule: '默认规则，你改过的会保留', vora: 'Vora Agent 系统自带', built: '引擎自带', auto: '自动产生' },
  warn: '不建议修改，下次更新会被覆盖。想长期生效，请提 PR。', warnEdited: '你改过这一份，下次更新会被覆盖。想长期生效，请提 PR。', github: '去 GitHub',
  changed: '你改过这一份，下一条消息开始用新的', slots: '占位', slotsNote: '发送时会换成对应的内容，要留着',
  read: '排版', raw: '原文', display: '显示方式', undo: '撤销', save: '保存', reset: '恢复默认', duplicate: '复制', copied: '已复制', copyFailed: '复制失败，请再试一次',
  saved: '已保存，下一条消息生效', savedShipped: '已保存，下次更新会被覆盖', wasReset: '已恢复默认', blank: '不能为空', missingSlots: names => `少了 ${names.join('、')}，补上再保存`,
  reply: { openOutside: '在默认浏览器打开', copyLink: '复制链接', copied: '已复制', failed: '复制失败，请再试一次', image: '图片' },
  body: name => name + '的正文', cut: count => `只显示前 ${count} 个字符`,
  places: { about: '个性化，关于我', rules: '个性化，规则', profile: '伙伴设置，资料', memory: '伙伴设置，记忆', voice: '伙伴设置，音色', environment: '伙伴设置，环境', capabilities: '伙伴设置，能力', group: '群聊设置' },
  scopes: { everyone: '所有伙伴都用这一份', vora: '只有 Vora 用', partner: name => `只影响${/^[!-~]/.test(name) ? ' ' : ''}${name}`, seen: '所有伙伴都看得到', folder: '在这个文件夹里干活的伙伴都会读到', noted: '伙伴自己记下的，你也可以改', listed: '只有名字和一句说明，用到时才读全文', loaded: '用到哪个才读哪个的说明', again: '每条消息都重新取一次' },
  help: {
    usage: '这段对话占了多少 tokens，分别被什么占用。', parts: '发给模型的全部内容，从上到下就是发送顺序。能改的可以直接在正文里改。',
    engine: '引擎自己的提示词、权限说明和运行环境。由引擎提供，这里只能看。', tools: '模型能调用的工具和技能的说明。工具越多，每次固定占用越多。', partner: '伙伴的规则、名字、岗位、人格和记忆。',
    you: '你的称呼、习惯和偏好，以及项目里的说明文件。', history: '之前的消息、工具调用和返回的内容。聊得越久占得越多。', message: '你这次发的内容和附件，以及自动附上的时间和项目状态。',
    occupied: '上面细条是模型的整个上下文窗口，下面把已用的部分拉开，按类别显示。虚线是自动整理的位置。', eachMessage: '一根柱子是一条消息，高度是发给模型的 tokens。点一根，看那条消息发出时的上下文。',
    input: '这条消息的最后一次请求发给模型的 tokens。', kept: '和上一次请求相同、引擎不用重新处理的部分。更快，也更便宜。', missed: '引擎要重新处理的部分。', output: '模型这次写出的 tokens。', requests: '回答这条消息，一共请求了模型几次。每用一次工具就多一次。',
    found: '从用量里数出来的问题。点一项跳到对应的位置。', rest: '引擎报的总数减去下面各项之和，比如模型自己的思考，还有按字数估算的误差。', unseen: '这个引擎只报总数，不给内容。',
    copies: '规则或记忆改动后，引擎会再存一整份，旧的不删。新开一段对话就没有了。', voraTools: 'Vora 给伙伴的工具。用到时才读说明的不计入占用。', engineTools: '引擎自己带的工具，名字和参数由它决定。',
    learned: 'Vora 每天看一次你最近写的话，记下来的内容。', identity: '说明伙伴是谁，哪些事要先问你。', 'memory-rules': '告诉伙伴什么值得记、怎么查以前的事。', memory: '每条记忆一行，每次对话都会带上。', soul: '伙伴的性格和说话方式，存在 SOUL.md。',
    base: '引擎写好的系统提示词，每次都带上。', permissions: '引擎允许伙伴做什么、不允许做什么。', environment: '当前文件夹、系统和日期。', instructions: '引擎另外附上的指令。',
    name: '伙伴叫什么。', 'job-title': '伙伴的岗位名。', description: '伙伴负责什么，写在伙伴设置的资料里。', origin: '哪位伙伴建的、什么时候、为什么。新建时自动记下。', 'partner-instructions': '另外附给这位伙伴的说明。', 'spoken-language': '发语音消息和通话时说的语言，写在伙伴设置的音色里。', 'task-rules': '用工作模型做事时附带的规则。', apps: '这位伙伴能用的应用，各自能做什么，在能力里开关。',
    profile: '你的称呼、习惯和偏好，加上 Vora 了解到的。', projects: '这位伙伴默认在哪些项目里干活。', project: '这段对话在哪个项目里、项目有哪些文件夹。',
    summary: '聊得太长时，引擎把前面的内容整理成的一份摘要。', handoff: '换引擎或新开会话时，带过去的前情。', lead: '发消息时自动附上的项目和任务状态。', clock: '发消息时自动附上的时间。', attachment: '这条消息带的图片和文件，不计入估算。',
    'group-rules': '伙伴在群里说话时读的提示词。', 'quick-rules': '快速模型先回应时用的提示词。', 'engine-skills': '每个技能只带名字和一句说明，全文用到时才读。', 'project-rules': '项目根目录的 AGENTS.md。在这个项目里干活的伙伴每次都会读。',
  },
}

const en = {
  title: 'Context', comma: ', ', order: 'In the order the model reads it', whichModel: 'Model', whichPartner: 'Partner', what: 'View', usage: 'Usage', parts: 'Structure',
  lanes: { work: 'Work model', quick: 'Quick model', speak: 'In the group' },
  loading: 'Loading…', failed: 'Could not load', retry: 'Retry', none: 'No messages yet', noneInGroup: 'No partner has spoken in this group yet', noneOfPartner: 'This partner has not spoken in this group yet', select: 'Pick a chat to see its context',
  past: number => `As it was at message ${number}`, latest: 'Back to latest',
  notes: { unrecorded: 'This message is older than context records. Tools and skills are not listed', lost: engine => `The session record of ${engine} was not found. Only what Vora added is listed` },
  categories: { engine: 'Engine', tools: 'Tools', partner: 'Partner', you: 'You and project', history: 'Conversation', message: 'This message' },
  kinds: kinds.en,
  engineTools: 'Tools from the engine', voraTools: 'Tools from Vora', uncounted: 'Not counted', deferred: 'On demand', copies: count => `Past copies (${count})`, copy: number => `Copy ${number}`,
  several: (name, count) => `${name} (${count})`, thisTurn: 'While answering this message', untitled: 'Message without text', profileName: 'What to call you', profileAbout: 'Habits and preferences', profileLearned: 'What Vora learned', otherRules: 'Other instructions',
  rest: 'Unclassified', unseen: 'Not shared by the engine', used: 'Used', of: size => `of ${size} tokens`, usedShare: value => `${value} used`, tokens: 'tokens',
  windowLabel: (used, size) => `${used} of ${size} used`, estimated: 'About', tidyingAt: (size, minutes) => `Compacted once the chat passes ${size} and rests for ${minutes} minutes`, tidying: 'Auto compaction', tidyingPlace: 'Where auto compaction starts',
  part: (name, value, part) => `${name} ${value}, ${part}`, others: count => `${count} more`,
  restNote: 'What the engine does not explain, such as its own reasoning, and the error of estimating each part by its length.', unseenNote: engine => `${engine} only says how much is used, not what it holds: its own prompt, tools and the conversation.`,
  eachMessage: 'Each message', whichMessage: 'Message', nth: number => `Message ${number}`, nthInput: (number, value) => `Message ${number}, input ${value}`,
  input: 'Input', kept: 'Cached', missed: 'Uncached', output: 'Output', requests: 'Requests', times: count => String(count), occupied: 'Used',
  total: (input, kept, output) => `Whole chat: ${input} input, ${kept} cached, ${output} output`,
  found: 'Worth a look', foundCopies: count => `${count} past copies of the rules`, foundCopiesNote: tokens => `${tokens} tokens. A new chat starts without them`,
  foundTurn: name => `“${name}” takes the most`, foundTurnNote: (tokens, files) => `${tokens} tokens${files ? ', mostly returned by tools' : ''}`,
  foundMissed: count => `${count} messages missed the cache`, foundMissedNote: (numbers, tokens) => `Message ${numbers.join(', ')}: ${tokens} tokens processed again`,
  search: 'Search', searchLabel: 'Search content', clear: 'Clear', only: 'Show', show: { all: 'All', can: 'Editable', system: 'Built in', edited: 'Changed' },
  empty: { can: 'Nothing here can be edited', system: 'Nothing here is built in', edited: 'Nothing here was changed' }, nothing: 'Nothing found', pick: 'Pick an item to read it', helpOf: name => 'About ' + name,
  next: 'From next message', edited: 'Changed', canEdit: 'Editable', shipped: 'Built in',
  from: 'From', scope: 'Affects', file: 'File', setting: 'Setting', question: 'Problem', open: 'Open', sentThen: 'As sent with that message. View only', viewOnly: '. View only', noSetting: 'No setting for this. Edit it here',
  owners: { set: 'Yours. Updates keep it', file: 'Your file. Updates keep it', rule: 'Default rule. Your changes are kept', vora: 'Built into Vora Agent', built: 'From the engine', auto: 'Generated' },
  warn: 'Not meant to be edited. The next update overwrites it. For a lasting change, open a PR.', warnEdited: 'You changed this. The next update overwrites it. For a lasting change, open a PR.', github: 'GitHub',
  changed: 'You changed this. It applies from your next message', slots: 'Slots', slotsNote: 'Filled in when sent. Keep them',
  read: 'Formatted', raw: 'Source', display: 'Display', undo: 'Undo', save: 'Save', reset: 'Restore default', duplicate: 'Copy', copied: 'Copied', copyFailed: 'Copy failed. Try again',
  saved: 'Saved. Applies from your next message', savedShipped: 'Saved. The next update overwrites it', wasReset: 'Default restored', blank: 'This cannot be empty', missingSlots: names => `Put back ${names.join(', ')} before saving`,
  reply: { openOutside: 'Open in default browser', copyLink: 'Copy link', copied: 'Copied', failed: 'Copy failed. Try again', image: 'Image' },
  body: name => name + ' text', cut: count => `Showing the first ${count} characters`,
  places: { about: 'Personalization, About me', rules: 'Personalization, Rules', profile: 'Partner settings, Profile', memory: 'Partner settings, Memory', voice: 'Partner settings, Voice', environment: 'Partner settings, Environment', capabilities: 'Partner settings, Abilities', group: 'Group settings' },
  scopes: { everyone: 'Every partner uses this one', vora: 'Only Vora', partner: name => `Only ${name}`, seen: 'Every partner sees it', folder: 'Every partner working in this folder reads it', noted: 'Written by the partner. You can edit it too', listed: 'Name and one line each. The full text is read when used', loaded: 'A tool is described only once it is needed', again: 'Read again for every message' },
  help: {
    usage: 'How many tokens this chat takes, and what takes them.', parts: 'Everything sent to the model, top to bottom in the order it is sent. What can be edited is edited right in the text.',
    engine: 'The engine’s own prompt, permissions and environment. Supplied by the engine, view only.', tools: 'Descriptions of the tools and skills the model can use. More tools take more room every time.', partner: 'The partner’s rules, name, job, personality and memory.',
    you: 'What to call you, your habits and preferences, and the project’s instruction file.', history: 'Earlier messages, tool calls and what they returned. It grows with the chat.', message: 'What you sent with its attachments, and the time and project state added to it.',
    occupied: 'The thin bar is the model’s whole context window. Below, the used part is drawn out by category. The dashed line marks auto compaction.', eachMessage: 'One column per message, as high as the tokens sent. Pick one to see the context as it was then.',
    input: 'Tokens sent with the last request of this message.', kept: 'The part unchanged since the last request, which the engine need not process again. Faster and cheaper.', missed: 'The part the engine had to process again.', output: 'Tokens the model wrote.', requests: 'Requests made to answer this message. Each tool use adds one.',
    found: 'Counted from the usage. Pick one to go there.', rest: 'The engine’s total less the parts below, such as the model’s own reasoning and estimation error.', unseen: 'This engine reports a total without its content.',
    copies: 'After rules or memory change, the engine keeps a whole new copy beside the old ones. A new chat starts without them.', voraTools: 'Tools Vora gives the partner. Those described on demand are not counted.', engineTools: 'The engine’s own tools, named and defined by it.',
    learned: 'What Vora noted from your recent messages, looked at once a day.', identity: 'Who the partner is, and what it asks you first.', 'memory-rules': 'What to remember and how to look up the past.', memory: 'One line per memory, sent every time.', soul: 'The partner’s character and way of speaking, kept in SOUL.md.',
    base: 'The engine’s own system prompt, sent every time.', permissions: 'What the engine lets the partner do.', environment: 'The current folder, system and date.', instructions: 'Further instructions from the engine.',
    name: 'What the partner is called.', 'job-title': 'The partner’s job title.', description: 'What the partner is responsible for, from its profile.', origin: 'Which partner made it, when and why. Noted when it was made.', 'partner-instructions': 'Further instructions for this partner.', 'spoken-language': 'What it speaks in voice messages and calls, set with its voice.', 'task-rules': 'Rules for work done by the work model.', apps: 'The apps this partner can use and what each is for, switched under its abilities.',
    profile: 'What to call you, your habits and preferences, and what Vora learned.', projects: 'The projects this partner works in by default.', project: 'The project of this chat and its folders.',
    summary: 'When a chat grows too long, the engine sums up its earlier part.', handoff: 'What came before, brought along to a new engine or session.', lead: 'The state of the project and tasks, added when you send.', clock: 'The time, added when you send.', attachment: 'Pictures and files of this message, not estimated.',
    'group-rules': 'The prompt a partner reads when speaking in a group.', 'quick-rules': 'The prompt of the quick model that answers first.', 'engine-skills': 'Each skill has its name and one line. The full text is read when used.', 'project-rules': 'AGENTS.md in the project folder, read by every partner working there.',
  },
}

export const copies = { zh, en }
