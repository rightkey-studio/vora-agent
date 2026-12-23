// "DSHP"; identifies the partner database so a foreign SQLite file is never adopted.
export const APPLICATION_ID = 0x44534850
export const SCHEMA_VERSION = 5

export const PARTNER_KINDS = Object.freeze(['default', 'custom'])
export const PARTNER_STATUSES = Object.freeze(['active', 'paused', 'error', 'archived', 'deleting'])
export const LINK_ROLES = Object.freeze(['canonical', 'history', 'delegation', 'group', 'thread', 'routine'])
// Engine translators add roles over time; the list is validated in code so a new
// role never needs a table rebuild of the timeline.
export const MESSAGE_ROLES = Object.freeze(['user', 'assistant', 'thinking', 'tool_use', 'tool_result', 'ask_user', 'approval', 'plan', 'error', 'notice', 'agent_switch'])

const list = values => values.map(value => `'${value}'`).join(', ')
const JSON_OBJECT = column => `CHECK (json_valid(${column}) AND json_type(${column}) = 'object')`
const OPTIONAL_JSON_OBJECT = column => `CHECK (${column} IS NULL OR (json_valid(${column}) AND json_type(${column}) = 'object'))`
const JSON_ARRAY = column => `CHECK (json_valid(${column}) AND json_type(${column}) = 'array')`

export const TASK_KINDS = Object.freeze(['project', 'dialogue'])

// A task is the user's own work with an engine, with no identity, memory or
// partner tools (partners-plan §4.3) unless the user gave it to a partner: a
// project task may hold one `thread` link, and is that partner's work while it does. A project
// task works in a folder the host registered (its session's working_dir); a
// dialogue task has none and works in an empty directory the plugin makes
// for it, derived from its ID, so working_dir stays null.
const PROJECTS = String.raw`
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  folders_json TEXT NOT NULL DEFAULT '[]' ${JSON_ARRAY('folders_json')},
  pinned_at INTEGER,
  archived_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
`

const TASKS = String.raw`
CREATE TABLE tasks (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN (${list(TASK_KINDS)})),
  project_id TEXT REFERENCES projects(id),
  archived_at INTEGER,
  created_at INTEGER NOT NULL
);
`

// The projects a partner works in, chosen from either side: the partner's
// settings or the project's. A link gives the partner every folder of the
// project to read and write, whatever folders the project has then.
const PARTNER_PROJECTS = String.raw`
CREATE TABLE partner_projects (
  partner_id TEXT NOT NULL REFERENCES partner_profiles(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (partner_id, project_id)
) WITHOUT ROWID;
CREATE INDEX partner_projects_by_project ON partner_projects(project_id);
`

const PROJECTS_AND_ARCHIVE = String.raw`
${PROJECTS}
ALTER TABLE tasks ADD COLUMN project_id TEXT REFERENCES projects(id);
ALTER TABLE tasks ADD COLUMN archived_at INTEGER;
ALTER TABLE sessions ADD COLUMN workspace_json TEXT ${OPTIONAL_JSON_OBJECT('workspace_json')};
UPDATE sessions SET workspace_json = json_object('cwd', working_dir, 'roots', json('[]'))
  WHERE engine_session_id IS NOT NULL AND working_dir IS NOT NULL
    AND id IN (SELECT session_id FROM tasks WHERE kind = 'project');
UPDATE sessions SET working_dir = NULL
  WHERE id IN (SELECT session_id FROM tasks WHERE kind = 'project');
UPDATE tasks SET kind = 'dialogue' WHERE kind = 'project';
`

// Version 2 had direct sessions: Codex in a project. Each becomes a project
// task on the route it had. A partner's engine switch waiting for the next
// input was its profile's primary route on another engine than the canonical
// session runs; from version 3 a session holds its own waiting switch.
const TASKS_V3 = String.raw`
CREATE TABLE tasks (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN (${list(TASK_KINDS)})),
  created_at INTEGER NOT NULL
);
`

const TASKS_FROM_DIRECT_SESSIONS = String.raw`
${TASKS_V3}
INSERT INTO tasks (session_id, kind, created_at) SELECT session_id, 'project', created_at FROM direct_sessions;
DROP TABLE direct_sessions;
UPDATE sessions SET pending_switch_json = (
  SELECT json_extract(v.capabilities_json, '$.models[0]')
  FROM partner_session_links l
  JOIN partner_profiles p ON p.id = l.partner_id
  JOIN partner_profile_versions v ON v.partner_id = p.id AND v.version = p.current_version
  WHERE l.session_id = sessions.id AND l.role = 'canonical'
    AND json_type(v.capabilities_json, '$.models[0]') = 'object'
    AND json_extract(v.capabilities_json, '$.models[0].engine') != json_extract(sessions.route_json, '$.engine')
)
WHERE engine_session_id IS NOT NULL AND route_json IS NOT NULL;
`

const DIRECT_SESSIONS = String.raw`
CREATE TABLE direct_sessions (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
`

// What an older database runs to reach each version, in order; a version is
// reached inside one transaction, so a database is never left between two.
export const MIGRATIONS = Object.freeze({ 2: DIRECT_SESSIONS, 3: TASKS_FROM_DIRECT_SESSIONS, 4: PROJECTS_AND_ARCHIVE, 5: PARTNER_PROJECTS })

// sessions.queue_json holds the inputs waiting for the engine, oldest first; the
// queue belongs to the product session, not to an engine, so it survives Host
// restarts and engine rebuilds. queue_paused stops dispatch until resumed.
// partner_profiles.canonical_session_id mirrors the single canonical link. The
// triggers keep the two in step so no writer can leave them disagreeing. A
// name is reserved by partners that still exist: one waiting in `deleting`
// for its files to go no longer holds it.
export const SCHEMA = String.raw`
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  working_dir TEXT,
  engine TEXT,
  engine_session_id TEXT,
  route_json TEXT ${OPTIONAL_JSON_OBJECT('route_json')},
  pending_switch_json TEXT ${OPTIONAL_JSON_OBJECT('pending_switch_json')},
  workspace_json TEXT ${OPTIONAL_JSON_OBJECT('workspace_json')},
  queue_json TEXT NOT NULL DEFAULT '[]' ${JSON_ARRAY('queue_json')},
  queue_paused INTEGER NOT NULL DEFAULT 0 CHECK (queue_paused IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (engine_session_id IS NULL OR engine IS NOT NULL)
);
CREATE UNIQUE INDEX uniq_sessions_engine_handle ON sessions(engine, engine_session_id) WHERE engine_session_id IS NOT NULL;

CREATE TABLE partner_profiles (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'custom' CHECK (kind IN (${list(PARTNER_KINDS)})),
  display_name TEXT NOT NULL CHECK (length(display_name) >= 1),
  name_key TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  avatar TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN (${list(PARTNER_STATUSES)})),
  hidden_at INTEGER,
  pinned_at INTEGER,
  attention_reason TEXT,
  attention_at INTEGER,
  current_version INTEGER NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  canonical_session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX uniq_partner_profiles_name ON partner_profiles(name_key) WHERE status != 'deleting';
CREATE UNIQUE INDEX uniq_partner_profiles_default ON partner_profiles(kind) WHERE kind = 'default';
CREATE INDEX idx_partner_profiles_status_updated ON partner_profiles(status, updated_at);

CREATE TABLE partner_profile_versions (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES partner_profiles(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version >= 1),
  display_name TEXT NOT NULL,
  description TEXT NOT NULL,
  avatar TEXT NOT NULL,
  identity_source TEXT NOT NULL DEFAULT '',
  system_prompt TEXT NOT NULL DEFAULT '',
  capabilities_json TEXT NOT NULL DEFAULT '{}' ${JSON_OBJECT('capabilities_json')},
  created_at INTEGER NOT NULL,
  UNIQUE (partner_id, version)
);

CREATE TABLE partner_session_links (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES partner_profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
  profile_version INTEGER NOT NULL CHECK (profile_version >= 1),
  role TEXT NOT NULL CHECK (role IN (${list(LINK_ROLES)})),
  route_key TEXT,
  created_at INTEGER NOT NULL,
  archived_at INTEGER
);
CREATE UNIQUE INDEX uniq_partner_session_links_canonical ON partner_session_links(partner_id) WHERE role = 'canonical';
CREATE INDEX idx_partner_session_links_partner_role ON partner_session_links(partner_id, role);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL CHECK (seq >= 1),
  client_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content_json TEXT NOT NULL ${JSON_OBJECT('content_json')},
  tool_use_id TEXT,
  source TEXT NOT NULL,
  engine TEXT,
  model TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (session_id, seq),
  UNIQUE (session_id, client_id)
);
CREATE INDEX idx_messages_session_created ON messages(session_id, created_at);

CREATE TRIGGER partner_default_not_deleted BEFORE DELETE ON partner_profiles WHEN OLD.kind = 'default'
BEGIN SELECT RAISE(ABORT, 'default partner cannot be deleted'); END;

CREATE TRIGGER partner_default_kept BEFORE UPDATE OF kind ON partner_profiles WHEN OLD.kind = 'default' AND NEW.kind != 'default'
BEGIN SELECT RAISE(ABORT, 'default partner cannot become a custom partner'); END;

CREATE TRIGGER partner_canonical_linked AFTER INSERT ON partner_session_links WHEN NEW.role = 'canonical'
BEGIN UPDATE partner_profiles SET canonical_session_id = NEW.session_id WHERE id = NEW.partner_id; END;

CREATE TRIGGER partner_canonical_relinked AFTER UPDATE OF role, session_id ON partner_session_links WHEN NEW.role = 'canonical' OR OLD.role = 'canonical'
BEGIN
  UPDATE partner_profiles SET canonical_session_id = NULL WHERE id = OLD.partner_id AND OLD.role = 'canonical' AND canonical_session_id = OLD.session_id;
  UPDATE partner_profiles SET canonical_session_id = NEW.session_id WHERE id = NEW.partner_id AND NEW.role = 'canonical';
END;

CREATE TRIGGER partner_canonical_unlinked AFTER DELETE ON partner_session_links WHEN OLD.role = 'canonical'
BEGIN UPDATE partner_profiles SET canonical_session_id = NULL WHERE id = OLD.partner_id AND canonical_session_id = OLD.session_id; END;
${PROJECTS}
${TASKS}
${PARTNER_PROJECTS}`
