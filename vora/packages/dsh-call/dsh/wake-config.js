export const DEFAULT_WAKE_NAME = '伊万'
export const WAKE_MATCH_THRESHOLD = .35

export function parseWakeWords(value = '') {
  if (typeof value !== 'string' || value.length > 500) throw new Error('唤醒词须为不超过 500 字的文本')
  const words = [...new Set(value.normalize('NFKC').split(/[\n;；]+/).map(word => word.trim().replace(/\s+/g, ' ')).filter(Boolean))]
  if (words.length > 12) throw new Error('最多设置 12 个唤醒名称或短句')
  for (const word of words) {
    const spoken = word.replace(/[,，。.!！?？]/g, '')
    if ([...word].length > 32 || !/^[\p{Script=Han}a-zA-Z][\p{Script=Han}a-zA-Z '’-]*$/u.test(spoken) || !/[\p{Script=Han}a-zA-Z]{2}/u.test(spoken)) throw new Error('唤醒词请填写 2–32 字的中文、英文名称或短句，不包含数字和特殊符号：' + word)
  }
  return words
}

export function personaWakeName(persona = '') {
  const patterns = [
    /(?:你的名字(?:是|叫)|你(?:名叫|叫)|(?:助理)?姓名\s*[:：]|(?:助理)?名字\s*[:：])\s*[“"「]?([A-Za-z][A-Za-z'-]{1,23}|[\p{Script=Han}]{2,8}?)(?=[”"」\s，。；、（(]|是|的|$)/u,
    /你是\s*[“"「]?([A-Za-z][A-Za-z'-]{1,23}|[\p{Script=Han}]{2,6}?)(?=[”"」]|[，。；]|$)/u,
    /(?:your name is|you are (?:called|named)|name\s*:)\s*["“]?([A-Za-z][A-Za-z'-]{1,23})\b/i,
  ]
  for (const pattern of patterns) { const name = persona.match(pattern)?.[1]; if (name && !/(?:助理|助手|用户|一个|一名|负责|专属|模型)/.test(name)) return name }
  return ''
}

export function resolveWakeConfig(settings = {}, binding = {}) {
  const custom = parseWakeWords(settings.wakeWords)
  const personaName = settings.inheritPersona !== false ? personaWakeName(binding.persona) : ''
  const source = custom.length ? 'custom' : personaName ? 'persona' : 'default'
  let names = custom.length ? custom : [personaName || DEFAULT_WAKE_NAME]
  // Keep the existing Eva pronunciation and the user's Chinese form interoperable.
  if (!custom.length && /^(eva|伊娃|伊万|ivan)$/i.test(names[0])) names = [...new Set([...names, '伊万', '伊娃', 'Eva', 'Ivan'])]
  const phrases = [...new Set(names.flatMap(name => /^(?:hi\b|hey\b|hello\b|你好|嗨)|在吗[?？]?$/i.test(name) ? [name] : [name, `你好${name}`, `嗨${name}`, `${name}在吗`, `Hi ${name}`, `Hey ${name}`, `Hello ${name}`]))]
  return { source, names, phrases, hint: names[0], ...wakeAudioSettings(settings) }
}

export function wakeAudioSettings({ wakeMinDbfs = -60 } = {}) {
  if (!Number.isSafeInteger(wakeMinDbfs) || wakeMinDbfs < -80 || wakeMinDbfs > 0) throw new Error('唤醒分贝阈值须为 -80–0 dBFS')
  return { wakeMinDbfs }
}
