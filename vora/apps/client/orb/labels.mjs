/** The words of the ball and of its settings. */
export const labels = {
  zh: {
    title: '悬浮球', talk: name => `和 ${name} 对话`, close: '收起对话', open: '打开对话', unread: count => `，${count} 条未读`,
    hide: '隐藏', pin: '一直显示', hideBall: '隐藏悬浮球', pinBall: '一直显示悬浮球', showBall: '显示悬浮球', settings: '悬浮球设置',
    shown: '在窗口右下角，点开和伙伴对话', hidden: '收在窗口右边缘，指过去就出来',
    preview: '悬浮球预览', previewState: '预览哪种状态', states: { idle: '空闲', listening: '在听', thinking: '在想', speaking: '在说' },
    color: '颜色', colorOf: '悬浮球颜色', follows: '跟随聊天气泡', followAgain: '改回跟随聊天气泡',
    face: '伙伴头像', none: '不显示', whoever: '正在对话的伙伴', fixed: '固定一位', talksTo: name => `点开就和 ${name} 对话`, changes: '换了对话的伙伴，头像跟着换',
    size: '大小', sizes: { small: '小', medium: '中', large: '大' },
    more: '高级设置', moreSub: '高光、亮度、流动和对声音的反应', light: '高光颜色', brightness: '亮度',
    still: '停住', stillHint: '保持一个样子，不流动也不跟随鼠标', reduced: '已打开「减少动态效果」',
    flow: '流动速度', follow: '跟随鼠标', followHint: '鼠标移到球上时，云雾朝它偏',
    response: '对声音的反应', test: '试音量', testHint: '只影响上面的预览，平时跟着真实的声音', testEnd: '停止试音量',
  },
  en: {
    title: 'Floating ball', talk: name => `Chat with ${name}`, close: 'Close chat', open: 'Open chat', unread: count => `, ${count} unread`,
    hide: 'Hide', pin: 'Always show', hideBall: 'Hide floating ball', pinBall: 'Always show floating ball', showBall: 'Show floating ball', settings: 'Floating ball settings',
    shown: 'At the lower right of the window, opens a chat with a partner', hidden: 'Tucked into the right edge, comes out when you point there',
    preview: 'Floating ball preview', previewState: 'State to preview', states: { idle: 'Idle', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking' },
    color: 'Color', colorOf: 'floating ball color', follows: 'Follows your chat bubbles', followAgain: 'Follow your chat bubbles again',
    face: 'Partner photo', none: 'None', whoever: 'Whoever you chat with', fixed: 'Always the same', talksTo: name => `Opens the chat with ${name}`, changes: 'Changes with the partner you chat with',
    size: 'Size', sizes: { small: 'Small', medium: 'Medium', large: 'Large' },
    more: 'Advanced', moreSub: 'Highlight, brightness, flow and response to sound', light: 'Highlight color', brightness: 'Brightness',
    still: 'Hold still', stillHint: 'Keeps one shape, without flowing or following the pointer', reduced: 'Reduce motion is on',
    flow: 'Flow speed', follow: 'Follow the pointer', followHint: 'The cloud leans toward the pointer over the ball',
    response: 'Response to sound', test: 'Test loudness', testHint: 'Changes only the preview above; otherwise it follows the real sound', testEnd: 'Stop testing loudness',
  },
}
