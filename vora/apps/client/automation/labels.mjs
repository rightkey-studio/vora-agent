/** Local text for the task manager and task-specific execution controls. */
const pairs = {
  automation: ['自动化任务', 'Automations'], progress: ['任务进度', 'Task progress'], jobs: ['后台作业', 'Background jobs'],
  fresh: ['新建', 'New'], newChat: ['在会话中创建', 'Create in chat'], manual: ['手动创建', 'Create manually'],
  prefill: ['请根据需求创建一个自动化任务。', 'Please create an automation for my request.'],
  method: ['选择创建方式', 'Choose creation method'], search: ['搜索自动化任务', 'Search automations'],
  active: ['已开启', 'Active'], paused: ['已暂停', 'Paused'], ended: ['已结束', 'Ended'], all: ['全部', 'All'],
  emptyactive: ['没有已开启的自动化任务', 'No active automations'], emptypaused: ['没有已暂停的自动化任务', 'No paused automations'],
  emptyended: ['没有已结束的自动化任务', 'No ended automations'], emptyall: ['还没有自动化任务，在会话中创建的任务会显示在这里', 'Automations you create in chat will appear here'],
  noMatches: ['没有匹配的自动化任务', 'No matching automations'], add: ['新建自动化任务', 'New automation'],
  create: ['创建', 'Create'], save: ['保存', 'Save'], edit: ['编辑', 'Edit'], close: ['关闭', 'Close'], cancel: ['取消', 'Cancel'],
  name: ['任务名称', 'Task name'], prompt: ['任务指令', 'Instructions'], frequency: ['重复规则', 'Frequency'],
  target: ['执行位置', 'Run in'], new: ['每次新建会话', 'New chat each time'], new_once: ['新建会话并复用', 'Create and reuse a chat'],
  native: ['当前关联会话', 'Current linked chat'], result: ['执行结果', 'Run result'], success: ['执行完成', 'Completed'],
  project: ['关联工作区', 'Workspace'], defaultProject: ['默认工作区', 'Default workspace'], open: ['查看会话', 'Open chat'],
  at: ['指定时间', 'Once'], after: ['延迟执行', 'After delay'], every: ['固定间隔', 'Interval'], daily: ['每天', 'Daily'],
  weekly: ['每周', 'Weekly'], cron: ['Cron', 'Cron'], rrule: ['自定义规则', 'Recurrence rule'], zone: ['时区', 'Time zone'],
  when: ['执行时间', 'Run at'], seconds: ['秒数', 'Seconds'], days: ['星期', 'Weekdays'], rule: ['规则', 'Rule'],
  run: ['立即执行', 'Run now'], pause: ['暂停', 'Pause'], resume: ['恢复', 'Resume'], delete: ['删除', 'Delete'],
  confirm: ['确认删除任务？', 'Delete this task?'], records: ['任务运行记录', 'Run history'], load: ['加载更多', 'Load more'],
  empty: ['暂无记录', 'No records yet'], refresh: ['刷新', 'Refresh'], pending: ['等待生效', 'Pending'],
  loading: ['正在加载…', 'Loading…'], failed: ['执行失败', 'Failed'], error: ['操作失败，请检查当前状态后重试。', 'Check the current status and retry.'],
  conflict: ['任务已更新，请重新打开详情。', 'The task changed. Reopen its details.'],
  invalid: ['请检查规则、时间和执行位置。', 'Check the rule, time and destination.'],
  chat: ['关联会话', 'Chat'], pick: ['请先在 DSH 会话中发送一条消息。', 'Send a message in a DSH chat first.'],
  plan: ['计划模式', 'Plan mode'], team: ['团队协作', 'Agent team'], goal: ['目标', 'Goal'], createGoal: ['设置目标', 'Set goal'],
  enabled: ['开启', 'Enable'], disabled: ['关闭', 'Disable'], complete: ['完成', 'Complete'], completed: ['已完成', 'Completed'],
  clear: ['清除', 'Clear'], claim: ['领取', 'Claim'], release: ['释放', 'Release'], reopen: ['重新打开', 'Reopen'],
  in_progress: ['进行中', 'In progress'], blocked: ['已阻塞', 'Blocked'], task: ['添加团队任务', 'Add team task'],
  children: ['子 Agent', 'Subagents'], delegate: ['委派任务', 'Delegate'], stop: ['停止', 'Stop'],
  workflow: ['工作流', 'Workflows'], start: ['启动流程', 'Start workflow'], steps: ['每行填写一个步骤，按顺序执行，最多 16 步。', 'One step per line, in order, up to 16 steps.'],
  running: ['运行中', 'Running'], inactive: ['空闲', 'Idle'], stopping: ['正在停止', 'Stopping'], killed: ['已停止', 'Stopped'],
  interrupted: ['已中断', 'Interrupted'], aborted: ['已中断', 'Aborted'], cancelled: ['已取消', 'Cancelled'],
  output: ['查看输出', 'View output'], truncated: ['早期输出已清理', 'Earlier output was removed'], history: ['历史记录', 'History'],
  next: ['下次运行', 'Next run'], retry: ['重试', 'Retry'], resumed: ['已创建后续流程', 'Resumed in a new run'],
  more: ['更多', 'More'], clearEnded: ['清理已结束的任务', 'Clear ended automations'], confirmClear: ['确认清理已结束的任务？', 'Clear ended automations?'],
}

/** @returns {object} Labels scoped to the current desktop language. */
export function labels(lang) {
  return Object.fromEntries(Object.entries(pairs).map(([key, value]) => [key, value[lang === 'en' ? 1 : 0]]))
}
