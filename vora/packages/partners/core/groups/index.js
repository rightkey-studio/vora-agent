// The groups of a partner system, put together: the store, the four ports the
// coordinator speaks through, the count of requests they share with the
// partners' own chats, what the partners ask the user for, and the board that
// shows what all of them do.
import { GroupJudging } from './asking.js'
import { GroupCoordinator } from './coordinator.js'
import { AccountLimiter, systemClock } from './limiter.js'
import { PartnerPresence } from './presence.js'
import { ConversationOpening } from '../conversations/opening.js'
import { PartnerMaking, ProjectMaking } from '../partners/making.js'
import { PartnerFeed } from '../engine/feed.js'
import { GroupOpening } from './opening.js'
import { GroupStore } from './store.js'
import { SystemRequests } from '../system/requests.js'
import { Schedules } from '../schedules/schedules.js'
import { ScheduleSetting } from '../schedules/setting.js'
import { TaskBoard } from '../board/board.js'
import { GroupVoices } from './voice.js'
import { GroupWork } from './work.js'

/**
 * @param {object} options
 * @param {import('../partners/registry.js').PartnerRegistry} options.registry
 * @param {import('../engine/conductor.js').PartnerConductor} options.conductor
 * @param {typeof systemClock} [options.clock]
 * @param {(error: Error, what: string) => void} [options.report]
 * @param {object} [options.timing] - as GroupCoordinator takes it.
 */
export function createGroups({ registry, conductor, clock = systemClock, report = () => {}, timing }) {
  const store = new GroupStore(registry)
  conductor.conversations.attachGroups(store)
  const limiter = new AccountLimiter({ clock })
  const voice = new GroupVoices({ store, conductor, clock, report })
  const judge = new GroupJudging({ store, conductor, clock })
  const work = new GroupWork({ store, conductor, clock, report })
  const presence = new PartnerPresence({ conductor })
  const coordinator = new GroupCoordinator({ store, voice, judge, work, presence, clock, limiter, report, timing })
  // What the partners do with the system abilities: each says here what its own does.
  const requests = new SystemRequests({ conductor, report })
  new GroupOpening({ store, conductor, coordinator, requests })
  new ConversationOpening({ store, conductor, requests })
  new ProjectMaking({ conductor, requests })
  new PartnerMaking({ conductor, requests })
  const schedules = new Schedules({ conductor, clock, report })
  new ScheduleSetting({ schedules, requests })
  requests.begin()
  work.attach(coordinator, requests)
  const board = new TaskBoard({ groups: { store, coordinator, work, requests }, conductor, clock, report })
  // Whoever is no longer in a group keeps no session of it.
  coordinator.observe((groupId, event) => {
    if (['deleted', 'work'].includes(event.type)) requests.lookSoon()
    if (!['group', 'deleted'].includes(event.type)) return
    const members = new Set(event.group?.members.map(member => member.id))
    voice.end(session => session.groupId === groupId && !members.has(session.partnerId))
  })
  const feed = new PartnerFeed(coordinator)
  // Renamed, paused, brought back or given another face; or deleted.
  const stopObserving = conductor.observe((chatId, event) => { if (['profile', 'removed'].includes(event.type) && !coordinator.closed) coordinator.partnerChanged(chatId) })
  // Without a group nobody counts, and the partners' own chats go as they always did.
  conductor.attachLimits({ active: () => !coordinator.closed && Boolean(registry.db.one('SELECT 1 FROM groups LIMIT 1')), acquire: request => limiter.acquire(request) })
  return {
    store, coordinator, work, requests, board, schedules, limiter, feed,
    /** Goes on where the app stopped; once, when the engines are there and before anything new is said. */
    recover() {
      coordinator.recover()
      schedules.begin()
    },
    /** A project was renamed, archived or deleted: `groupIds` work, or worked, in it (GroupStore.groupsOn). */
    projectChanged(groupIds) { for (const id of groupIds) coordinator.groupChanged(id) },
    /** Ends what the groups run, before the engines go; the database keeps where each step was. */
    async close() {
      stopObserving()
      feed.close()
      board.close()
      requests.close()
      schedules.close()
      work.close()
      presence.close()
      await coordinator.close()
      await voice.close()
    },
  }
}
