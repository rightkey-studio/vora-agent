import { DatabaseSync } from 'node:sqlite'
import { join, isAbsolute } from 'node:path'
import { listSessionLogs, readSessionLog } from './session-log.mjs'

// Counts the event and message-source shapes of the DSH Sessions behind
// Vora's conversation in a data snapshot: her main task's current native
// session first, then the native sessions her history came from (the retired
// Assistant Main's among them). Vora's sessions are the partner store's
// (partners.db); the Main's old state file names a session nothing writes to
// any more. Logs are read with the reader of the Desktop format
// (KB-220); a session in another format is reported, not guessed at.
const [home, plugins] = process.argv.slice(2)
if (![home, plugins].every(v => v && isAbsolute(v))) throw Error('Usage: node diagnose-sources.mjs SNAPSHOT_DSH SNAPSHOT_PLUGINS')

const store = new DatabaseSync(join(plugins, 'assistant/partners.db'), { readOnly: true })
let natives
try {
  natives = store.prepare(`SELECT l.role, s.engine_session_id AS id FROM partner_profiles p
    JOIN partner_session_links l ON l.partner_id = p.id JOIN sessions s ON s.id = l.session_id
    WHERE p.kind = 'default' AND s.engine = 'dsh' AND s.engine_session_id IS NOT NULL
    ORDER BY l.role = 'canonical' DESC, l.created_at`).all()
} finally { store.close() }
if (!natives.length) throw Error('快照里的 Vora 还没有 DSH 会话：先迁移，再打开一次 Vora')

const directories = new Map(listSessionLogs(home).sessions.map(session => [session.id, session.directory]))
const sessions = natives.map(({ role, id }) => {
  if (!directories.has(id)) return { role, sessionId: id, unreadable: 'missing' }
  let events
  try { ({ events } = readSessionLog(directories.get(id))) } catch (error) { return { role, sessionId: id, unreadable: error.code ?? error.message } }
  const sources = new Map(), descriptors = new Map()
  let callRecords = 0, firstSurface, firstStep
  for (const e of events) {
    if (e.type === 'step/start' && firstStep === undefined) firstStep = e.seq
    if (['user/message', 'assistant/message', 'tool/result'].includes(e.type) && firstSurface === undefined) firstSurface = e.seq
    if (e.type === 'subagent/descriptor') descriptors.set(e.data.version, (descriptors.get(e.data.version) ?? 0) + 1)
    const messages = e.type === 'agent/inbox/spliced' ? e.data.inserted : e.type === 'user/message' ? [e.data] : ['assistant/message', 'tool/result'].includes(e.type) ? [e.data.message] : []
    for (const m of messages) {
      if (!m?.source) continue
      if (m.source.callRecord) callRecords++
      const signature = JSON.stringify({ kind: m.source.kind, keys: Object.keys(m.source).sort() })
      sources.set(signature, (sources.get(signature) ?? 0) + 1)
    }
  }
  return { role, sessionId: id, events: events.length, firstSurface, firstStep, callRecords, descriptors: Object.fromEntries(descriptors), sources: [...sources].map(([shape, count]) => ({ shape: JSON.parse(shape), count })) }
})
console.log(JSON.stringify({ sessions }, null, 2))
