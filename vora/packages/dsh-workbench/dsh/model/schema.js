// "DSWB"; differs from the old organizer database on purpose.
export const APPLICATION_ID = 0x44535742
export const SCHEMA_VERSION = 5

const DATE = "GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'"

// The unsubmitted review of the cycle awaiting confirmation; it never changes
// the plan. Decisions keep the item version they were made on (KB-174).
export const CYCLE_DRAFTS = String.raw`
CREATE TABLE cycle_drafts (
  cycle_id TEXT PRIMARY KEY REFERENCES cycles(id) ON DELETE CASCADE,
  cycle_version INTEGER NOT NULL CHECK (cycle_version >= 1),
  goal TEXT NOT NULL CHECK (length(goal) <= 2000),
  decisions_json TEXT NOT NULL CHECK (json_valid(decisions_json) AND json_type(decisions_json) = 'array'),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  updated_at INTEGER NOT NULL
);
`

// The first move into doing is the start. Items started before the column
// existed take it from their earliest audited doing or verify state; imports
// of older exports derive it the same way.
export const DERIVE_STARTED_AT = String.raw`
UPDATE work_items SET started_at = (
  SELECT MIN(a.created_at) FROM audit_events a
  WHERE a.record_kind = 'item' AND a.record_id = work_items.id AND json_extract(a.after_json, '$.status') IN ('doing', 'verify')
);
`
export const STARTED_AT = String.raw`
ALTER TABLE work_items ADD COLUMN started_at INTEGER CHECK (started_at IS NULL OR started_at >= 0);
${DERIVE_STARTED_AT}
`

// Table builders are shared with the migration that rebuilds these tables.
export const resolutionsTable = (name) => String.raw`
CREATE TABLE ${name} (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  outcome TEXT NOT NULL CHECK (outcome IN ('achieved', 'not_achieved')),
  applies_to TEXT NOT NULL CHECK (applies_to IN ('normal', 'issue', 'work', 'any')),
  builtin INTEGER NOT NULL CHECK (builtin IN (0, 1)),
  archived_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (builtin = 1 OR applies_to IN ('normal', 'issue', 'work')),
  CHECK (builtin = 0 OR archived_at IS NULL)
);
`

// Only「我」is a person; every other executor is an agent whose work needs
// verification, so the table holds no kind column.
export const EXECUTORS = String.raw`
CREATE TABLE executors (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(label) BETWEEN 1 AND 40),
  builtin INTEGER NOT NULL CHECK (builtin IN (0, 1)),
  archived_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (builtin = 0 OR archived_at IS NULL)
);
`

export const workItemsTable = (name) => String.raw`
CREATE TABLE ${name} (
  id TEXT PRIMARY KEY,
  space_id TEXT NOT NULL REFERENCES spaces(id),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  project_id TEXT REFERENCES projects(id),
  type_id TEXT NOT NULL REFERENCES work_item_types(id),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  body TEXT NOT NULL DEFAULT '',
  fields_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(fields_json) AND json_type(fields_json) = 'object'),
  status TEXT NOT NULL CHECK (status IN ('todo', 'doing', 'verify', 'done')),
  resolution_id TEXT REFERENCES resolutions(id),
  duplicate_of TEXT REFERENCES work_items(id),
  severity INTEGER CHECK (severity IS NULL OR severity BETWEEN 1 AND 4),
  priority INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 4),
  executor TEXT NOT NULL DEFAULT 'me' REFERENCES executors(id),
  done_when TEXT NOT NULL DEFAULT '',
  waiting_reason TEXT CHECK (waiting_reason IS NULL OR length(waiting_reason) > 0),
  root_cause TEXT CHECK (root_cause IS NULL OR length(root_cause) > 0),
  someday INTEGER NOT NULL DEFAULT 0 CHECK (someday IN (0, 1)),
  cycle_id TEXT REFERENCES cycles(id),
  planned_date TEXT CHECK (planned_date IS NULL OR planned_date ${DATE}),
  due_at INTEGER CHECK (due_at IS NULL OR due_at >= 0),
  carry_count INTEGER NOT NULL DEFAULT 0 CHECK (carry_count >= 0),
  round INTEGER NOT NULL DEFAULT 1 CHECK (round >= 1),
  last_touched_at INTEGER NOT NULL,
  source_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(source_json) AND json_type(source_json) = 'object'),
  idempotency_key TEXT,
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  started_at INTEGER CHECK (started_at IS NULL OR started_at >= 0),
  completed_at INTEGER,
  deleted_at INTEGER,
  CHECK ((status = 'done') = (resolution_id IS NOT NULL)),
  CHECK ((status = 'done') = (completed_at IS NOT NULL)),
  CHECK ((resolution_id IS 'duplicate') = (duplicate_of IS NOT NULL)),
  CHECK (duplicate_of IS NULL OR duplicate_of <> id),
  CHECK (someday = 0 OR (cycle_id IS NULL AND planned_date IS NULL))
);
`

export const WORK_ITEM_INDEXES = String.raw`
CREATE UNIQUE INDEX work_items_number ON work_items(space_id, seq);
CREATE UNIQUE INDEX work_items_idempotency ON work_items(created_by, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX work_items_status ON work_items(status, updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX work_items_cycle ON work_items(cycle_id, status) WHERE cycle_id IS NOT NULL;
CREATE INDEX work_items_planned ON work_items(planned_date) WHERE planned_date IS NOT NULL;
CREATE INDEX work_items_project ON work_items(project_id) WHERE project_id IS NOT NULL;
`

export const SCHEMA = String.raw`
CREATE TABLE spaces (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE CHECK (length(key) BETWEEN 2 AND 10 AND key GLOB '[A-Z]*' AND key NOT GLOB '*[^A-Z0-9]*'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  brief TEXT NOT NULL DEFAULT '',
  next_seq INTEGER NOT NULL DEFAULT 1 CHECK (next_seq >= 1),
  archived_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  space_id TEXT NOT NULL REFERENCES spaces(id),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  outcome TEXT NOT NULL DEFAULT '',
  done_when_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(done_when_json) AND json_type(done_when_json) = 'array'),
  status TEXT NOT NULL CHECK (status IN ('planned', 'active', 'paused', 'done', 'dropped')),
  target_date TEXT CHECK (target_date IS NULL OR target_date ${DATE}),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX projects_space ON projects(space_id, status);

CREATE TABLE work_item_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  base TEXT NOT NULL CHECK (base IN ('normal', 'issue')),
  builtin INTEGER NOT NULL CHECK (builtin IN (0, 1)),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  require_verification INTEGER NOT NULL CHECK (require_verification IN (0, 1)),
  fields_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(fields_json) AND json_type(fields_json) = 'array'),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (base = 'normal' OR require_verification = 1),
  CHECK (builtin = 0 OR enabled = 1)
);
CREATE UNIQUE INDEX work_item_types_name ON work_item_types(name COLLATE NOCASE);

${resolutionsTable('resolutions')}
${EXECUTORS}
CREATE TABLE cycles (
  id TEXT PRIMARY KEY,
  number INTEGER NOT NULL UNIQUE CHECK (number >= 1),
  start_date TEXT NOT NULL CHECK (start_date ${DATE}),
  end_date TEXT NOT NULL CHECK (end_date ${DATE}),
  goal TEXT,
  snapshot_json TEXT CHECK (snapshot_json IS NULL OR (json_valid(snapshot_json) AND json_type(snapshot_json) = 'object')),
  closed_at INTEGER,
  reviewed_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (start_date <= end_date),
  CHECK ((closed_at IS NULL) = (snapshot_json IS NULL)),
  CHECK (reviewed_at IS NULL OR closed_at IS NOT NULL)
);
CREATE UNIQUE INDEX cycles_single_open ON cycles((closed_at IS NULL)) WHERE closed_at IS NULL;

${workItemsTable('work_items')}
${WORK_ITEM_INDEXES}
CREATE TABLE work_item_aliases (
  key TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES work_items(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX work_item_aliases_item ON work_item_aliases(item_id);

CREATE TABLE checklist_items (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES work_items(id),
  position INTEGER NOT NULL CHECK (position >= 0),
  text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 500),
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  done_at INTEGER,
  created_at INTEGER NOT NULL,
  CHECK ((done = 1) = (done_at IS NOT NULL))
);
CREATE INDEX checklist_items_item ON checklist_items(item_id, position);

CREATE TABLE dependencies (
  item_id TEXT NOT NULL REFERENCES work_items(id),
  depends_on_id TEXT NOT NULL REFERENCES work_items(id),
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (item_id, depends_on_id),
  CHECK (item_id <> depends_on_id)
);
CREATE INDEX dependencies_target ON dependencies(depends_on_id);

CREATE TABLE verifications (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES work_items(id),
  round INTEGER NOT NULL CHECK (round >= 1),
  method TEXT NOT NULL CHECK (method IN ('auto', 'device', 'review', 'ai_claim')),
  verifier_kind TEXT NOT NULL CHECK (verifier_kind IN ('user', 'agent')),
  verifier_ref TEXT NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('pass', 'fail')),
  evidence TEXT NOT NULL DEFAULT '',
  version_ref TEXT,
  created_at INTEGER NOT NULL,
  CHECK (method <> 'ai_claim' OR verifier_kind = 'agent'),
  CHECK (method <> 'auto' OR verifier_kind = 'user' OR length(evidence) > 0)
);
CREATE INDEX verifications_item ON verifications(item_id, round);
CREATE TRIGGER verifications_append_only_update BEFORE UPDATE ON verifications BEGIN SELECT RAISE(ABORT, '验证记录只能追加'); END;
CREATE TRIGGER verifications_append_only_delete BEFORE DELETE ON verifications BEGIN SELECT RAISE(ABORT, '验证记录只能追加'); END;

CREATE TABLE occurrences (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES work_items(id),
  occurred_at INTEGER NOT NULL,
  note TEXT NOT NULL CHECK (length(note) > 0),
  evidence TEXT,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX occurrences_item ON occurrences(item_id, occurred_at);
CREATE TRIGGER occurrences_append_only_update BEFORE UPDATE ON occurrences BEGIN SELECT RAISE(ABORT, '发生记录只能追加'); END;
CREATE TRIGGER occurrences_append_only_delete BEFORE DELETE ON occurrences BEGIN SELECT RAISE(ABORT, '发生记录只能追加'); END;

CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(label) BETWEEN 1 AND 40),
  archived_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE item_tags (
  item_id TEXT NOT NULL REFERENCES work_items(id),
  tag_id TEXT NOT NULL REFERENCES tags(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (item_id, tag_id)
);
CREATE INDEX item_tags_tag ON item_tags(tag_id);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL CHECK (json_valid(value_json)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at INTEGER NOT NULL
);

${CYCLE_DRAFTS}
CREATE TABLE plan_drafts (
  id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json) AND json_type(payload_json) = 'object'),
  preview TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'committed', 'cancelled')),
  proposed_by TEXT NOT NULL,
  proposed_turn TEXT,
  result_json TEXT CHECK (result_json IS NULL OR json_valid(result_json)),
  expires_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  decided_at INTEGER,
  CHECK ((status = 'committed') = (result_json IS NOT NULL)),
  CHECK ((status = 'pending') = (decided_at IS NULL))
);

CREATE TABLE daily_overviews (
  date TEXT NOT NULL CHECK (date ${DATE}),
  kind TEXT NOT NULL CHECK (kind IN ('motto', 'advice')),
  version INTEGER NOT NULL CHECK (version >= 1),
  status TEXT NOT NULL CHECK (status IN ('generating', 'ready', 'failed')),
  payload_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(payload_json)),
  prompt_version TEXT NOT NULL,
  model TEXT,
  generated_at INTEGER,
  error TEXT,
  generation_id TEXT,
  generation_started_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (date, kind)
);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  record_kind TEXT NOT NULL,
  record_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('human', 'assistant', 'system')),
  actor_ref TEXT NOT NULL,
  quote TEXT,
  source_json TEXT NOT NULL CHECK (json_valid(source_json)),
  before_json TEXT CHECK (before_json IS NULL OR json_valid(before_json)),
  after_json TEXT CHECK (after_json IS NULL OR json_valid(after_json)),
  created_at INTEGER NOT NULL
);
CREATE INDEX audit_record ON audit_events(record_kind, record_id, created_at DESC);
CREATE TRIGGER audit_events_append_only_update BEFORE UPDATE ON audit_events BEGIN SELECT RAISE(ABORT, '审计记录只能追加'); END;
CREATE TRIGGER audit_events_append_only_delete BEFORE DELETE ON audit_events BEGIN SELECT RAISE(ABORT, '审计记录只能追加'); END;

CREATE TABLE change_events (
  cursor INTEGER PRIMARY KEY AUTOINCREMENT,
  record_kind TEXT NOT NULL,
  record_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE VIRTUAL TABLE work_item_search USING fts5(
  item_id UNINDEXED,
  keys,
  title,
  body,
  tags,
  tokenize = 'unicode61'
);
`

export const BUILTIN_TYPES = [
  { id: 'task', name: '任务', base: 'normal', requireVerification: false },
  { id: 'issue', name: '缺陷', base: 'issue', requireVerification: true },
]

export const HUMAN_EXECUTOR = 'me'

// 「我」and DSH (the main session) are fixed; the rest are where work usually
// runs today and can be renamed or archived like any custom executor.
export const SEEDED_EXECUTORS = [
  { id: HUMAN_EXECUTOR, label: '我', builtin: true },
  { id: 'dsh', label: 'DSH', builtin: true },
  { id: 'external', label: '外部 Agent', builtin: false },
  { id: 'codex', label: 'Codex', builtin: false },
  { id: 'claude-code', label: 'Claude Code', builtin: false },
  { id: 'grokbot', label: 'GrokBot', builtin: false },
]

// Lifecycle rules key on these ids, so they never change.
export const BUILTIN_RESOLUTIONS = [
  { id: 'done', label: '完成', outcome: 'achieved', appliesTo: 'normal' },
  { id: 'fixed', label: '已修复', outcome: 'achieved', appliesTo: 'issue' },
  { id: 'wont_do', label: '不做', outcome: 'not_achieved', appliesTo: 'work' },
  { id: 'duplicate', label: '重复', outcome: 'not_achieved', appliesTo: 'any' },
]
