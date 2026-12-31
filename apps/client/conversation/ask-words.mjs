/** What the cards say that wait for the user (Ask.jsx). */
export const askWords = {
  zh: {
    kinds: { command: '执行命令', files: '改文件', url: '打开网页', path: '读写文件', other: '使用工具', plan: '计划' },
    bare: { command: '要执行命令', files: '要改文件', url: '要打开网页', path: '要读写文件', other: '要使用工具' },
    state: { allowed: '已允许', rejected: '已拒绝', started: '已开始执行', old: '已修改', kept: '没有清空聊天记录', cancelled: '已取消' }, by: (words, phone) => `${words}（${phone}）`,
    reject: '拒绝', allow: '允许', always: '始终允许', viewPlan: '查看计划', foldPlan: '收起计划', start: '开始执行', viewChanges: '查看改动', askAgain: '恢复询问',
    place: '位置', tool: '工具', from: '来自', reason: '原因', reach: '权限', escapes: '不受沙盒限制',
    copy: '复制', copied: '已复制', copyFailed: '没有复制成功', fold: '收起', unfold: count => `展开全部，还有 ${count} 行`, deletes: count => `${count} 行会删除文件`, others: count => `展开其余 ${count} 个`,
    files: count => `${count} 个文件`, edits: { add: '新建', write: '写入', update: '修改', delete: '删除' }, outside: '项目外', and: '，', removed: '整个文件会删除', unseen: '没有拿到具体改动', cut: '改动太长，这里只有开头',
    scope: { program: name => name + ' 命令', command: () => '这条命令', folder: () => '改工作文件夹里的文件', file: () => '改这个文件', files: () => '改这些文件', site: name => '打开 ' + name, place: () => '读写这个位置', tool: name => '使用「' + name + '」' },
    noMore: scope => `这段对话里，${scope}不再问你`,
  },
  en: {
    kinds: { command: 'Run a command', files: 'Change files', url: 'Open a web page', path: 'Access a file', other: 'Use a tool', plan: 'Plan' },
    bare: { command: 'Run a command', files: 'Change files', url: 'Open a web page', path: 'Access a file', other: 'Use a tool' },
    state: { allowed: 'Allowed', rejected: 'Rejected', started: 'Started', old: 'Revised', kept: 'The chat was not cleared', cancelled: 'Cancelled' }, by: (words, phone) => `${words} (${phone})`,
    reject: 'Reject', allow: 'Allow', always: 'Always allow', viewPlan: 'View plan', foldPlan: 'Hide plan', start: 'Start', viewChanges: 'View changes', askAgain: 'Ask again',
    place: 'Folder', tool: 'Tool', from: 'From', reason: 'Reason', reach: 'Access', escapes: 'Runs outside the sandbox',
    copy: 'Copy', copied: 'Copied', copyFailed: 'Could not copy', fold: 'Show less', unfold: count => `Show all, ${count} more lines`, deletes: count => `${count} delete files`, others: count => `Show ${count} more`,
    files: count => `${count} files`, edits: { add: 'New', write: 'Written', update: 'Changed', delete: 'Deleted' }, outside: 'Outside the project', and: ', ', removed: 'The whole file is deleted', unseen: 'The change itself is not known', cut: 'Too long to show in full',
    scope: { program: name => name + ' commands', command: () => 'this command', folder: () => 'changes in the working folder', file: () => 'changes to this file', files: () => 'changes to these files', site: name => 'pages of ' + name, place: () => 'this place', tool: name => '“' + name + '”' },
    noMore: scope => `You won’t be asked about ${scope} again in this chat`,
  },
}
