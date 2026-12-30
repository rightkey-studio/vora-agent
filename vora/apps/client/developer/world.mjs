/** What there is to look at: read from the Host, and read again when it changes. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { contextTree } from '../context/parts.mjs'
import { readGuide } from '../context/sources.mjs'
import { skillOf, talksOf } from './trees.mjs'

const request = (...args) => window.vora.request(...args)
/** How many conversations from before anything was counted are asked for their engine's own count. */
const RECOVERED_MAX = 30
const SETTLE = 1500
const RETURNS = ['focus', 'vora:settings-close']
const working = lanes => lanes[0]?.messages.findLast(row => row.usage) ?? null

/**
 * @param {boolean} visible
 * @returns {{ world: object | null, talks: import('./trees.mjs').Talk[], reading: boolean, error: Error | null, reload: () => void }}
 */
export function useWorld(visible, t) {
  const [world, setWorld] = useState(null), [counted, setCounted] = useState({}), [error, setError] = useState(null), [round, setRound] = useState(0)
  const asked = useRef(new Set())
  const reload = useCallback(() => setRound(value => value + 1), [])
  useEffect(() => {
    if (!visible) return
    let live = true
    Promise.all([request('partners/list', {}), request('projects/list', {}), request('tasks/list', { errands: true }), request('groups/list', {}), request('partners/context/latest', {})]).then(async ([{ partners, hidden }, { projects }, { tasks }, { groups }, latest]) => {
      if (!live) return
      setWorld({ partners: [...partners, ...hidden], projects, tasks, groups, latest })
      setError(null)
      const older = [...partners, ...hidden, ...tasks].filter(({ id, preview }) => preview && !latest.chats[id] && !asked.current.has(id)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, RECOVERED_MAX)
      // One after another: each may read a long record of its engine.
      for (const { id } of older) {
        if (!live) return
        asked.current.add(id)
        const last = await request('partners/context/lanes', { chatId: id }).then(({ lanes }) => working(lanes), () => null)
        if (last) setCounted(old => ({ ...old, [id]: last.usage }))
      }
    }).catch(failure => { if (live) setError(failure) })
    return () => { live = false }
  }, [visible, round])
  useEffect(() => {
    if (!visible) return
    let timer
    const again = () => { clearTimeout(timer); timer = setTimeout(reload, SETTLE) }
    const names = ['vora:roster-change', 'vora:settings-close']
    for (const name of names) window.addEventListener(name, again)
    const stop = window.vora.subscribe(event => {
      if (['partners.changed', 'group-changed'].includes(event.type) || event.type === 'chat-changed' && !['delta', 'stream'].includes(event.kind)) again()
    })
    return () => { clearTimeout(timer); stop(); for (const name of names) window.removeEventListener(name, again) }
  }, [visible])
  const talks = useMemo(() => world ? talksOf(world, counted, t) : [], [world, counted, t])
  return { world, talks, error, reload }
}

const FIXED = ['engine', 'tools', 'partner', 'you']
/**
 * What each partner's last conversation carried before a word was said, one after another.
 * @returns {Record<string, { parts: Record<string, number>, total: number, unseen: boolean }>}
 */
export function useCarried(talks, visible, words) {
  const [carried, setCarried] = useState({}), done = useRef(new Map())
  const last = useMemo(() => [...new Map(talks.filter(talk => talk.who && talk.chatId && talk.usage).reverse().map(talk => [talk.who, talk])).values()], [talks])
  useEffect(() => {
    if (!visible) return
    let live = true
    void (async () => {
      for (const { who, chatId, usage } of last) {
        const mark = chatId + usage.at
        if (!live) return
        if (done.current.get(who) === mark) continue
        try {
          const message = working((await request('partners/context/lanes', { chatId })).lanes)
          if (!message) continue
          const context = await request('partners/context', { chatId, messageId: message.id }), tree = contextTree({ context, usage: message.usage, sources: null, t: words })
          const parts = Object.fromEntries(tree.parts.filter(part => FIXED.includes(part.id)).map(part => [part.id, part.tokens]))
          done.current.set(who, mark)
          if (live) setCarried(old => ({ ...old, [who]: { parts, total: Object.values(parts).reduce((a, b) => a + b, 0), unseen: tree.unseen } }))
        } catch { continue /* Its conversation went meanwhile, or cannot be read: it is not shown. */ }
      }
    })()
    return () => { live = false }
  }, [last, visible, words])
  return carried
}

/** The folders skills are kept in; null until they were read. */
export function useHomes(visible) {
  const [homes, setHomes] = useState(null), round = useReturns(visible)
  useEffect(() => {
    if (!visible) return
    let live = true
    request('skills/list', {}).then(answer => { if (live) setHomes(answer.homes) }, () => { if (live) setHomes(old => old ?? []) })
    return () => { live = false }
  }, [visible, round])
  return homes
}
export const skillFiles = { read: dir => request('skills/read', { dir }), write: (dir, text, revision) => request('skills/save', { dir, text, revision }) }

/** Who has each skill, by the folder of its files; null while the engines are asked. */
export function useSkillUsers(partners, homes, visible) {
  const [users, setUsers] = useState(null)
  const roster = partners.map(partner => partner.id).join()
  useEffect(() => {
    if (!visible || !homes) return
    let live = true
    void (async () => {
      const found = new Map()
      for (const { id, name } of partners) {
        const { skills } = await request('partners/skills', { chatId: id }).catch(() => ({ skills: [] /* Its engine is not there: it has none now. */ }))
        if (!live) return
        for (const real of new Set(skills.filter(row => row.enabled).map(row => skillOf(row, homes, id)?.skill.real).filter(Boolean))) found.set(real, [...found.get(real) ?? [], name])
      }
      setUsers(found)
    })()
    return () => { live = false }
  }, [roster, homes, visible])
  return users
}

/** Counts the times what is shown may have been changed elsewhere: in the settings, or in another program. */
function useReturns(visible) {
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!visible) return
    const again = () => setRound(value => value + 1)
    for (const name of RETURNS) window.addEventListener(name, again)
    return () => { for (const name of RETURNS) window.removeEventListener(name, again) }
  }, [visible])
  return round
}

/**
 * Several reads of one thing, each shown as soon as it is there.
 * @param {string} key - what they are of; nothing of the one before stays.
 * @param {Record<string, () => Promise<unknown>>} reads
 * @returns {[Record<string, unknown>, (changes: object) => void]}
 */
export function useReads(key, reads, visible) {
  const [state, setState] = useState({ key, values: {} }), round = useReturns(visible)
  const put = useCallback(changes => setState(old => old.key === key ? { key, values: { ...old.values, ...changes } } : { key, values: changes }), [key])
  useEffect(() => {
    if (!visible) return
    let live = true
    for (const [name, read] of Object.entries(reads)) read().then(value => { if (live) put({ [name]: value }) }, () => { if (live) put({ [name]: null }) })
    return () => { live = false }
  }, [key, visible, round])
  return [state.key === key ? state.values : {}, put]
}

export const partnerReads = partnerId => ({
  memory: () => request('partners/memory', { partnerId }), skills: async () => (await request('partners/skills', { chatId: partnerId })).skills, apps: async () => (await request('partners/apps', { partnerId })).apps,
  connectors: async () => (await request('partners/connectors', { partnerId })).connectors, folder: () => request('partners/folder', { partnerId }),
})

/** The files the conversations of a project changed, each with who did. */
async function touchedBy(talks) {
  const files = new Map()
  for (const talk of talks) {
    const { turns } = await request('workspace/changes', { chatId: talk.chatId }).catch(() => ({ turns: [] /* Its session is gone. */ }))
    for (const { display } of turns.flatMap(turn => turn.files)) if (!files.get(display)?.includes(talk)) files.set(display, [...files.get(display) ?? [], talk])
  }
  return files
}
export const projectReads = (project, talks) => ({
  guides: async () => (await Promise.all(project.folders.filter(folder => folder.workspaceId).map(folder => readGuide({ id: folder.workspaceId, path: folder.path })))).filter(Boolean),
  touched: () => touchedBy(talks.filter(talk => talk.projectId === project.id)),
})
