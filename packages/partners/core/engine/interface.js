// The engine contract the partner system depends on. A partner never talks to
// DSH or Codex directly: the conductor drives an Engine through these shapes,
// and each engine translates its native events into them. Nothing here names a
// type of any one engine.
//
// Besides the partner's identity (PartnerPrompt), every engine gives the model
// the current time on each model request: dates the partner writes for
// "today" or "tomorrow" depend on it. The clock reads in the time zone of the
// turn's input when the input carries one; a turn without one (an input
// another plugin hands the engine directly) gets the host's zone and is told to ask.

/**
 * What an engine can do; the conductor and the interface read this instead of guessing.
 * @typedef {object} EngineCapabilities
 * @property {boolean} steer - accepts input into the running turn.
 * @property {boolean} imageInput - accepts images in a turn.
 * @property {boolean} nativeCompaction - compacts its own context.
 * @property {boolean} nativeSubagents - can run sub-agents itself.
 * @property {boolean} mcp - can mount MCP servers.
 * @property {boolean} plan - has a plan mode (`EngineRoute.plan`).
 */

/**
 * Where a session runs: the engine plus the engine-specific work mode and model.
 * @typedef {object} EngineRoute
 * @property {string} engine - engine id, e.g. `dsh`.
 * @property {string} [preset] - work mode inside the engine.
 * @property {string} [provider]
 * @property {string} [model]
 * @property {string} [reasoningEffort]
 * @property {string} [permission] - how far the session acts without asking (permissions.js); unset is `ask`.
 * @property {boolean} [plan] - plan mode (plan.js), read when a turn opens: the turn reads and asks, changes nothing
 *   whatever `permission` says, and answers with a `plan` message, after which it ends; the user may instead ask for changes to it. `false` says it was on
 *   before, for an engine whose sessions keep it. Only with the `plan` capability.
 */

/**
 * A partner tool, described once and mounted by every engine in its own way.
 * `execute` is bound to one partner when the session is composed; arguments
 * never choose whose data the tool touches.
 * @typedef {object} PartnerTool
 * @property {string} name
 * @property {string} description
 * @property {object} parameters - JSON Schema of the arguments (object, properties, required, enum).
 * @property {object} output - JSON Schema of the result.
 * @property {boolean} [mcp] - the result is an MCP one (`{ content, isError }`), whose blocks reach the model as they are.
 * @property {(args: object, call: ToolCall) => Promise<object>} execute
 */

/**
 * One call of a partner tool, as the engine that runs it describes it.
 * `turn` reads the turn the call runs in when the tool needs it, and throws
 * `EngineError('no-turn')` when the call is not part of the session's running turn.
 * @typedef {object} ToolCall
 * @property {AbortSignal} signal
 * @property {string} callId - the engine's id of this call.
 * @property {() => EngineTurn} turn
 */

/**
 * The running turn of a session and the inputs that went into it, in order:
 * the one that opened it and those steered in. `grants` says what an input
 * lets a tool do on the user's behalf: the user's own words grant both; a
 * task another plugin handed in grants what that plugin verified for it; what
 * another partner said grants nothing, whatever it says.
 * @typedef {object} TurnInput
 * @property {string} text
 * @property {{ userTask: boolean, todo: boolean }} grants
 * @property {{ kind: 'user' } | { kind: 'partner', id: string, name: string } | { kind: 'host' }} [source] - whose words, where it need not be the user.
 *
 * @typedef {object} EngineTurn
 * @property {string} id - stable for the turn.
 * @property {TurnInput[]} inputs
 */

/**
 * The model-facing identity of a partner, read fresh for every model request. A task of no partner's has at most
 * `memory`, then the user's profile alone, and `project`.
 * @typedef {object} PartnerPrompt
 * @property {string} persona - identity framing plus SOUL.md (and system_prompt.md).
 * @property {string} memory - memory rules, the user's profile and the MEMORY.md index.
 * @property {string} mainRules - the task rules of the user's main assistant (task handling, record destinations) in her main chat, then the Apps the partner has on.
 */

/**
 * A skill bundle a partner session may use: one of its own, as its home
 * holds it, or one a product plugin ships.
 * @typedef {object} PartnerSkill
 * @property {string} name - kebab-case.
 * @property {string} description
 * @property {string} path - the skill file.
 * @property {string} content - the instructions, without frontmatter.
 */

/**
 * The skills a partner session may use, read before every model request: the
 * skills it brings beyond the engine's shared ones (its own enabled skills,
 * and those of the Apps it has on), and the
 * names of the engine's shared skills it switched off.
 * @typedef {object} PartnerSkillSet
 * @property {PartnerSkill[]} enabled
 * @property {string[]} disabled
 */

/**
 * Everything an engine needs to run one product session of one partner.
 * `route` is the route the session is composed with; `currentRoute` is read
 * before every model request, so a model chosen later answers the next
 * request. A different work mode needs a new native session.
 * @typedef {object} EngineSessionSpec
 * @property {string | null} partnerId - null for a task the user gave to no partner.
 * @property {string | null} projectId - the project a task works in; its own instruction files (AGENTS.md) then apply to a partner too.
 * @property {string} sessionId - product session ID; never changes.
 * @property {string} title
 * @property {string} workingDir
 * @property {() => string[]} writableRoots - the folders beyond the working directory it may write in; read when the
 *   session is composed and again after `refresh`.
 * @property {string} filesDir - where the files a message brings are written for the engine to read.
 * @property {EngineRoute} route
 * @property {() => EngineRoute} currentRoute
 * @property {() => PartnerPrompt} prompt
 * @property {(() => PartnerTool[]) | null} tools - read when the session is composed and again after `refresh`;
 *   null when the session has no host tools (no partner), so nothing is mounted.
 * @property {() => PartnerSkillSet} skills
 * @property {boolean} [chatOnly] - the session only talks (quick.js): of the engine's own abilities it gets none that
 *   reads files, runs, browses or changes anything, whatever the user allows elsewhere; `tools` is all it can use. It is
 *   never resumed, so the engine need not keep it.
 * @property {(event: EngineEvent) => void} onEvent
 */

/**
 * An image in a turn, as bytes; engines without `imageInput` never receive one.
 * @typedef {object} EngineImage
 * @property {'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'} mediaType
 * @property {string} data - base64 bytes.
 * @property {string} [name]
 */

/**
 * One user turn handed to an engine. `text` is what the model reads (a quoted
 * message already folded in); `staged` holds what `stageImages` and
 * `stageFiles` returned for the turn's attachments. The timeline keeps the
 * user's own words.
 * @typedef {object} EngineInput
 * @property {string} clientId - stable identity of the input across retries.
 * @property {string} text
 * @property {TurnInput[]} [inputs] - whose words the input brings, when they are not all the user's own; what `text` says beyond them is
 *   the host's. An engine hands them to the turn's tools as they are (EngineTurn.inputs).
 * @property {{ images: unknown[], files: unknown[] }} [staged]
 * @property {string} [timeZone] - canonical IANA zone (or UTC) of the device the input was written on.
 */

/**
 * A question the partner asks the user, in the partner system's own shape;
 * each engine translates its native question format into this one.
 * @typedef {object} InteractionQuestion
 * @property {string} id
 * @property {string} question
 * @property {string} [header] - a short label for the question.
 * @property {string} [detail]
 * @property {{ label: string, description?: string, preview?: string }[]} options - may be empty: then only a written answer
 *   fits. A label is what the engine knows the choice by: an answer repeats it as it is. `preview` is an example in
 *   monospaced text, lines and all.
 * @property {boolean} multiSelect
 */

/**
 * The answer to a pending interaction. A question answer carries one item per
 * question: the chosen option labels and, optionally, the user's own words. One
 * with neither was skipped, and the engine tells the model so.
 * @typedef {{ decision: 'allow' | 'reject' } | { answers: { id: string, selected: string[], custom?: string }[] }} InteractionAnswer
 */

/**
 * Events an engine reports. Durable ones become timeline rows; `delta` and
 * `status` are live only. A message's `content.images` are images the engine
 * produced, each `{ data }` (base64) or `{ path }` (a file on this computer);
 * the conductor stores them with the partner and the row keeps references.
 * A `tool_result` with `content.stopped` is of a call the user's stop cut off.
 * What a sub-agent does is a `thinking`, `tool_use` or `tool_result` row whose
 * `content.agent` is the `toolUseId` of the `subagent` call that sent it off.
 * A `plan` has the whole plan in Markdown as `content.text`; the conductor adds the rest (plan.js).
 * `usage` is what one request to the model took: `input` tokens sent, `cached` of them the provider still had, `output` written, and `used` in the window
 * after it; an engine that only knows how full the session is gives `used` and `window` alone.
 * `limited` says the provider refused for its rate limit and the engine tries again by itself, `resumed` that it got through: an engine that
 * cannot tell reports neither. `compacting` says that the engine sums up the older history by itself in the middle of a turn, for one that can tell when. A turn that fails of the limit ends as an error.
 * @typedef {(
 *   { type: 'usage', used: number, window?: number | null, input?: number, cached?: number, output?: number } |
 *   { type: 'message', clientId: string, role: 'user' | 'assistant' | 'plan' | 'thinking' | 'tool_use' | 'tool_result' | 'error' | 'notice', content: object, toolUseId?: string, model?: string, source?: string } |
 *   { type: 'delta', block: 'text' | 'reasoning', text: string } |
 *   { type: 'interaction', interaction: { id: string, kind: 'approval', toolName: string, reason?: string, aim?: string, toolUseId?: string, confirm?: 'clear' } | { id: string, kind: 'question', questions: InteractionQuestion[] } } |
 *   { type: 'interaction-settled', id: string, kind: 'approval' | 'question', outcome: string, answer?: object } |
 *   { type: 'steered', clientId: string } |
 *   { type: 'turn-end', outcome: 'completed' | 'interrupted' | 'error' | 'rejected', error?: { code: string, message: string }, fault?: 'context-overflow' | 'compaction-failed' | 'native-session-recovery' } |
 *   { type: 'status', running: boolean } |
 *   { type: 'limited', retryAfterMs?: number } |
 *   { type: 'resumed' } |
 *   { type: 'compacting', running: boolean }
 * )} EngineEvent
 */

/**
 * What the model read for one input, from the engine's own record of the session: everything in the model's history up to
 * its first output after the input, compactions applied, in the order the model read it, then what the rest of that turn added.
 * `kind` is one the client names (apps/client/context/parts.mjs); `mixed` marks a text that may hold parts Vora wrote. What the engine
 * cannot show (reasoning kept encrypted, a prompt it does not record) is left out.
 * @typedef {object} EngineContext
 * @property {{ section: 'before' | 'now' | 'after', kind: string, name?: string, text: string, mixed?: boolean }[]} entries -
 *   `now` came with the input, `before` was in the history, `after` joined later in the turn.
 * @property {string | null} model
 * @property {number | null} inputTokens - what the engine counted for that first request.
 */

/**
 * The input a context is asked for.
 * @typedef {object} ContextInput
 * @property {string} clientId - what the engine was given as the input's id.
 * @property {string} text - the user's words, for an engine that keeps no such id.
 * @property {number} at - when the input went, in milliseconds.
 */

/**
 * A live engine session. Methods throw `EngineError` with a stable code.
 * @typedef {object} EngineHandle
 * @property {string} id - the engine's native session ID.
 * @property {boolean} running
 * @property {{ used: number, window: number } | null} [contextUse] - how many tokens of the model's window the session fills, once the engine said so.
 * @property {(images: EngineImage[]) => Promise<unknown[]>} stageImages - prepares a turn's images (only with `imageInput`); throws `invalid-image` when the engine refuses one, before anything is sent.
 * @property {(files: { data: Buffer, name?: string }[]) => Promise<unknown[]>} [stageFiles] - prepares a turn's other files byte for byte, for the model to read with its tools; an engine without it cannot take files.
 * @property {(input: EngineInput) => void} send - starts a turn; only while idle.
 * @property {(context: string) => void} prime - queues model-facing context (a handoff) for the next turn, whoever opens it; priming the same context again is ignored.
 * @property {(input: EngineInput) => Promise<void>} steer - hands an input to the running turn, which reads it before its
 *   next model request; resolves once the engine holds it, throws `EngineError('steer-refused')` in words for the user when it
 *   does not. A `steered` event says the model reads it. An input not reported by the turn's end was not read, and the engine
 *   has let go of it: it may be handed over again.
 * @property {() => void} interrupt - stops the running turn (or a compaction in progress); pending interactions end as `cancelled`.
 * @property {() => Promise<{ compacted: boolean }>} [compact] - with `nativeCompaction`: the engine summarizes the older history of this native session in place, between turns; `compacted` is false when there was nothing to compact.
 * @property {(interactionId: string, answer: InteractionAnswer) => void} respond
 * @property {() => Promise<void>} whenIdle
 * @property {() => void} refresh - the session's skills, tools or writable folders changed; the next model request reads them again.
 * @property {() => void | boolean | Promise<boolean>} [routeChanged] - the partner chose another model, effort or permission mode; an engine that does not read `currentRoute` per request takes it now, so the next request uses it. `false` (never a rejection) says the running turn keeps the permission mode it had and the next turn takes the new one.
 * @property {() => Promise<{ name: string, description: string }[]>} nativeTools - the tools the engine itself gives
 *   the session, beside the partner's and the products' (`spec.tools`), as far as the engine can tell.
 * @property {() => Promise<void>} close - ends pending interactions as `cancelled`, then stops the session; every step runs even when one fails, and the native record stays.
 */

/**
 * The models an engine can route to right now, grouped by the source that
 * serves them. Advisory: it says what can be offered, not that a request will
 * succeed. `fallback` is what a route naming no model uses, or `null` when
 * the engine has no usable default now.
 * @typedef {object} EngineCatalog
 * @property {{ id: string, name: string, models: { id: string, name: string, description?: string }[] }[]} sources
 * @property {{ provider: string, model: string }} [small] - the listed model quick enough to talk with, when the engine
 *   picks it from its list; `auxiliaryDefault` stands in for one that does not.
 * @property {{ provider: string, model: string } | null} fallback
 * @property {{ id: string, name: string, message: string, code?: 'missing' | 'signed-out' | 'unavailable', action?: string }[]} failures - sources
 *   that offer nothing now, in words for the user; `code` says why when the engine can tell
 *   (its program is missing, nobody is signed in, it did not answer), and `action` what the
 *   user can do about it on this computer, when there is something.
 */

/**
 * What one model offers beyond its name.
 * @typedef {object} EngineModelDetails
 * @property {{ id: string, name: string, description?: string }[]} efforts - reasoning efforts, empty when the model has none.
 * @property {string} [defaultEffort]
 */

/**
 * A way an engine can work (tools, prompt sections and skills it composes).
 * @typedef {object} EngineWorkMode
 * @property {string} id
 * @property {string} name
 * @property {string} [description]
 */

/**
 * @typedef {object} Engine
 * @property {string} id
 * @property {EngineCapabilities} capabilities
 * @property {(spec: EngineSessionSpec) => Promise<EngineHandle>} start - a new native session.
 * @property {(spec: EngineSessionSpec, nativeId: string) => Promise<EngineHandle>} resume - throws `native-missing` when the native session is gone, and `thread-in-use` while another program holds it.
 * @property {(nativeId: string) => Promise<string | null>} [record] - the file with the native session's full record, for an engine whose sessions other programs can hold.
 * @property {(nativeId: string, input: ContextInput) => Promise<EngineContext | null>} [readContext] - what the model read for
 *   `input`; null when the record does not have it. An engine without it does not say, and the view shows Vora's own part.
 * @property {(nativeId: string) => Promise<Map<string, import('./usage-log.js').MessageUsage>>} [readUsage] - what each input of a native session took, by the
 *   input's id, for messages from before Vora kept count; an engine whose record does not say has none.
 * @property {() => Promise<EngineCatalog>} catalog
 * @property {(route: EngineRoute) => Promise<EngineModelDetails>} describeModel
 * @property {() => Promise<EngineWorkMode[]>} workModes
 * @property {() => Promise<string[]>} permissionModes - the permission modes (permissions.js) the engine can run a session with now; always with `ask`.
 * @property {(options: { workingDir: string, route: EngineRoute }) => Promise<{ name: string, description: string, userInvocable: boolean, path?: string }[]>} sharedSkills - skills a session on `route` sees unless the partner switches them off; `userInvocable` says whether a `/name` in the user's input loads it.
 * @property {{ provider: string, model: string } | null} auxiliaryDefault - the quick model of a partner that chose none.
 * @property {(model: { provider: string, model: string }) => Promise<void>} [setDefaultModel] - the model of a route that names none, from now on; an engine without it reads the user's choice itself.
 * @property {(request: { route: EngineRoute, system: string, prompt: string, maxTokens: number, signal: AbortSignal, onLimited?: (retryAfterMs?: number) => void }) => Promise<string>} completeText - one reply to `prompt` on `route`'s model, with reasoning off where the model allows it, no tools and no session; throws `EngineError('empty-response')` when the model says nothing. `onLimited`: as the `limited` event.
 */

export const CAPABILITY_KEYS = Object.freeze(['steer', 'imageInput', 'nativeCompaction', 'nativeSubagents', 'mcp', 'plan'])
const ENGINE_METHODS = Object.freeze(['start', 'resume', 'catalog', 'describeModel', 'workModes', 'permissionModes', 'sharedSkills', 'completeText'])

export class EngineError extends Error {
  constructor(code, message, options) {
    super(message, options)
    this.name = 'EngineError'
    this.code = code
  }
}

export function assertEngine(engine) {
  if (!engine || typeof engine.id !== 'string' || !engine.id) throw new TypeError('engine must have an id')
  for (const method of ENGINE_METHODS) if (typeof engine[method] !== 'function') throw new TypeError(`engine ${engine.id} lacks ${method}()`)
  const capabilities = engine.capabilities ?? {}
  for (const key of CAPABILITY_KEYS) if (typeof capabilities[key] !== 'boolean') throw new TypeError(`engine ${engine.id} must declare capability ${key}`)
  return engine
}
