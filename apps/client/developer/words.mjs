/** What the developer tools say, beside the words of the context view (../context/words.mjs). */
const zh = {
  comma: '、', title: '开发者工具', what: '看什么', views: { all: '总览', partners: '伙伴', projects: '项目', groups: '群聊', skills: '技能', prompts: '提示词' },
  viewsHelp: {
    all: '所有对话的占用，和每位伙伴的系统上下文。', partners: '每位伙伴由什么组成：资料、规则、记忆、技能、能力、对话和文件夹。', projects: '每个项目里有哪些伙伴、哪些对话，以及哪段对话改过哪个文件。',
    groups: '每个群聊的资料、成员、发言规则和派出去的活。', skills: '这台电脑上伙伴用得到的技能，按存放位置分组。', prompts: '应用会发给模型的提示词，按谁会收到分组。',
  },
  today: '今天的用量', todayHelp: '每个小时里，所有对话和群聊发给模型的和模型写出的 tokens，包括命中缓存的部分。一条消息算在它最后一次请求的那个小时。OpenCode 和 Antigravity 不提供这个数，没有算进去。', sinceHour: '和前一小时比',
  usage: '对话占用', usageHelp: '每段对话最近一次发给模型的内容，占模型上下文窗口的比例。越满越容易触发自动整理，早先的内容会被压缩成摘要。',
  talk: '对话', engine: '引擎', used: '已用', last: '上次', ofWindow: (used, window) => `${used}，共 ${window}`, showAll: count => `显示全部 ${count} 段`, uncounted: count => `另有 ${count} 段对话没有用量记录`, noTalks: '还没有对话', reading: '正在读取…',
  fixed: '系统上下文', fixedHelp: '你还没说话，每次对话就固定带上的内容：引擎提示词、工具说明、伙伴的规则和记忆、你的资料。数字是 tokens，取自每位伙伴最近的一段对话，不算群聊。', withoutEngine: count => `${count}，不含引擎`, noFixed: '伙伴回答过一次就有了',
  single: '单聊', plain: '对话', project: name => `项目「${name}」`, inGroup: (name, group) => `${name}在「${group}」`, noPartner: '不指定伙伴',
  boxes: {
    profile: ['资料', '伙伴设置里的名字、岗位、岗位职责和人格。'], rules: ['规则', '伙伴每次回答前都会读的规则。改一处，用这条规则的伙伴都会变。'], memory: ['记忆', '伙伴自己记下的事。索引每次都带上，每条的全文用到时才读。'], skills: ['技能', '这位伙伴能用的技能。平时只带名字和说明，用到时才读全文。'],
    abilities: ['能力', '伙伴能用哪些应用和连接器，以及能在 Vora 里做什么。'], talks: ['对话', '选一段，看它的上下文。'], folder: ['文件夹', '伙伴在这台电脑上的文件夹，人格和记忆都存在这里。'],
    guide: ['说明文件', '项目根目录的 AGENTS.md。在这个项目里干活的伙伴每次都会读。'], linked: ['关联的伙伴', '默认在这个项目里干活的伙伴。'], touched: ['改过的文件', '伙伴在对话里改过的文件，以及是哪段对话改的。只有 DeepSeek Harness 会给出这份记录。'], projectSkills: ['项目里的技能', '存在项目文件夹里的技能，只有在这个项目里干活时能用。'], folders: ['项目文件夹', '这个项目包含的文件夹。'],
    group: ['群资料', '群的名字、目标和工作的项目。'], members: ['成员', '群里的伙伴。选一位，看它在群里发言时的上下文。'], speaking: ['发言规则', '群聊用的系统提示词，决定谁来回答、怎么说。'], settings: ['设置', '群聊设置里的发言方式。'], handed: ['派出去的活', '群里交给某位伙伴单独做的事，各自是一段对话。'],
  },
  none: '没有', off: '已关闭', items: count => `${count} 项`, talks: count => `${count} 段`, open: '看上下文', reveal: '打开文件夹', where: '所在', size: '用量', partner: '伙伴', job: '岗位', changed: '改过的文件', by: '改过它的对话', connected: '连接器', app: '应用', about: '说明', kind: '类别',
  states: { off: '关闭', on: '开启', ask: '先问我', always: '始终允许' }, system: 'Vora 的功能', onlyPartner: name => `只影响${/^[!-~]/.test(name) ? ' ' : ''}${name}`,
  files: { soul: '人格', index: '记忆索引', memories: '每条记忆一个文件', skills: '它自己的技能', workspace: '没有项目时，它把文件写在这里' },
  now: '现在', goal: '目标', name: '名字', noGoal: '还没有目标', projects: '项目', noProjects: '没有选项目',
  homes: { shared: '通用文件夹', agent: name => `${name} 的文件夹`, partner: name => `${name}${/[!-~]$/.test(name) ? ' ' : ''}自己的`, project: name => `项目「${name}」`, app: '系统自带', appNote: '跟着应用更新' },
  who: '谁能用', everyone: '所有伙伴', nobody: '现在没有伙伴能用', inProject: '在这个项目里干活的伙伴', link: '链接到', problem: '问题',
  problems: { differs: '内容不同', undescribed: '缺说明', broken: '链接失效' }, differsFrom: names => `${names.join('、')}里有同名的，内容不一样`, undescribedNote: 'SKILL.md 里没有 description，伙伴不知道什么时候该用', brokenNote: target => `指向的 ${target} 已经不在了`, hasProblems: '有要看的问题',
  prompts: { me: ['你', '所有伙伴都会收到'], everyone: ['所有伙伴', '每位伙伴都会收到'], vora: ['Vora', '只有 Vora 会收到'], chat: ['对话', '系统自带'], group: ['群聊', '系统自带'], background: ['后台任务', '系统自带，不在对话里出现'] },
  empty: { partners: '还没有伙伴', projects: '还没有项目', groups: '还没有群聊', skills: '没有找到技能' }, members: count => `${count} 位伙伴`, noFolder: '没有文件夹', ago: { justNow: '刚刚', ago: [' 分钟前', ' 小时前', ' 天前'] },
}

const en = {
  comma: ', ', title: 'Developer tools', what: 'View', views: { all: 'Overview', partners: 'Partners', projects: 'Projects', groups: 'Groups', skills: 'Skills', prompts: 'Prompts' },
  viewsHelp: {
    all: 'How full every chat is, and the system context of every partner.', partners: 'What each partner is made of: profile, rules, memory, skills, capabilities, chats and folder.', projects: 'The partners and chats of each project, and which chat changed which file.',
    groups: 'The profile, members, speaking rules and assigned work of each group.', skills: 'The skills on this computer that partners can use, by where they are kept.', prompts: 'The prompts the app sends to models, by who receives them.',
  },
  today: 'Used today', todayHelp: 'Tokens sent to and written by the models in every chat and group, by the hour, with what the providers had cached. A message counts in the hour of its last request. OpenCode and Antigravity do not report this, so they are left out.', sinceHour: 'Compared with the hour before',
  usage: 'Chat usage', usageHelp: 'What each chat last sent to its model, as a share of the context window. A fuller window is compacted sooner, and earlier content is reduced to a summary.',
  talk: 'Chat', engine: 'Engine', used: 'Used', last: 'Last', ofWindow: (used, window) => `${used} of ${window}`, showAll: count => `Show all ${count}`, uncounted: count => `${count} more chats have no usage record`, noTalks: 'No chats yet', reading: 'Loading…',
  fixed: 'System context', fixedHelp: 'What every message carries before you say anything: the engine’s prompt, tool descriptions, the partner’s rules and memory, and your profile. In tokens, from each partner’s latest chat outside groups.', withoutEngine: count => `${count}, engine not included`, noFixed: 'Shown once a partner has answered',
  single: 'Direct chat', plain: 'Chat', project: name => `Project “${name}”`, inGroup: (name, group) => `${name} in “${group}”`, noPartner: 'No partner',
  boxes: {
    profile: ['Profile', 'The name, job, responsibilities and personality from the partner’s settings.'], rules: ['Rules', 'Read before every answer. A change applies to every partner that uses the rule.'], memory: ['Memory', 'What the partner noted itself. The index is always sent. Each full text is read when needed.'], skills: ['Skills', 'Skills this partner can use. Only name and description are sent until one is used.'],
    abilities: ['Capabilities', 'The apps and connectors the partner can use, and what it may do in Vora.'], talks: ['Chats', 'Pick one to see its context.'], folder: ['Folder', 'The partner’s folder on this computer. Its personality and memory are kept here.'],
    guide: ['Instruction file', 'AGENTS.md in the project folder. Every partner working in this project reads it each time.'], linked: ['Linked partners', 'Partners that work in this project by default.'], touched: ['Changed files', 'Files partners changed in chats, and which chats changed them. Only DeepSeek Harness keeps this record.'], projectSkills: ['Project skills', 'Skills kept in the project folder. They work only inside this project.'], folders: ['Project folders', 'The folders this project contains.'],
    group: ['Group profile', 'The name, goal and projects of the group.'], members: ['Members', 'The partners in the group. Pick one to see its context when it speaks here.'], speaking: ['Speaking rules', 'The built-in prompts of groups: who answers, and how.'], settings: ['Settings', 'How answering works, from the group settings.'], handed: ['Assigned work', 'What the group gave to one partner to do alone. Each is a chat of its own.'],
  },
  none: 'None', off: 'Off', items: count => count === 1 ? '1 item' : `${count} items`, talks: count => count === 1 ? '1 chat' : `${count} chats`, open: 'View context', reveal: 'Open folder', where: 'In', size: 'Usage', partner: 'Partner', job: 'Job title', changed: 'Changed files', by: 'Changed by', connected: 'Connector', app: 'App', about: 'Description', kind: 'Type',
  states: { off: 'Off', on: 'On', ask: 'Ask first', always: 'Always allow' }, system: 'Vora feature', onlyPartner: name => `Only ${name}`,
  files: { soul: 'Personality', index: 'Memory index', memories: 'One file per memory', skills: 'Its own skills', workspace: 'Where it writes files without a project' },
  now: 'Now', goal: 'Goal', name: 'Name', noGoal: 'No goal yet', projects: 'Projects', noProjects: 'No projects chosen',
  homes: { shared: 'Shared folder', agent: name => `${name} folder`, partner: name => `${name}’s own`, project: name => `Project “${name}”`, app: 'Built in', appNote: 'Updated with the app' },
  who: 'Used by', everyone: 'Every partner', nobody: 'No partner can use it now', inProject: 'Partners working in this project', link: 'Links to', problem: 'Problem',
  problems: { differs: 'Different copy', undescribed: 'No description', broken: 'Broken link' }, differsFrom: names => `${names.join(', ')} has one of the same name with other content`, undescribedNote: 'SKILL.md has no description, so partners cannot tell when to use it', brokenNote: target => `${target} no longer exists`, hasProblems: 'Has problems',
  prompts: { me: ['You', 'Sent to every partner'], everyone: ['Every partner', 'Sent to every partner'], vora: ['Vora', 'Sent to Vora only'], chat: ['Chats', 'Built in'], group: ['Groups', 'Built in'], background: ['Background', 'Built in, never shown in a chat'] },
  empty: { partners: 'No partners yet', projects: 'No projects yet', groups: 'No groups yet', skills: 'No skills found' }, members: count => `${count} partners`, noFolder: 'No folder', ago: { justNow: 'Just now', ago: ['m ago', 'h ago', 'd ago'] },
}

export const copies = { zh, en }
