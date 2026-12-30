// "DSHP"; identifies the partner database so a foreign SQLite file is never adopted.
export const APPLICATION_ID = 0x44534850
export const SCHEMA_VERSION = 12

export const PARTNER_KINDS = Object.freeze(['default', 'custom'])
export const PARTNER_STATUSES = Object.freeze(['active', 'paused', 'error', 'archived', 'deleting'])
export const LINK_ROLES = Object.freeze(['canonical', 'history', 'delegation', 'group', 'thread', 'routine'])
// Engine translators add roles over time; the list is validated in code so a new
// role never needs a table rebuild of the timeline.
export const MESSAGE_ROLES = Object.freeze(['user', 'assistant', 'thinking', 'tool_use', 'tool_result', 'ask_user', 'approval', 'plan', 'error', 'notice', 'agent_switch'])

// Who answers a group's message that names nobody: everybody the judgement picks, nobody, or one partner.
export const GROUP_ANSWERS = Object.freeze(['all', 'mentioned', 'one'])
export const GROUP_WAIT_MINUTES = Object.freeze([0, 1, 2, 5])
export const GROUP_SPEAKERS_MAX = 8
export const GROUP_NAME_MAX = 40
// Where a partner stands with one message. Those in OPEN_READS are not settled: a restart takes them up again.
export const OPEN_READS = Object.freeze(['unread', 'thinking', 'chosen', 'typing', 'later'])
export const READ_STATES = Object.freeze([...OPEN_READS, 'done', 'passed', 'withdrawn', 'failed'])
// Why it answers or not: what the judgement gave it, or what made one needless or stood in for it.
export const READ_VERDICTS = Object.freeze(['mine', 'could', 'no', 'mentioned', 'appointed', 'fallback'])
export const OPEN_WORK = Object.freeze(['pending', 'running', 'waiting'])
export const WORK_STATES = Object.freeze([...OPEN_WORK, 'done', 'failed', 'stopped'])
// What became of what a partner asked the user for. `void`: nobody can answer it any more, or a later one took its place.
export const REQUEST_STATES = Object.freeze(['open', 'granted', 'refused', 'void'])
// How far one time of a scheduled task is: in line in its conversation, being done, or over.
export const OPEN_RUNS = Object.freeze(['waiting', 'running'])
export const RUN_STATES = Object.freeze([...OPEN_RUNS, 'done', 'failed', 'stopped'])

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

// What a group had a partner do in a conversation made for it: which group and who asked, as they were called then. Such a
// conversation outlives the group; it is the partner's, and never one the user began.
const ERRAND_OF_TASK = `errand_json TEXT ${OPTIONAL_JSON_OBJECT('errand_json')}`
const TASKS = String.raw`
CREATE TABLE tasks (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN (${list(TASK_KINDS)})),
  project_id TEXT REFERENCES projects(id),
  archived_at INTEGER,
  created_at INTEGER NOT NULL,
  ${ERRAND_OF_TASK}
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

// Groups (partners-plan §8): the user and several partners in one chat, a
// timeline of its own beside every partner's sessions.
//
// A member's row stays when it leaves, for the messages it wrote; `name` is
// filled when the partner itself is deleted and nothing else can tell it.
// Whoever leaves reads nothing more and answers nothing more; what it had
// decided stays as it was. Work belongs to the session it is done in: it
// outlives the membership, and ends with the session.
//
// `origin` is the only thing that says whose words a message is: a partner's
// never count as the user's. `chained` marks a partner's message that answers
// a partner; `counted_from` is where the count of those begins anew (`halt`).
// `answers_id` and `quote_id` name messages of the same group, none of which
// is ever deleted alone. `goal` is what a partner opened the group for, and
// `opened_in` the session where the user asked for it.
const NOW_MS = "CAST(unixepoch('subsec') * 1000 AS INTEGER)"
const TASK_OF_WORK = 'task_id TEXT REFERENCES board_tasks(id) ON DELETE SET NULL'
const GROUP_GOAL = "goal TEXT NOT NULL DEFAULT ''"
const GROUP_OPENED_IN = 'opened_in TEXT REFERENCES sessions(id) ON DELETE SET NULL'
const GROUPS = groups({ purpose: `,\n  ${GROUP_GOAL},\n  ${GROUP_OPENED_IN}` })
const GROUPS_V6 = groups({ project: 'project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,\n  ' })
function groups({ project = '', purpose = '' }) { return String.raw`
CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND ${GROUP_NAME_MAX}),
  avatar TEXT NOT NULL DEFAULT '',
  answers TEXT NOT NULL DEFAULT 'all' CHECK (answers IN (${list(GROUP_ANSWERS)})),
  answerer_id TEXT REFERENCES partner_profiles(id),
  wait_minutes INTEGER NOT NULL DEFAULT 5 CHECK (wait_minutes IN (${GROUP_WAIT_MINUTES.join(', ')})),
  max_speakers INTEGER NOT NULL DEFAULT 3 CHECK (max_speakers BETWEEN 1 AND ${GROUP_SPEAKERS_MAX}),
  ${project}halt TEXT CHECK (halt IN ('asking', 'stopped')),
  counted_from INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL${purpose},
  CHECK ((answers = 'one') = (answerer_id IS NOT NULL))
);

CREATE TABLE group_members (
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  partner_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  name TEXT,
  joined_at INTEGER NOT NULL,
  left_at INTEGER,
  PRIMARY KEY (group_id, partner_id)
) WITHOUT ROWID;
CREATE INDEX group_members_by_partner ON group_members(partner_id);

CREATE TABLE group_messages (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL CHECK (seq >= 1),
  client_id TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('user', 'partner', 'host')),
  author_id TEXT,
  content_json TEXT NOT NULL ${JSON_OBJECT('content_json')},
  mentions_json TEXT NOT NULL DEFAULT '[]' ${JSON_ARRAY('mentions_json')},
  kinds_json TEXT NOT NULL DEFAULT '[]' ${JSON_ARRAY('kinds_json')},
  search_text TEXT NOT NULL DEFAULT '',
  answers_id TEXT,
  quote_id TEXT,
  chained INTEGER NOT NULL DEFAULT 0 CHECK (chained IN (0, 1)),
  created_at INTEGER NOT NULL,
  UNIQUE (group_id, seq),
  UNIQUE (group_id, client_id),
  FOREIGN KEY (group_id, author_id) REFERENCES group_members(group_id, partner_id),
  CHECK ((origin = 'partner') = (author_id IS NOT NULL)),
  CHECK (chained = 0 OR origin = 'partner')
);
CREATE INDEX group_messages_by_author ON group_messages(group_id, author_id, seq);

CREATE TABLE group_reads (
  message_id TEXT NOT NULL REFERENCES group_messages(id) ON DELETE CASCADE,
  partner_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN (${list(READ_STATES)})),
  verdict TEXT CHECK (verdict IN (${list(READ_VERDICTS)})),
  reason TEXT NOT NULL DEFAULT '',
  late INTEGER NOT NULL DEFAULT 0 CHECK (late IN (0, 1)),
  wrong_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (message_id, partner_id)
);
CREATE INDEX group_reads_open ON group_reads(partner_id, message_id) WHERE state IN (${list(OPEN_READS)});

CREATE TABLE group_work (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  partner_id TEXT NOT NULL,
  message_id TEXT NOT NULL REFERENCES group_messages(id) ON DELETE CASCADE,
  assigned_by TEXT,
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  request_json TEXT NOT NULL ${JSON_OBJECT('request_json')},
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN (${list(WORK_STATES)})),
  steps_done INTEGER,
  steps_total INTEGER,
  now_text TEXT NOT NULL DEFAULT '',
  waiting_for TEXT,
  result_json TEXT ${OPTIONAL_JSON_OBJECT('result_json')},
  report_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  ended_at INTEGER,
  CHECK ((state = 'waiting') = (waiting_for IS NOT NULL))
);
CREATE INDEX group_work_by_group ON group_work(group_id, created_at);
CREATE INDEX group_work_by_message ON group_work(message_id);
CREATE INDEX group_work_by_session ON group_work(session_id);

CREATE TRIGGER group_partner_deleted BEFORE DELETE ON partner_profiles
BEGIN
  UPDATE group_members SET name = OLD.display_name, left_at = COALESCE(left_at, OLD.updated_at) WHERE partner_id = OLD.id;
  UPDATE group_work SET state = 'stopped', waiting_for = NULL, updated_at = OLD.updated_at, ended_at = OLD.updated_at
    WHERE partner_id = OLD.id AND state IN (${list(OPEN_WORK)});
END;

CREATE TRIGGER group_member_left AFTER UPDATE OF left_at ON group_members WHEN NEW.left_at IS NOT NULL AND OLD.left_at IS NULL
BEGIN
  UPDATE groups SET answers = 'all', answerer_id = NULL WHERE id = NEW.group_id AND answerer_id = NEW.partner_id;
  DELETE FROM group_reads WHERE partner_id = NEW.partner_id AND state = 'unread'
    AND message_id IN (SELECT id FROM group_messages WHERE group_id = NEW.group_id);
  UPDATE group_reads SET state = 'passed', reason = '已不在群里', updated_at = NEW.left_at
    WHERE partner_id = NEW.partner_id AND state IN (${list(OPEN_READS)})
    AND message_id IN (SELECT id FROM group_messages WHERE group_id = NEW.group_id);
END;

CREATE TRIGGER group_work_session_deleted AFTER UPDATE OF session_id ON group_work
WHEN NEW.session_id IS NULL AND OLD.session_id IS NOT NULL AND NEW.state IN (${list(OPEN_WORK)})
BEGIN UPDATE group_work SET state = 'stopped', waiting_for = NULL, updated_at = ${NOW_MS}, ended_at = ${NOW_MS} WHERE id = NEW.id; END;
` }

// The projects the work handed out in a group is done in, in the order they were chosen.
const GROUP_PROJECTS = String.raw`
CREATE TABLE group_projects (
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (group_id, project_id)
) WITHOUT ROWID;
CREATE INDEX group_projects_by_project ON group_projects(project_id);
`

// In version 6 a group had one project at most.
const PROJECTS_OF_GROUPS = String.raw`
${GROUP_PROJECTS}
INSERT INTO group_projects (group_id, project_id, position) SELECT id, project_id, 0 FROM groups WHERE project_id IS NOT NULL;
ALTER TABLE groups DROP COLUMN project_id;
`

// Up to version 7 a partner had its description alone, which now holds what the job is responsible for.
const JOB_TITLES = String.raw`
ALTER TABLE partner_profiles ADD COLUMN job_title TEXT NOT NULL DEFAULT '';
ALTER TABLE partner_profile_versions ADD COLUMN job_title TEXT NOT NULL DEFAULT '';
`

// What versions 9 to 11 had: the tasks of a board, whose parts were done by the work of the groups, and the plans partners put before the user.
const BOARD = String.raw`
CREATE TABLE board_tasks (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES board_tasks(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'task' CHECK (kind IN ('task', 'bug')),
  title TEXT NOT NULL CHECK (length(title) >= 1),
  goal TEXT NOT NULL DEFAULT '',
  steps TEXT NOT NULL DEFAULT '',
  raised_by TEXT,
  owner_kind TEXT CHECK (owner_kind IN ('partner', 'user')),
  owner_id TEXT,
  owner_name TEXT,
  assigned_by TEXT,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  group_id TEXT REFERENCES groups(id) ON DELETE SET NULL,
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  due_at INTEGER,
  source_json TEXT ${OPTIONAL_JSON_OBJECT('source_json')},
  candidate INTEGER NOT NULL DEFAULT 0 CHECK (candidate IN (0, 1)),
  position REAL NOT NULL DEFAULT 0,
  returns INTEGER NOT NULL DEFAULT 0 CHECK (returns >= 0),
  delivered_at INTEGER,
  result_json TEXT ${OPTIONAL_JSON_OBJECT('result_json')},
  closed TEXT CHECK (closed IN ('done', 'dropped')),
  closed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((owner_kind IS 'partner') = (owner_id IS NOT NULL)),
  CHECK ((closed IS NULL) = (closed_at IS NULL)),
  CHECK (parent_id IS NULL OR (group_id IS NULL AND parent_id != id))
);
CREATE UNIQUE INDEX uniq_board_tasks_group ON board_tasks(group_id) WHERE group_id IS NOT NULL;
CREATE INDEX board_tasks_by_parent ON board_tasks(parent_id);
CREATE INDEX board_tasks_by_session ON board_tasks(session_id);
CREATE INDEX group_work_by_task ON group_work(task_id);

CREATE TRIGGER board_task_depth_added BEFORE INSERT ON board_tasks
WHEN NEW.parent_id IS NOT NULL AND EXISTS (SELECT 1 FROM board_tasks WHERE id = NEW.parent_id AND parent_id IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'a part of a task has no parts of its own'); END;

CREATE TRIGGER board_task_depth_moved BEFORE UPDATE OF parent_id ON board_tasks
WHEN NEW.parent_id IS NOT NULL AND EXISTS (SELECT 1 FROM board_tasks WHERE (id = NEW.parent_id AND parent_id IS NOT NULL) OR parent_id = NEW.id)
BEGIN SELECT RAISE(ABORT, 'a part of a task has no parts of its own'); END;

CREATE TRIGGER board_owner_deleted BEFORE DELETE ON partner_profiles
BEGIN
  UPDATE board_tasks SET owner_name = OLD.display_name WHERE owner_id = OLD.id AND closed IS NOT NULL;
  UPDATE board_tasks SET owner_kind = NULL, owner_id = NULL, updated_at = OLD.updated_at WHERE owner_id = OLD.id AND closed IS NULL;
END;

CREATE TABLE board_plans (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  partner_id TEXT NOT NULL REFERENCES partner_profiles(id) ON DELETE CASCADE,
  content_json TEXT NOT NULL ${JSON_OBJECT('content_json')},
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'started', 'dismissed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX uniq_board_plans_open ON board_plans(session_id) WHERE state = 'open';
`

// What the partners ask the user for with a system ability (system/requests.js). `ability` is checked in code, so a new one needs no new table.
const SYSTEM_REQUESTS = String.raw`
CREATE TABLE system_requests (
  id TEXT PRIMARY KEY,
  ability TEXT NOT NULL,
  partner_id TEXT NOT NULL REFERENCES partner_profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  work_id TEXT REFERENCES group_work(id) ON DELETE SET NULL,
  group_id TEXT REFERENCES groups(id) ON DELETE SET NULL,
  content_json TEXT NOT NULL ${JSON_OBJECT('content_json')},
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN (${list(REQUEST_STATES)})),
  made_json TEXT ${OPTIONAL_JSON_OBJECT('made_json')},
  answered_seq INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX uniq_system_requests_open ON system_requests(session_id, ability) WHERE state = 'open';
CREATE INDEX system_requests_by_partner ON system_requests(partner_id);

CREATE TRIGGER system_request_partner_rests AFTER UPDATE OF status ON partner_profiles WHEN NEW.status IN ('paused', 'archived', 'deleting')
BEGIN UPDATE system_requests SET state = 'void', updated_at = NEW.updated_at WHERE partner_id = NEW.id AND state = 'open'; END;

CREATE TRIGGER system_request_group_deleted BEFORE DELETE ON groups
BEGIN
  UPDATE system_requests SET state = 'void', updated_at = ${NOW_MS} WHERE state = 'open'
    AND (group_id = OLD.id OR work_id IN (SELECT id FROM group_work WHERE group_id = OLD.id));
END;

CREATE TRIGGER system_request_work_over AFTER UPDATE OF state ON group_work WHEN NEW.state NOT IN (${list(OPEN_WORK)})
BEGIN UPDATE system_requests SET state = 'void', updated_at = NEW.updated_at WHERE work_id = NEW.id AND state = 'open'; END;
`

// What a partner is to do at a time the user set (schedules/schedules.js). It belongs to a conversation: as `partner_id` in the partner's own
// chat, whose session may be replaced, as `session_id` in any other. `next_at` is the time it waits for, none while it is off.
const SCHEDULES = String.raw`
CREATE TABLE scheduled_tasks (
  id TEXT PRIMARY KEY,
  partner_id TEXT REFERENCES partner_profiles(id) ON DELETE CASCADE,
  session_id TEXT REFERENCES sessions(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) >= 1),
  words TEXT NOT NULL CHECK (length(words) >= 1),
  rule_json TEXT NOT NULL ${JSON_OBJECT('rule_json')},
  next_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((partner_id IS NULL) != (session_id IS NULL))
);
CREATE INDEX scheduled_tasks_by_partner ON scheduled_tasks(partner_id);
CREATE INDEX scheduled_tasks_by_session ON scheduled_tasks(session_id);

CREATE TABLE scheduled_runs (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES scheduled_tasks(id) ON DELETE CASCADE,
  due_at INTEGER NOT NULL,
  asked INTEGER NOT NULL DEFAULT 0 CHECK (asked IN (0, 1)),
  state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN (${list(RUN_STATES)})),
  message_id TEXT,
  result TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE INDEX scheduled_runs_by_task ON scheduled_runs(task_id, created_at);
`

// What version 9 had in its place: one ability, with a table and a switch of its own.
const GROUP_REQUESTS_V9 = String.raw`
CREATE TABLE group_requests (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES partner_profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  work_id TEXT REFERENCES group_work(id) ON DELETE SET NULL,
  group_id TEXT REFERENCES groups(id) ON DELETE SET NULL,
  content_json TEXT NOT NULL ${JSON_OBJECT('content_json')},
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN (${list(REQUEST_STATES)})),
  opened_id TEXT REFERENCES groups(id) ON DELETE SET NULL,
  answered_seq INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX uniq_group_requests_open ON group_requests(session_id) WHERE state = 'open';
CREATE INDEX group_requests_by_partner ON group_requests(partner_id);

CREATE TRIGGER group_request_partner_rests AFTER UPDATE OF status ON partner_profiles WHEN NEW.status IN ('paused', 'archived', 'deleting')
BEGIN UPDATE group_requests SET state = 'void', updated_at = NEW.updated_at WHERE partner_id = NEW.id AND state = 'open'; END;

CREATE TRIGGER group_request_group_deleted BEFORE DELETE ON groups
BEGIN
  UPDATE group_requests SET state = 'void', updated_at = ${NOW_MS} WHERE state = 'open'
    AND (group_id = OLD.id OR work_id IN (SELECT id FROM group_work WHERE group_id = OLD.id));
END;

CREATE TRIGGER group_request_work_over AFTER UPDATE OF state ON group_work WHEN NEW.state NOT IN (${list(OPEN_WORK)})
BEGIN UPDATE group_requests SET state = 'void', updated_at = NEW.updated_at WHERE work_id = NEW.id AND state = 'open'; END;
`
const TASK_BOARD = String.raw`
ALTER TABLE partner_profiles ADD COLUMN can_open_groups INTEGER NOT NULL DEFAULT 0 CHECK (can_open_groups IN (0, 1));
ALTER TABLE group_work ADD COLUMN ${TASK_OF_WORK};
${BOARD}
${GROUP_REQUESTS_V9}`

// How far the user lets a partner go with each system ability (abilities.js). No profile version has it: it is the user's choice, not who the partner is.
const SYSTEM_LEAVES = `system_json TEXT NOT NULL DEFAULT '{}' ${JSON_OBJECT('system_json')}`
// No released app had version 9, so what was asked then is not kept; what the user chose is.
const SYSTEM_ABILITIES = String.raw`
ALTER TABLE partner_profiles ADD COLUMN ${SYSTEM_LEAVES};
UPDATE partner_profiles SET system_json = '{"groups":"always"}' WHERE can_open_groups = 1;
DROP TRIGGER group_request_partner_rests;
DROP TRIGGER group_request_group_deleted;
DROP TRIGGER group_request_work_over;
DROP TABLE group_requests;
ALTER TABLE partner_profiles DROP COLUMN can_open_groups;
${SYSTEM_REQUESTS}`

// The task board of versions 9 to 11 is gone: its tables stay where they were made, and nothing reads them. What a group
// was opened for is the group's own from now on. And what a group gives a partner to do gets a conversation of its own.
// A partner made from now on greets the user once; those there before do not. `origin_json` is where one that another partner made comes from.
const GREETS = 'greets INTEGER NOT NULL DEFAULT 0 CHECK (greets IN (0, 1))'
const ORIGIN = `origin_json TEXT ${OPTIONAL_JSON_OBJECT('origin_json')}`
const GOALS_OF_GROUPS = String.raw`
ALTER TABLE partner_profiles ADD COLUMN ${GREETS};
ALTER TABLE partner_profiles ADD COLUMN ${ORIGIN};
ALTER TABLE groups ADD COLUMN ${GROUP_GOAL};
ALTER TABLE groups ADD COLUMN ${GROUP_OPENED_IN};
ALTER TABLE tasks ADD COLUMN ${ERRAND_OF_TASK};
UPDATE groups SET (goal, opened_in) = (SELECT COALESCE(NULLIF(goal, ''), title), session_id FROM board_tasks WHERE group_id = groups.id)
  WHERE id IN (SELECT group_id FROM board_tasks);
UPDATE tasks SET errand_json = (SELECT json_object('groupId', g.id, 'groupName', g.name, 'by', json(CASE WHEN p.id IS NULL THEN NULL ELSE json_object('id', p.id, 'name', p.display_name) END))
    FROM group_work w JOIN groups g ON g.id = w.group_id LEFT JOIN partner_profiles p ON p.id = w.assigned_by WHERE w.id = tasks.session_id)
  WHERE session_id IN (SELECT w.id FROM group_work w JOIN partner_session_links l ON l.session_id = w.id AND l.partner_id = w.partner_id);
UPDATE group_work SET state = 'stopped', ended_at = updated_at WHERE state IN (${list(OPEN_WORK)}) AND session_id IN (SELECT canonical_session_id FROM partner_profiles);
UPDATE group_work SET session_id = NULL WHERE session_id IN (SELECT canonical_session_id FROM partner_profiles);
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
export const MIGRATIONS = Object.freeze({ 2: DIRECT_SESSIONS, 3: TASKS_FROM_DIRECT_SESSIONS, 4: PROJECTS_AND_ARCHIVE, 5: PARTNER_PROJECTS, 6: GROUPS_V6, 7: PROJECTS_OF_GROUPS, 8: JOB_TITLES, 9: TASK_BOARD, 10: SYSTEM_ABILITIES, 11: SCHEDULES, 12: GOALS_OF_GROUPS })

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
  updated_at INTEGER NOT NULL,
  job_title TEXT NOT NULL DEFAULT '',
  ${SYSTEM_LEAVES},
  ${GREETS},
  ${ORIGIN}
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
  job_title TEXT NOT NULL DEFAULT '',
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
${PARTNER_PROJECTS}
${GROUPS}
${GROUP_PROJECTS}
${SYSTEM_REQUESTS}
${SCHEDULES}`
