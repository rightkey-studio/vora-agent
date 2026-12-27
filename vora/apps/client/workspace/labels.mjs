/** Workspace labels and safe recovery messages. */
const platform = globalThis.navigator?.platform ?? ''
const mac = platform.startsWith('Mac'), windows = platform.startsWith('Win')

/** The system's file manager by the name its users know. */
export const reveal = {
  zh: mac ? '在访达中显示' : windows ? '在文件资源管理器中显示' : '在文件夹中显示',
  en: mac ? 'Reveal in Finder' : windows ? 'Show in File Explorer' : 'Show in folder',
}
const zh = {
  play: '播放', pause: '暂停', seek: '播放进度', start: '新标签页', tabs: '工作区标签页', needsProject: '终端从主目录打开。浏览文件请先打开项目对话。', more: '更多工具', homeFiles: '工作区文件', homeTerminal: '新建终端', homeBrowser: '浏览器',
  browse: '浏览对话工作区的文件', execute: '在对话工作区运行命令', web: '浏览网页', back: '后退', forward: '前进',
  workspace: '项目', add: '添加文件夹…', remove: '移除项目', removeHint: '终端将关闭。文件和对话记录将保留。', cancel: '取消', close: '关闭', select: '选择项目',
  branches: '本地分支', change: '切换分支', saveFirst: '请先保存或放弃工作区中的文件修改。', changeHint: '将切换本地 Git 分支。使用同一目录的对话和终端都会受到影响。', failed: '操作失败，请刷新后重试', denied: '无权访问，请重新选择项目',
  view: '查看方式', preview: '预览', edit: '编辑', alerts: { note: '说明', tip: '提示', important: '重要', warning: '警告', caution: '注意' },
  files: '文件', refresh: '刷新', empty: '文件夹为空', choose: '选择文件进行预览', open: '通过系统应用打开', reveal: reveal.zh, save: '保存',
  saved: '已保存', unsaved: '尚未保存', discard: '放弃修改', discardHint: '此操作将丢弃未保存的修改。', changed: '文件已在外部修改', missing: '文件已移动或删除',
  conflict: '文件已更新。请复制所需内容并重新加载。', reload: '重新加载', unsupported: '支持预览常用媒体文件和 1 MiB 以内的 UTF-8 文本。', external: '请确认文件来源可信，再用系统应用打开。',
  terminal: '终端', ended: '终端已退出', launch: '重新打开', terminalFailed: '终端连接失败，请检查本机 Shell 和工作目录。',
  file: '文件', context: '上下文', openOutside: '在默认浏览器打开', readOnly: '只读', browser: '浏览器', address: '输入 HTTPS 或本机 HTTP(S) 地址', go: '打开', browserFailed: '无法预览此网页，请检查网址或网络连接。', stop: '关闭预览',
  loading: '正在加载…', retry: '重试', error: '请检查项目和服务连接后重试', changes: '已更新', branchConflict: '切换失败，请检查本地修改和分支状态',
  schedules: '定时任务', board: '任务看板', jobs: '后台作业', homeJobs: '后台作业', jobsDesc: '查看和管理当前对话的后台作业', jobsEmpty: '当前对话暂无后台作业',
  jobsRunning: count => `后台作业 · ${count} 个运行中`, jobsHistory: '历史记录', jobOutput: '查看输出', jobStop: '停止',
  jobTruncated: '早期输出已清理', jobStatus: {
    running: '运行中', completed: '已完成', failed: '执行失败', killed: '已停止',
    interrupted: '已中断', aborted: '已中断', cancelled: '已取消', stopping: '正在停止',
  },
}
const en = {
  play: 'Play', pause: 'Pause', seek: 'Playback position', start: 'New tab', tabs: 'Workspace tabs', needsProject: 'Terminals start in your home directory. Open a project chat to browse files.', more: 'More tools', homeFiles: 'Workspace files', homeTerminal: 'New terminal', homeBrowser: 'Browser',
  browse: 'Browse files in the chat workspace', execute: 'Run commands in the chat workspace', web: 'Browse the web', back: 'Back', forward: 'Forward',
  workspace: 'Projects', add: 'Add folder…', remove: 'Remove project', removeHint: 'Terminals will close. Files and conversations will remain.', cancel: 'Cancel', close: 'Close', select: 'Select a project',
  branches: 'Local branches', change: 'Switch branch', saveFirst: 'Save or discard your file edits first.', changeHint: 'Switching the local Git branch affects all conversations and terminals using this directory.', failed: 'Refresh and try again', denied: 'Access denied. Select the project again.',
  view: 'View', preview: 'Preview', edit: 'Edit', alerts: { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' },
  files: 'Files', refresh: 'Refresh', empty: 'Empty folder', choose: 'Select a file to preview', open: 'Open in default app', reveal: reveal.en, save: 'Save',
  saved: 'Saved', unsaved: 'Unsaved', discard: 'Discard changes', discardHint: 'This will discard your unsaved changes.', changed: 'File changed externally', missing: 'File moved or deleted',
  conflict: 'File changed. Copy your edits before reloading.', reload: 'Reload', unsupported: 'Preview common media or UTF-8 text up to 1 MiB.', external: 'Only open files you trust in a system application.',
  terminal: 'Terminal', ended: 'Terminal exited', launch: 'Reopen', terminalFailed: 'Terminal connection failed. Check the shell and working directory.',
  file: 'File', context: 'Context', openOutside: 'Open in default browser', readOnly: 'Read only', browser: 'Browser', address: 'Enter an HTTPS or local HTTP(S) address', go: 'Open', browserFailed: 'Check the address and network connection.', stop: 'Close preview',
  loading: 'Loading…', retry: 'Retry', error: 'Check the project and service connection, then retry', changes: 'Updated', branchConflict: 'Check local changes and branches before switching.',
  schedules: 'Scheduled tasks', board: 'Task board', jobs: 'Background jobs', homeJobs: 'Background jobs', jobsDesc: 'Inspect and stop background jobs in this chat', jobsEmpty: 'No background jobs in this chat',
  jobsRunning: count => `Background jobs · ${count} running`, jobsHistory: 'History', jobOutput: 'View output', jobStop: 'Stop',
  jobTruncated: 'Earlier output was removed', jobStatus: {
    running: 'Running', completed: 'Completed', failed: 'Failed', killed: 'Stopped',
    interrupted: 'Interrupted', aborted: 'Aborted', cancelled: 'Cancelled', stopping: 'Stopping',
  },
}
export const labels = { zh, en }

/** @returns {string} Localized error text without paths or process diagnostics. */
export function message(t, error) {
  switch (error?.code) {
    case 'access-denied':
    case 'forbidden': return t.denied
    case 'conflict': return t.conflict
    case 'not-found': return t.missing
    case 'unsupported-operation': return t.unsupported
    default: return t.failed
  }
}
