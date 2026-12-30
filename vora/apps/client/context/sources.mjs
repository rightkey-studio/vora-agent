/** Everything a model is told that can be changed, where it is changed in the settings, and how a change is kept. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const request = (...args) => window.vora.request(...args)
const GUIDE = 'AGENTS.md'
/** Told when something was changed elsewhere. */
const CHANGES = ['vora:roster-change', 'vora:user-change', 'vora:settings-close']
// The rules of these positions in the order a prompt carries them (partners/core/engine/prompt.js).
const TASK_SLOTS = ['partner.tasks', 'main.rules']

/**
 * What can be changed, by the kind of a context's part that carries it. Each is a list of the rows of that kind, and
 * each row a list of what it is made of.
 * @param {object} data - what the Host answered; what is not read yet is left out.
 * @param {(key: string, text: string, extra?: object) => Promise<void>} save
 * @param {object} t - the words.
 */
export function sourcesOf({ partner, user, assistant, prompts, guide }, save, t, lang) {
  const kinds = {}
  if (partner) {
    const own = (id, kind, text, more) => ({ id, name: t.kinds[kind], text, change: 'set', scope: t.scopes.partner(partner.name), place: { to: 'partner', id: partner.id, page: 'profile', label: t.places.profile }, save: value => save('partner', value, { key: id }), ...more })
    kinds.name = [[own('name', 'name', partner.name, { short: true })]]
    kinds['job-title'] = [[own('jobTitle', 'job-title', partner.jobTitle, { short: true, emptied: true })]]
    kinds.description = [[own('description', 'description', partner.description, { emptied: true })]]
    kinds.soul = [[own('soul', 'soul', partner.soul, { path: 'SOUL.md', emptied: true })]]
    // Changed in the settings only: here their words are what was sent.
    const elsewhere = (kind, page) => [[{ id: kind, scope: t.scopes.partner(partner.name), place: { to: 'partner', id: partner.id, page, label: t.places[page] } }]]
    kinds.memory = elsewhere('memory', 'memory')
    kinds.projects = elsewhere('projects', 'environment')
  }
  if (user) {
    const place = { to: 'settings', tab: 'personal', label: t.places.about }, own = { change: 'set', scope: t.scopes.seen, place, emptied: true }
    kinds.profile = [[
      { ...own, id: 'user-name', help: null, name: t.profileName, text: user.name || user.accountName, short: true, save: value => save('user', value, { key: 'name' }) },
      { ...own, id: 'user-about', help: null, name: t.profileAbout, text: user.about, save: value => save('user', value, { key: 'about' }) },
      { ...own, id: 'user-learned', help: 'learned', name: t.profileLearned, text: user.learned.enabled ? user.learned.items.map(item => '- ' + item.text).join('\n') : '' },
    ]]
  }
  if (assistant) {
    const rule = ({ key, label, contextSlot, default: shipped }) => {
      const text = assistant.config[key] || shipped
      return { id: key, name: label, text, ...(contextSlot === 'main.rules' ? { only: 'default' } : {}), change: 'rule', edited: text !== shipped, shipped, scope: contextSlot === 'main.rules' ? t.scopes.vora : t.scopes.everyone, place: { to: 'settings', tab: 'personal', label: t.places.rules }, save: value => save('rule', value === shipped ? '' : value, { key }) }
    }
    const of = slot => assistant.schema.fields.filter(field => field.contextSlot === slot).map(rule)
    kinds.identity = [of('partner.persona')]
    kinds['memory-rules'] = [of('partner.memory').map(row => ({ ...row, name: t.kinds['memory-rules'] }))]
    kinds['task-rules'] = TASK_SLOTS.map(of).filter(list => list.length)
  }
  if (prompts) {
    const of = id => prompts.filter(prompt => prompt.id === id).map(prompt => promptPart(prompt, save, lang))
    kinds['quick-rules'] = [of('quick')]
    kinds['group-rules'] = [of('group')]
  }
  if (guide) kinds['project-rules'] = [[guidePart(guide, value => save('guide', value), t)]]
  return kinds
}

/** The AGENTS.md of a folder. */
export const guidePart = (guide, save, t) => ({ id: 'guide', name: GUIDE, text: guide.text, change: 'file', scope: t.scopes.folder, path: guide.path, open: guide.page, save })

/** One of the prompts the app brought. */
export const promptPart = (prompt, save, lang) => ({
  id: 'prompt-' + prompt.id, name: prompt.label[lang], text: prompt.text, change: 'vora', about: prompt.description[lang], edited: prompt.text !== prompt.shipped, shipped: prompt.shipped, scope: prompt.description[lang],
  slots: Object.entries(prompt.slots).map(([name, words]) => ({ name: `{{${name}}}`, note: words[lang] })), save: value => save('prompt', value === prompt.shipped ? null : value, { key: prompt.id }),
})

/**
 * Reads what can be changed and keeps the changes.
 * @param {object} props
 * @param {string | null} [props.partnerId] - whose own texts to read.
 * @param {{ id: string, path: string } | null} [props.folder] - a registered folder whose AGENTS.md to read.
 * @param {boolean} props.visible - read again each time it comes in sight, and after the settings were open.
 */
export function useSources({ partnerId = null, folder = null, visible, t, lang }) {
  const [data, setData] = useState({ owner: partnerId })
  const [round, setRound] = useState(0)
  const latest = useRef(data), queue = useRef(Promise.resolve()), telling = useRef(false)
  const place = folder ? folder.id + '\n' + folder.path : ''
  const put = useCallback(changes => { latest.current = { ...latest.current, ...changes }; setData(latest.current) }, [])
  useEffect(() => {
    if (!visible) return
    let live = true
    const reads = {
      partner: partnerId ? request('partners/profile', { partnerId }) : null,
      user: request('partners/user', {}),
      assistant: request('preferences/plugins', {}).then(({ plugins }) => plugins.find(plugin => plugin.id === 'assistant') ?? null),
      prompts: request('partners/prompts', {}).then(answer => answer.prompts),
      // A folder without one has nothing to change.
      guide: folder ? readGuide(folder) : null,
    }
    if (latest.current.owner !== partnerId || latest.current.place !== place) put({ owner: partnerId, place, partner: null, guide: null })
    for (const [key, read] of Object.entries(reads)) Promise.resolve(read).then(value => { if (live) put({ [key]: value }) }, () => { if (live) put({ [key]: null }) })
    return () => { live = false }
  }, [visible, partnerId, place, round])
  useEffect(() => {
    const again = () => { if (!telling.current) setRound(value => value + 1) }
    for (const name of CHANGES) window.addEventListener(name, again)
    return () => { for (const name of CHANGES) window.removeEventListener(name, again) }
  }, [])
  // Everyone but this view reads again what it changed itself.
  const tell = name => {
    telling.current = true
    window.dispatchEvent(new Event(name))
    telling.current = false
  }
  // One after another, each on the version the save before it left.
  const save = useCallback((what, text, { key } = {}) => {
    const next = queue.current.then(async () => {
      const { partner, assistant, guide } = latest.current
      if (what === 'partner') {
        put({ partner: await request('partners/profile/update', { partnerId: partner.id, expectedVersion: partner.version, [key]: text }) })
        tell('vora:roster-change')
      } else if (what === 'user') {
        put({ user: await request('partners/user/set', { [key]: text }) })
        tell('vora:user-change')
      } else if (what === 'rule') {
        const { plugins } = await request('preferences/configure', { plugin: 'assistant', revision: assistant.revision, config: { [key]: text } })
        put({ assistant: plugins.find(plugin => plugin.id === 'assistant') })
      } else if (what === 'prompt') put({ prompts: (await request('partners/prompts/set', { id: key, text })).prompts })
      else put({ guide: await saveGuide(guide, text) })
    })
    // Another place changed it meanwhile: what is there now is read, and the next try builds on it.
    queue.current = next.catch(() => setRound(value => value + 1))
    return next
  }, [])
  const sources = useMemo(() => sourcesOf(data, save, t, lang), [data, save, t, lang])
  return { data, sources, save }
}

const guideOf = folder => doc => ({ folder, text: doc.text ?? '', revision: doc.revision, path: folder.path.replace(/[\\/]$/, '') + '/' + GUIDE, page: { type: 'file', name: GUIDE, key: folder.id + ':' + GUIDE, workspaceId: folder.id, path: GUIDE } })
/** A folder's AGENTS.md; null where there is none. */
export const readGuide = folder => request('project-files/preview', { workspaceId: folder.id, path: GUIDE }).then(guideOf(folder), () => null)
export const saveGuide = async (guide, text) => guideOf(guide.folder)(await request('project-files/save', { workspaceId: guide.folder.id, path: GUIDE, text, revision: guide.revision }))
