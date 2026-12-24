/** The few settings that a sketch explains better than a sentence. Each is a small drawing that moves between its states. */
import React from 'react'
import { Guide } from '../../../packages/ui/guide.jsx'
import './guides.css'

const Bar = ({ x, y, w, tone, ...props }) => <rect x={x} y={y} width={w} height="6" rx="3" className={'guide-' + (tone ?? 'line')} {...props} />
const Reply = ({ y, ...props }) => <g {...props}><Bar x={28} y={y} w={176} /><Bar x={28} y={y + 14} w={128} /></g>

/** One turn: the user's message, the line its steps fold into, up to three steps and the answer. */
function Steps({ state }) {
  return <svg viewBox="0 0 320 200" className="guide" data-guide="steps" data-state={state}>
    <rect x="196" y="16" width="100" height="24" rx="12" className="guide-user" />
    <g className="guide-fold"><path d="M30 60l4 4 4-4" className="guide-caret" /><Bar x={48} y={58} w={72} tone="strong" /></g>
    {[0, 1, 2].map(at => <g key={at} className="guide-item" data-at={at}>
      <circle cx="37" cy="83" r="4" className="guide-dot" /><Bar x={48} y={80} w={[104, 84, 116][at]} />
      <rect x="226" y="77" width="38" height="12" rx="6" className="guide-trace" />
      <g className="guide-detail"><rect x="48" y="92" width="216" height="14" rx="4" className="guide-box" /><Bar x={56} y={97} w={[148, 176, 120][at]} height="4" rx="2" /></g>
    </g>)}
    <Reply y={82} className="guide-answer" />
  </svg>
}

/** A message sent while the agent works: it waits under the answer, or slips in between two steps. */
function Busy({ state }) {
  return <svg viewBox="0 0 320 200" className="guide" data-guide="busy" data-state={state}>
    <Reply y={46} />
    <g className="guide-rest"><Reply y={82} /><g className="guide-end"><circle cx="33" cy="121" r="5" className="guide-done" /><Bar x={46} y={118} w={52} tone="strong" /></g></g>
    <rect x="20" y="152" width="280" height="34" rx="12" className="guide-field" />
    <g className="guide-message"><rect x="172" y="157" width="120" height="24" rx="12" className="guide-user" /><Bar x={186} y={166} w={92} tone="on" /></g>
  </svg>
}

/** The guess appears faint in the input box, and Tab turns it into the user's own words. */
function Suggestion({ state }) {
  return <svg viewBox="0 0 320 200" className="guide" data-guide="suggestion" data-state={state}>
    <Reply y={46} /><Bar x={28} y={74} w={152} />
    <rect x="20" y="116" width="280" height="62" rx="16" className="guide-field" />
    <rect x="36" y="134" width="1.5" height="14" className="guide-cursor" />
    <g className="guide-guess"><Bar x={42} y={138} w={72} /><Bar x={120} y={138} w={48} /></g>
    <g className="guide-key"><rect x="236" y="130" width="46" height="22" rx="6" className="guide-cap" /><text x="259" y="145" textAnchor="middle">Tab</text></g>
  </svg>
}

/** One note, passed on to every partner. */
function Shared({ state }) {
  return <svg viewBox="0 0 320 200" className="guide" data-guide="shared" data-state={state}>
    {[52, 104, 156].map(y => <path key={y} d={`M132 104C176 104 176 ${y} 220 ${y}`} pathLength="1" className="guide-link" />)}
    <g><rect x="32" y="68" width="100" height="72" rx="12" className="guide-card" /><Bar x={46} y={84} w={44} tone="strong" /><Bar x={46} y={100} w={72} /><Bar x={46} y={114} w={56} /></g>
    {[52, 104, 156].map((y, at) => <g key={y} className="guide-partner" data-at={at}>
      <circle cx="240" cy={y} r="18" className="guide-card" /><circle cx="240" cy={y - 5} r="5" className="guide-dot" /><path d={`M230 ${y + 11}a10 9 0 0 1 20 0z`} className="guide-dot" />
      <g className="guide-knows"><circle cx="254" cy={y - 13} r="7" className="guide-done" /><path d={`M251 ${y - 13}l2 2 4-4`} className="guide-tick" /></g>
    </g>)}
  </svg>
}

const guides = {
  steps: { Picture: Steps,
    zh: ['工作步骤', '简洁和详细平时只占一行，点开才列出步骤。完全展开会直接列出来，并打开每个工具的参数和结果。', [['folded', '平时'], ['compact', '简洁'], ['detailed', '详细'], ['verbose', '完全展开']]],
    en: ['Work steps', 'Compact and Detailed take one line until you open them. Verbose lists every step at once, with what each tool was given and returned.', [['folded', 'At rest'], ['compact', 'Compact'], ['detailed', 'Detailed'], ['verbose', 'Verbose']]] },
  busy: { Picture: Busy,
    zh: ['回答途中发消息', '排队会等这一轮答完再发出去。插话会马上递过去，正在做的事接着做，做下一步时就能看到。', [['typed', '正在回答'], ['queue', '排队'], ['typed', '正在回答'], ['steer', '插话']]],
    en: ['Sending during a reply', 'Queue sends your message once this reply is done. Steer hands it over right away: the work goes on and takes it into account from the next step.', [['typed', 'Replying'], ['queue', 'Queue'], ['typed', 'Replying'], ['steer', 'Steer']]] },
  suggestion: { Picture: Suggestion,
    zh: ['提示词建议', '按 Tab 只是填进输入框，不会直接发送。不合适就接着打自己的字。', [['done', '回答结束'], ['guess', '猜你的下一句'], ['taken', '按 Tab 填入']]],
    en: ['Prompt suggestions', 'Tab only fills in the text and sends nothing. Keep typing to ignore it.', [['done', 'Reply done'], ['guess', 'Your next message'], ['taken', 'Tab fills it in']]] },
  shared: { Picture: Shared,
    zh: ['关于我', '写在这里的内容，每位伙伴在每个对话里都会看到，不用逐个交代。', [['written', '写一次'], ['shared', '所有伙伴都知道']]],
    en: ['About me', 'Every partner sees this in every chat, so you say it only once.', [['written', 'Write it once'], ['shared', 'Every partner knows']]] },
}

/** @param {object} props `name` is one of the guides above. */
export function SettingGuide({ name, lang }) {
  const { Picture, [lang === 'en' ? 'en' : 'zh']: [title, text, steps] } = guides[name]
  return <Guide {...{ title, text, steps }}>{state => <Picture state={state} />}</Guide>
}
