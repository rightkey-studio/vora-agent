/** The developer tools: everything the app keeps and sends, to look at and to change. */
import React, { useEffect, useMemo, useState } from 'react'
import { Button, ClippedText, ScrollArea, Segmented, Select, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { Context } from '../context/Context.jsx'
import { guidePart, promptPart, saveGuide, useSources } from '../context/sources.mjs'
import { Help, Rows, SharedProvider, useShared } from '../context/shared.jsx'
import { Tree } from '../context/Tree.jsx'
import { CrewProvider, Face, GroupFace } from '../groups/parts.jsx'
import { strings } from '../locale.mjs'
import { SYSTEM } from '../partners/parts.jsx'
import { reason } from '../../../packages/ui/saving.jsx'
import { timeAgo } from '../time.mjs'
import { Overview } from './Overview.jsx'
import { groupTree, homeName, homeRows, homely, partnerTree, projectTree, promptPlaces } from './trees.mjs'
import { copies } from './words.mjs'
import { partnerReads, projectReads, skillFiles, useHomes, useReads, useSkillUsers, useWorld } from './world.mjs'

const request = (...args) => window.vora.request(...args)
const VIEWS = ['all', 'partners', 'projects', 'groups', 'skills', 'prompts']
const START = { partners: ['profile', 'talks'], projects: ['guide', 'linked', 'talks'], groups: ['group', 'members'] }
const faceOf = id => <Face id={id} />

/** One of `list` on the left, and what it holds beside it. `children` draws that. */
function Place({ label, list, at, onAt, empty, children }) {
  const { d } = useDeveloper()
  const chosen = list.find(item => item.id === at) ?? list[0]
  if (!chosen) return <div className="workspace-empty" role="status">{empty}</div>
  return <div className="ci-place"><ScrollArea className="ci-list"><Rows><ul aria-label={label}>{list.map(item => <li key={item.id}><button type="button" data-menu-row="" aria-current={item === chosen || undefined} onClick={() => onAt(item.id)}>
    {item.face ?? <Icon name={item.icon} size={16} absoluteStrokeWidth={false} />}<span><ClippedText text={item.name} as="b" />{item.note && <ClippedText text={item.note} as="small" />}</span>
    {item.warn && <Tooltip label={d.hasProblems}><Icon name="alert" size={14} absoluteStrokeWidth={false} /></Tooltip>}</button></li>)}</ul></Rows></ScrollArea>
    <Select className="ci-pick" aria-label={label} align="start" value={chosen.id} onValueChange={onAt} options={list.map(item => ({ value: item.id, label: item.name }))} />
    <React.Fragment key={chosen.id}>{children(chosen)}</React.Fragment></div>
}

const Developer = React.createContext(null)
/** @returns {{ d: object, show: object, world: object, talks: object[], homes: object[] | null, visible: boolean, reload: () => void }} `d` is the words. */
const useDeveloper = () => React.useContext(Developer)

function PartnerPlace({ partner }) {
  const { show, talks, homes, visible } = useDeveloper(), { t, lang, notify } = useShared()
  const { data, sources, save } = useSources({ partnerId: partner.id, visible, t, lang })
  const [read, put] = useReads(partner.id, partnerReads(partner.id), visible)
  const tried = work => work.catch(error => notify(reason(error)))
  const act = {
    files: skillFiles, reveal: () => void tried(request('partners/folder/open', { partnerId: partner.id })),
    async memory(entry, body) {
      const { entry: next } = await request('partners/memory/update', { partnerId: partner.id, filename: entry.filename, body, expectedUpdatedAt: entry.updatedAt })
      put({ memory: { ...read.memory, entries: read.memory.entries.map(row => row.filename === next.filename ? next : row) } })
    },
    ability: (kind, id, value) => void tried(kind === 'system' ? save('partner', { [id]: value }, { key: 'system' })
      : kind === 'app' ? request('partners/apps/set', { partnerId: partner.id, apps: [id], enabled: value }).then(put) : request('partners/connectors/set', { partnerId: partner.id, connectors: [id], enabled: value }).then(put)),
  }
  if (!data.partner) return <p className="ci-none" role="status">{t.loading}</p>
  return <Tree label={partner.name} start={START.partners} rows={partnerTree({ partner: data.partner, sources, homes, talks, ...read }, show, act)} />
}

function ProjectPlace({ project }) {
  const { show, talks, homes, visible } = useDeveloper(), { t } = useShared()
  const [read, put] = useReads(project.id, projectReads(project, talks), visible)
  const act = { files: skillFiles, guide: guide => {
    const part = guidePart(guide, async text => { const next = await saveGuide(guide, text); put({ guides: read.guides.map(row => row === guide ? next : row) }) }, t)
    return { ...part, id: guide.path, help: 'project-rules', path: homely(guide.path) }
  } }
  return <Tree label={project.name} start={START.projects} rows={projectTree({ project, homes, talks, ...read }, show, act)} />
}

function Places({ tab, at, onAt }) {
  const { d, show, world, talks, homes, visible, reload } = useDeveloper(), { t, lang } = useShared()
  const { data, sources, save } = useSources({ visible, t, lang })
  const users = useSkillUsers(world.partners, homes, visible && tab === 'skills')
  const parts = group => (data.prompts ?? []).filter(prompt => prompt.group === group).map(prompt => promptPart(prompt, save, lang))
  const of = (list, draw) => <Place label={d.views[tab]} empty={d.empty[tab]} {...{ list, at, onAt }}>{draw}</Place>
  if (tab === 'partners') return of(world.partners.map(partner => ({ id: partner.id, name: partner.name, note: partner.jobTitle, face: faceOf(partner.id), partner })), ({ partner }) => <PartnerPlace partner={partner} />)
  if (tab === 'projects') return of(world.projects.map(project => ({ id: project.id, name: project.name, note: project.folders.map(folder => homely(folder.path)).join(d.comma) || d.noFolder, icon: 'folder', project })), ({ project }) => <ProjectPlace project={project} />)
  if (tab === 'groups') return of(world.groups.map(group => ({ id: group.id, name: group.name, note: d.members(group.members.length), face: <GroupFace id={group.id} avatar={group.avatar} />, group })),
    ({ group }) => <Tree label={group.name} start={START.groups} rows={groupTree({ group, projects: world.projects, prompts: parts('group'), talks, labels: strings[lang].group }, show, { rename: name => request('groups/update', { groupId: group.id, name }).then(reload) })} />)
  if (tab === 'prompts') return of(promptPlaces(sources, parts, d), place => <Tree label={place.name} rows={place.rows} />)
  if (!homes) return <div className="workspace-empty" role="status">{t.loading}</div>
  return of(homes.map(home => ({ id: home.id, name: homeName(home, d), note: home.kind === 'app' ? d.homes.appNote : homely(home.dir), icon: 'puzzle', warn: home.broken.length > 0 || home.skills.some(skill => skill.problems.length), home })),
    ({ home }) => <Tree label={homeName(home, d)} rows={homeRows(home, { t: d, homes, users, files: skillFiles })} />)
}

function Tools({ lang, visible, part }) {
  const { t } = useShared(), d = copies[lang]
  const [tab, setTab] = useState('all'), [at, setAt] = useState({}), [looked, setLooked] = useState(null)
  const { world, talks, error, reload } = useWorld(visible, d), homes = useHomes(visible && ['partners', 'projects', 'skills'].includes(tab))
  useEffect(() => { if (part) { setTab(part.view); setLooked(null) } }, [part])
  const show = useMemo(() => ({
    t: d, words: t, system: SYSTEM, faceOf, look: setLooked, ago: time => timeAgo(d.ago, time), jobOf: id => world?.partners.find(partner => partner.id === id)?.jobTitle ?? '',
  }), [d, t, world])
  const value = { d, show, world, talks, homes, visible, reload }
  const project = looked?.projectId && world.projects.find(row => row.id === looked.projectId), folder = project?.folders.find(row => row.workspaceId)
  return <CrewProvider partners={world?.partners ?? []}><Developer.Provider value={value}>
    <header className="content-band ci-band-top">{looked ? <><Button variant="ghost" size="sm" className="ci-crumb" onClick={() => setLooked(null)}><Icon name="chevronLeft" size={14} />{d.title}</Button><i aria-hidden="true">/</i>{looked.who && <Face id={looked.who} />}<h1>{looked.name}</h1></>
      : <><h1>{d.title}</h1><Segmented label={d.what} value={tab} onValueChange={setTab} options={VIEWS.map(id => ({ value: id, label: d.views[id] }))} /><Help name={d.views[tab]} text={d.viewsHelp[tab]} /></>}</header>
    <div className="ci-console">{!world ? <div className="workspace-empty" role={error ? 'alert' : 'status'}>{error ? <>{t.failed}<Button onClick={reload}>{t.retry}</Button></> : t.loading}</div>
      : looked ? <Context key={looked.id} chatId={looked.chatId} groupId={looked.groupId} speaker={looked.groupId ? looked.who : undefined} partnerId={looked.who} folder={folder ? { id: folder.workspaceId, path: folder.path } : null} visible={visible} />
        : tab === 'all' ? <Overview {...{ d, talks, visible }} partners={world.partners} today={world.latest.today} ago={show.ago} look={setLooked} visit={id => { setAt(old => ({ ...old, partners: id })); setTab('partners') }} />
          : <Places key={tab} tab={tab} at={at[tab]} onAt={id => setAt(old => ({ ...old, [tab]: id }))} />}</div>
  </Developer.Provider></CrewProvider>
}

/** @param {{ lang: 'zh' | 'en', visible: boolean, notify: (text: string) => void, part: { view: string } | null }} props `part` is the view someone was sent to. */
export const DeveloperTools = ({ lang, visible, notify, part }) => <SharedProvider {...{ lang, notify }}><Tools {...{ lang, visible, part }} /></SharedProvider>
