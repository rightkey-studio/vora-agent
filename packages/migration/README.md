# Vora Agent User Data Migration Engine (`vora/packages/migration`)

Framework-agnostic, crash-safe migration engine moving Vora Agent 0.1.7 / 0.1.8 user data (`U`, `H`, `P`) to the Independent Client layout. Usable from both Electron startup and offline CLI recovery.

## State Machine

```text
preflight -> locked -> snapshot -> staged-convert -> verified -> cutover -> committed
                                                                      \-> rolled-back
```

Progress is persisted atomically in `<stateDir>/migration-journal.json`. A crash at any step resumes safely on the next run; re-running after `committed` is idempotent with zero duplicate objects.

## Modules

| Module | Responsibility |
| --- | --- |
| `lock.mjs` | Exclusive lockfile (`migration.lock`), active Host detection, pending `U/plugin-operations` & `H/vora-updates` guard, Windows retryable FS helpers. |
| `inventory.mjs` | Static inspection of `U`, `H`, `P`: `>= 2.2x` disk-space preflight, static profile scan (never executes `!!js` or scripts), `extension-policy.mjs` checks on user extensions, SQLite `PRAGMA integrity_check` + `foreign_key_check`, JSON syntax check, `P/inspiration` + `P/content` conflict halt. |
| `snapshot.mjs` | Consistent backup with SQLite WAL checkpoint (`PRAGMA wal_checkpoint(TRUNCATE)`), preserved `0o600` secret modes, full SHA-256 manifest, and external path registration without copying unauthorized directories. |
| `convert.mjs` | Staged copy conversion (never mutates live dirs in-place): `U` settings/keybindings/background-close/locale-cache, `H/profiles/vora-desktop` migration (preserving custom profiles & credentials), `P` plugin stores + content ledger validation, and allowlisted browser preference import. |
| `verify.mjs` | Post-convert SHA-256 verification, SQLite PRAGMAs + row-count parity, `task <-> session <-> partner <-> route` referential integrity, and zero duplicate objects. |
| `rollback.mjs` | Stops new Host, detects post-cutover writes, exports delta to `<backup>/delta-<ts>/` and requires explicit confirmation before overwriting new writes, or restores snapshot atomically when clean. |
| `index.mjs` | State-machine orchestrator and CLI entrypoint (`inspect`, `migrate`, `verify`, `rollback`). |

## CLI Usage

```sh
node vora/packages/migration/index.mjs inspect  --user-data <U> --home <H> --plugins <P>
node vora/packages/migration/index.mjs migrate  --user-data <U> --home <H> --plugins <P> --runtime <runtime>
node vora/packages/migration/index.mjs verify   --user-data <U> --home <H> --plugins <P>
node vora/packages/migration/index.mjs rollback --user-data <U> --home <H> --plugins <P> [--confirm-delta]
```

## Testing

```sh
node --test vora/packages/migration/migration.test.mjs
node vora/independent/tests/migration-smoke.mjs "/path/to/Vora Agent.app/Contents/Resources/runtime"
```
