---
name: dsh-plugin-development
description: Develop, diagnose, test, and maintain DSH Web plugins in this repository, including Cordis host/client lifecycle, UI slots, session surfaces, attachments, tools, and recurring bug knowledge.
---

# DSH Plugin Development

Use this skill for every DSH plugin task in this repository, whether the request names it or not.

## Load the relevant project knowledge

Read [the documentation index](../../../docs/Knowledge/README.md) first, then load only what the task needs:

- Product/system positioning, responsibility layers, data ownership, or planning: read [system-architecture.md](../../../docs/Knowledge/architecture/system-architecture.md), the sole source for those decisions, and [conventions.md](../../../docs/Knowledge/standards/conventions.md) for engineering rules. Use independent usability, responsibilities and data ownership to assess product boundaries; follow explicitly decided targets without treating a planned split as implemented. Independent plugins do not imply independent Agents; do not infer additional splits or priorities from examples.
- Architecture, lifecycle, slots, session surfaces, or attachments: read `architecture.md`.
- Implementation, debugging, or testing: read `development-playbook.md`.
- A failure or regression: read `troubleshooting.md` and search `knowledge-base.md` for the symptom.
- Runtime/API uncertainty or a DSH upgrade: read `official-sources.md` and verify against the installed version before relying on memory.

Treat the installed DSH documentation, types, implementation, composed profile, and observed runtime as evidence in that order of relevance. Project knowledge records verified conclusions; it does not override a newer runtime contract.

## Documentation and standards tasks

Compare the worktree baseline with the active checkout before editing shared documents; preserve concurrent changes and deliver a patch relative to the reviewed baseline when they differ. Keep system decisions in the system architecture, implementation contracts in the technical or plugin documents, entry points in README files, and workflow in this skill. Do not duplicate the architecture here.

Distinguish design constraints, code-verified implementation, and future direction. Persisted chat history is not proof of a complete long-term memory workflow; Host tool registration is not proof of access or real-device acceptance in every Session. Verify current claims against relevant source without requiring a running service. Check Markdown links, Mermaid syntax, terminology, version scope and stale claims. For documentation-only work, skip runtime setup and device operations; run code checks only if the change affects their inputs. Perform the learning audit below, but do not turn product decisions or code-obvious facts into knowledge-base entries.

## Work from the data flow

For implementation and runtime diagnosis:

1. Establish the active DSH version, profile, package link, and relevant Host/Client boundary.
2. Trace the complete state path: user event → client state/RPC → host state → session/inbox → model surface/tool → transcript UI.
3. Separate facts that are easy to conflate: presentation state versus model input, transcript events versus `session.surface`, temporary browser URLs versus persistent attachment refs, registration presence versus the active single-slot winner.
4. Reproduce the failure at its real boundary and preserve the exact error. Inspect official types/source when a public README is insufficient.
5. Fix the root contract violation and keep Cordis effects disposable. Do not patch generated profile files or depend on loader order.
6. Verify normal, failure, disable/re-enable, refresh, and recovery paths in proportion to the change. For UI or cross-boundary behavior, use DSH Web end-to-end evidence rather than static assertions alone.

## Mandatory learning audit

Before completing every DSH plugin task, decide whether the work produced reusable knowledge. Update [knowledge-base.md](../../../docs/Knowledge/development/knowledge-base.md) in the same task when at least one of these is newly verified:

- a non-obvious DSH API or lifecycle invariant;
- a recurring symptom with a proven root cause;
- a failed approach whose failure mechanism is understood;
- a regression oracle or diagnostic that would shorten a future investigation;
- version drift that changes an existing rule.

Update an existing entry instead of appending a near-duplicate. Record the symptom, root cause, durable rule, verification, evidence source, and applicable DSH version. If the finding changes architecture or the test workflow, update the corresponding document too.

Do not record guesses, one-off session identifiers, secrets, local credentials, temporary file paths, raw screenshots, or facts already obvious from the code. If no new durable fact was learned, leave the knowledge base unchanged.

Review the current task's diagnostic results, acceptance reports, and failed attempts autonomously before finishing. Distill verified, reusable lessons into the responsible source document in the same task; this is an evidence-based learning step, not an automatic report archive. Keep exploratory research in `references/research/` and local artifacts in ignored `output/` or `.playwright-cli/`. Formal documentation must stand on its own without depending on those reports or historical research. Follow the [learning audit](../../../docs/Knowledge/development/development-playbook.md#学习审计); if there is no new reusable knowledge, do not create an entry.
