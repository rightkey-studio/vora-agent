/** Why voice input, a voice message or a call did not work, in the user's words and with what to do about it. */
const texts = {
  'voice-key-missing': ['还没有填写 MOSS 密钥', 'Add your MOSS key first'],
  'voice-key-refused': ['MOSS 密钥不可用，请重新填写', 'MOSS refused the key. Enter it again'],
  'voice-balance': ['MOSS 账户余额不足，请先充值', 'Your MOSS account is out of balance'],
  'voice-model-missing': ['还没有下载语音识别模型', 'Download the speech model first'],
  'voice-engine': ['这台电脑上识别不了语音，可以在「设置 · 语音」里改用 MOSS', 'Speech cannot be recognized on this computer. Switch to MOSS under Settings, Voice'],
  'voice-stopped': ['语音识别中断了，请重试', 'Speech recognition broke off. Try again'],
  'voice-busy': ['MOSS 请求太频繁，请稍后再试', 'MOSS is busy. Try again shortly'],
  'voice-offline': ['连不上 MOSS，请检查网络', 'MOSS cannot be reached. Check your network'],
  'voice-refused': ['MOSS 没有响应，请稍后再试', 'MOSS did not answer. Try again shortly'],
  'voice-prompt-long': ['这位伙伴的性格写得太长，请精简后再打', "This partner's personality is too long for a call"],
  'voice-unchanged': ['选的音色用不了，这次用默认音色', 'The chosen voice is unavailable, so this call uses the default one'],
  'voice-delegation': ['你的 MOSS 账户还不能在通话里交办事情', 'Your MOSS account does not support tasks in calls yet'],
  'microphone-denied': ['没有麦克风权限，请在系统的隐私设置里允许', "Allow the microphone in your system's privacy settings"],
  'microphone-missing': ['没有找到麦克风', 'No microphone found'],
  'microphone-failed': ['麦克风打不开，可能正被别的应用占用', 'The microphone cannot be opened. Another app may be using it'],
  'microphone-lost': ['麦克风断开了，通话已结束', 'The microphone was unplugged and the call ended'],
  timeout: ['等待太久，请重试', 'It took too long. Try again'],
  lost: ['通话中断了，请重新拨打', 'The call broke off. Call again'],
  silence: ['很久没有人说话，已自动挂断', 'Nobody spoke for a while, so the call ended'],
  nothing: ['没有听到说话声', 'No speech was heard'],
  'voice-on-call': ['正在通话，挂断后再听', 'Hang up before listening'],
  'voice-sound': ['这段声音放不出来，请重试', 'This cannot be played. Try again'],
  calling: ['正在通话，挂断后再用语音输入', 'Hang up before using voice input'],
}

/** @returns {string} Words for any code; an unknown one reads as MOSS not answering. */
export const explain = (lang, code) => (texts[code] ?? texts['voice-refused'])[lang === 'en' ? 1 : 0]
/** Whether the way out is to enter a key. */
export const wantsKey = code => code === 'voice-key-missing' || code === 'voice-key-refused'
