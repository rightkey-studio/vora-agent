/** How each setting of a call reads: its name, what it changes and its choices. The values themselves are kept by the Host. */
const pairs = (zh, en) => ({ zh, en })
const steps = (values, zh, en) => values.map(value => [value, zh(value), en(value)])

export const CALL_WORDS = {
  preset: { label: pairs('接话方式', 'Joining in'), hint: pairs('它多主动开口', 'How readily it speaks up'), options: [['eager', '积极', 'Eager'], ['normal', '日常', 'Everyday'], ['cautious', '谨慎', 'Cautious']] },
  manner: { label: pairs('接话说明', 'When to speak'), hint: pairs('用一段话告诉 MOSS 怎么判断你说完了、什么时候停下。和接话方式冲突时以这段为准', 'Tells MOSS in words how to know you have finished and when to stop. It wins over the choice above') },
  interrupt: { label: pairs('打断', 'Interrupting'), hint: pairs('「一开口就停」最快，但咳嗽、应声和外放的回声也会打断它', 'Stopping at any sound is fastest, but coughs, a “mm-hm” and echo from speakers stop it too'), options: [['moss', '由 MOSS 判断', 'MOSS decides'], ['instant', '一开口就停', 'Stop at any sound']] },
  threshold: { label: pairs('开口门槛', 'Speech threshold'), hint: pairs('越低越容易听到你开口，也越容易被杂音触发', 'Lower hears you sooner, and noise too'), options: [[null, 'MOSS 默认', 'MOSS default'], ...steps([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], String, String)] },
  lead: { label: pairs('提前发送', 'Sent ahead'), hint: pairs('声音最多提前送来多少。越短，打断后残留越少，网络差时容易卡顿', 'How much sound may arrive early. Shorter leaves less after an interruption, but stutters on a poor network'), options: [[null, 'MOSS 默认', 'MOSS default'], ...steps([300, 500, 1000, 2000, 5000], value => value / 1000 + ' 秒', value => value / 1000 + ' s')] },
  speed: { label: pairs('语速', 'Speed'), unit: pairs(' 倍', '×') },
  volume: { label: pairs('音量增减', 'Volume'), unit: pairs(' dB', ' dB') },
  language: { label: pairs('回答语言', 'Reply language'), options: [['auto', '跟随说话的人', 'Follows the speaker'], ['zh', '中文', 'Chinese'], ['en', '英语', 'English'], ['ja', '日语', 'Japanese'], ['ko', '韩语', 'Korean'], ['de', '德语', 'German'], ['fr', '法语', 'French'], ['es', '西班牙语', 'Spanish'], ['ru', '俄语', 'Russian'], ['it', '意大利语', 'Italian'], ['pt', '葡萄牙语', 'Portuguese'], ['tr', '土耳其语', 'Turkish'], ['el', '希腊语', 'Greek'], ['id', '印尼语', 'Indonesian'], ['ms', '马来语', 'Malay']] },
  standby: { label: pairs('自动待机', 'Standby'), hint: pairs('没人说话多久后进入待机，再开口就醒。待机也计时', 'How long without speech before it rests. Speaking wakes it; standby still counts as time'), options: [[null, '关闭', 'Off'], ...steps([5, 10, 20, 30, 60], value => value + ' 秒', value => value + ' s')] },
  profile: { label: pairs('用户资料', 'User profile') }, memory: { label: pairs('记忆目录', 'Memories') }, history: { label: pairs('最近聊天', 'Recent chat') },
}
export const CALL_FIELDS = Object.keys(CALL_WORDS)

/** @returns {{ label: string, value: string }} One setting as it reads. */
export function wordsOf(key, value, lang) {
  const { label, options, unit } = CALL_WORDS[key], at = lang === 'en' ? 2 : 1
  const said = typeof value === 'boolean' ? (value ? ['带上', 'Included'] : ['不带', 'Left out'])[at - 1] : options?.find(([one]) => one === value)?.[at] ?? value + (unit?.[lang] ?? '')
  return { label: label[lang], value: said }
}
