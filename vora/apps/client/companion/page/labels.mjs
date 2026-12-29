/** What the bubble over the companion says besides Vora's own words. */
export const labels = {
  zh: {
    greeting: '双击我聊天，右键换装', thinking: '正在想', recalling: '正在回顾之前的聊天', speaking: '正在讲话', failed: '刚才没回复成功',
    approval: '有件事要你批准', question: '有事问你', request: '想拉群，等你同意',
    pictures: count => `发来 ${count} 张图片`, files: names => `发来 ${names}`,
    voice: '发来一条语音', count: count => `共 ${count} 条`,
  },
  en: {
    greeting: 'Double-click to chat, right-click to change clothes', thinking: 'Thinking', recalling: 'Looking back over the chat', speaking: 'Speaking', failed: 'That reply did not go through',
    approval: 'Something needs your approval', question: 'I have a question', request: 'I would like to open a group',
    pictures: count => count === 1 ? 'Sent a picture' : `Sent ${count} pictures`, files: names => `Sent ${names}`,
    voice: 'Sent a voice message', count: count => `${count} messages`,
  },
}
