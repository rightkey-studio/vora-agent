/** What the new conversation page says to the user: the holiday of the day, else the time of day, then a question. */
import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { session } from './account/index.jsx'

const copy = {
  zh: {
    christmas: '圣诞节快乐', morning: '早上好', noon: '中午好', afternoon: '下午好', evening: '晚上好', comma: '，', stop: '。',
    asks: ['今天想做点什么？', '我们今天要做点什么？'],
  },
  en: {
    christmas: 'Merry Christmas', morning: 'Good morning', noon: 'Good afternoon', afternoon: 'Good afternoon', evening: 'Good evening', comma: ', ', stop: '. ',
    asks: ['What would you like to do today?', 'What are we working on today?'],
  },
}
// Month and day, first and last.
const HOLIDAYS = [{ id: 'christmas', from: 1224, to: 1225 }]
// The hour each part of the day begins; before the first it is still evening.
const PARTS = [[18, 'evening'], [13, 'afternoon'], [11, 'noon'], [5, 'morning'], [0, 'evening']]

/** @returns {string} The line for this moment; `name` may be empty. The question changes from day to day, not within one. */
export function greeting(now, lang, name) {
  const t = copy[lang] ?? copy.zh
  const day = (now.getMonth() + 1) * 100 + now.getDate()
  const id = HOLIDAYS.find(({ from, to }) => day >= from && day <= to)?.id ?? PARTS.find(([from]) => now.getHours() >= from)[1]
  return t[id] + (name ? t.comma + name : '') + t.stop + t.asks[now.getDate() % t.asks.length]
}

const accountId = () => session.getSnapshot().session?.account?.id

/** The line itself, once the user's name is known; it follows the clock, the account and the settings. */
export function Greeting({ lang }) {
  const account = useSyncExternalStore(session.subscribe, accountId)
  const [name, setName] = useState(null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let live = true
    const read = () => window.vora.request('partners/user', {}).then(user => { if (live) setName(user.name || user.accountName) }, () => { if (live) setName(value => value ?? '') })
    void read()
    window.addEventListener('vora:user-change', read)
    return () => { live = false; window.removeEventListener('vora:user-change', read) }
  }, [account])
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return React.createElement('p', { className: 'task-greeting' }, name === null ? null : React.createElement('span', null, greeting(now, lang, name)))
}
