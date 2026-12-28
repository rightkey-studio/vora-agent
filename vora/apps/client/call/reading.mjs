/** Reads the events of a call: which matter, what each says, and how long answers and interruptions took. */
const seconds = ms => (ms / 1000).toFixed(1)
const short = value => typeof value === 'string' ? value : value === undefined || value === null ? '' : JSON.stringify(value)
const text = data => data.text, reason = data => data.reason

// What each event means, and the part of it worth reading at a glance.
const known = {
  session_attached: ['已接通', 'Connected', data => short(data.delegation?.type ?? data.delegation)],
  'session.updated': ['设置回执', 'Settings confirmed', data => short(data.error)],
  'media.input.configured': ['收音设置回执', 'Listening settings confirmed', short], 'media.output.configured': ['发声设置回执', 'Speaking settings confirmed', short],
  voice_changed: ['音色已切换', 'Voice changed', data => short(data.error)],
  'input.speech.started': ['听到开口', 'Speech began'], 'input.speech.stopped': ['判定说完', 'Speech ended'],
  'input.transcript.done': ['听到的话', 'Heard', text], 'input.transcript.revised': ['改写听到的话', 'Heard, revised', text],
  'input.completed': ['这句的处理结果', 'What came of it', data => short(data.outcome)],
  'response.created': ['开始想', 'Thinking began'], 'response.audio.started': ['开始说', 'Voice began'],
  'response.audio.stop': ['停下声音', 'Voice stopped', reason], 'response.interrupted': ['被打断', 'Interrupted', data => [reason(data), text(data)].filter(Boolean).join('：')],
  'output.transcript.done': ['说的话', 'Said', text], 'response.ended': ['说完', 'Answer ended', data => short(data.status)],
  'response.function_call_arguments.done': ['调用工具', 'Tool called', data => `${data.name} ${short(data.arguments)}`],
  'session.delegation.created': ['交给伙伴', 'Handed to the partner', data => data.objective], 'session.delegation.cancelled': ['已撤回', 'Matter withdrawn'],
  'session.paused': ['进入待机', 'On standby', reason], 'session.resumed': ['结束待机', 'Back from standby', reason],
  error: ['被拒绝', 'Refused', data => [data.error?.code, data.error?.message].filter(Boolean).join('：')],
  'session.closing': ['即将结束', 'Closing', reason], 'session.closed': ['用量', 'Usage', data => data.usage && Object.entries(data.usage).filter(([, value]) => value).map(([key, value]) => `${key} ${value}`).join('，')],
}
const sent = {
  'session.update': ['改设置', 'Settings', event => short(event.session)], 'media.input.configure': ['改收音设置', 'Listening settings', ({ action, ...rest }) => short(rest)],
  'media.output.configure': ['改发声设置', 'Speaking settings', ({ action, ...rest }) => short(rest)], change_voice: ['切换音色', 'Voice', event => event.voice_name],
  'response.create': ['请它说', 'Asked to speak', ({ response = {} }) => response.speech ?? response.instructions ?? short(response.call_ids)], 'response.cancel': ['要求停下', 'Asked to stop'],
  'conversation.item.create': ['补充内容', 'Added', ({ item = {} }) => short(item.output ?? item.content)],
  'session.commentary.append': ['告诉它结果', 'Result', event => event.content], 'session.thinking.append': ['补充事实', 'Fact', event => event.content], 'session.instructions.append': ['补充要求', 'Instruction', event => event.content],
  'session.delegation.cancel': ['撤回交办', 'Matter withdrawn'], 'app.connection': ['线路', 'Line', ({ data }) => [data.state, data.reason].filter(Boolean).join('：')],
}
const ADDS = new Set(['conversation.item.create', 'session.commentary.append', 'session.thinking.append', 'session.instructions.append'])

/** @param {object[]} entries @returns {object[]} One row an event: `label` is empty for those only listed in full, `during` marks speech heard while the partner was talking. */
export function readEntries(entries, lang) {
  let speaking = false
  return entries.map(({ at, from, event }, index) => {
    const { action, data = {} } = event
    const [zh, en, gist] = (from === 'moss' ? known : sent)[action] ?? []
    const during = action === 'input.speech.started' && speaking
    if (action === 'response.audio.started') speaking = true
    if (['response.audio.stop', 'response.interrupted', 'response.ended'].includes(action)) speaking = false
    return { key: index, at, from, action, event, during, label: (lang === 'en' ? en : zh) ?? '', gist: gist?.(from === 'moss' ? data : event) || '' }
  })
}

/** @returns {object[]} What was added to its context after the start. */
export const addedLater = entries => entries.filter(({ from, event }) => from === 'app' && ADDS.has(event.action))
export const count = (entries, action, name) => entries.filter(({ event }) => event.action === action && (!name || event.data?.name === name)).length

const middle = values => values.length ? values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) / 2)] : null

/** @returns {{ answers: number, answer: number | null, tries: number, stops: number, stop: number | null }} How often it answered and was spoken over, how often it then stopped, and the usual milliseconds of each. */
export function measure(entries) {
  const answers = [], stops = []
  let speaking = false, asked = null, cut = null, tries = 0
  for (const { at, event: { action } } of entries) {
    if (action === 'input.speech.started' || action === 'response.cancel') {
      asked = null
      if (speaking && cut === null) { cut = at; tries++ }
    } else if (action === 'input.speech.stopped') asked = at
    else if (action === 'response.audio.started') {
      if (asked !== null) answers.push(at - asked)
      asked = null
      speaking = true
    } else if (action === 'response.audio.stop' || action === 'response.interrupted') {
      if (cut !== null) stops.push(at - cut)
      cut = null
      speaking = false
    } else if (action === 'response.ended') { cut = null; speaking = false }
  }
  return { answers: answers.length, answer: middle(answers), tries, stops: stops.length, stop: middle(stops) }
}

/** @param {object} call @param {object[]} entries @returns {string} The whole call, to paste elsewhere. */
export const plain = (call, entries) => JSON.stringify({ call, entries }, null, 2)
export { seconds }
