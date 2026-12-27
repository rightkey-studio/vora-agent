// What the group coordinator needs from the rest of the partner system. It
// knows no engine and no session: the partners' quick models, the model that
// judges, the sessions work is done in and who is at work reach it through
// these four ports. Every method may be called for several groups at once.

/**
 * One message as something for a partner to act on. `source` and `grants` are the host's, never a model's: only the
 * user's own words let a tool delete, change settings or do anything else that needs the user to say so. `text` alone
 * must not reach an engine as the user's input; `context.js` writes it with its source.
 * @typedef {object} SourcedInput
 * @property {string} messageId
 * @property {{ kind: 'user' } | { kind: 'partner', id: string, name: string }} source
 * @property {{ userTask: boolean, todo: boolean }} grants - as `EngineTurn.inputs` has them (engine/interface.js).
 * @property {string} text - word for word.
 * @property {object[]} images - references into the group's attachments (GroupStore.attachments).
 * @property {object[]} files - the same, or `{ path, name }` for a file on this computer that a partner names.
 */

/**
 * @typedef {object} SpeakRequest
 * @property {'answer' | 'report' | 'waiting'} kind - to answer `inputs`; to tell the group how `work` ended; to tell it whom `work` waits for.
 * @property {string} groupId
 * @property {string} partnerId
 * @property {import('./store.js').Group} group
 * @property {import('./store.js').GroupMessage[]} messages - the latest of the timeline, the ones to answer included, oldest first; `seq` tells which a kept session has read.
 * @property {SourcedInput[]} inputs - with `answer`, what it answers, oldest first; they are answered together.
 * @property {object | null} work - with `report` and `waiting`: the work (GroupStore.getWork).
 * @property {object[]} openWork - what the partner is doing for this group.
 * @property {ReturnType<import('./store.js').GroupStore['purpose']>} [purpose] - what the group was opened for; it, `finished` and `review` come only with a group that has a goal.
 * @property {{ task: object, tasks: object[], work: object }[]} [finished] - what the partner did for it before and may go on with, numbered after `openWork`; `tasks` are all that was done in the one go, `task` the first.
 * @property {{ task: object, tasks: object[], work: object }[]} [review] - what others handed in and the partner is to look at.
 * @property {object[]} [faults] - the faults on the board nobody began on, whomever they were meant for.
 * @property {{ text: string, answered: boolean } | null} [question] - what the partner, leading, put to the user: `answered` by one of `inputs`, or still open.
 * @property {string[]} continued - ids of its work that these messages have the host take up again: the partner starts nothing for it.
 * @property {AbortSignal} signal - aborted when the user stops it, the partner leaves or the app closes.
 * @property {() => void} alive - call at any sign of the model working; without one for long enough the request counts as failed.
 * @property {(retryAfterMs?: number) => void} limited - the engine met the account's rate limit and tries again itself.
 * @property {() => void} resumed - it got through after `limited`.
 */

/**
 * What a partner wants to say. With no text and no attachment it says nothing, and `reason` is why.
 * @typedef {object} Draft
 * @property {string} text
 * @property {object[]} [images] - references into the group's attachments.
 * @property {object[]} [files] - the same, or `{ path, name }`.
 * @property {string} [reason]
 * @property {string} [quoteId] - which of the messages it answers to show above a late answer; without it the last.
 * @property {{ title: string, brief: string, projectId?: string, continues?: string, checks?: string, faults?: string[], bug?: { raisedBy: string | null }, sentBack?: boolean }} [work] - with `answer` only: work it begins once this is sent. `brief` is the partner's
 *   own account of it, and nobody's permission. `projectId` is where, for a group with several projects. `continues` names work of its own that waits, or that
 *   came back, to take up again instead. `sentBack`: it goes on because what it handed in was wrong, and not to do the next step. `checks` names the task of `review` it looks at, with those done along with it; `faults` those of the request it mends, all in one go; `bug`, for one that is not among them, who found it, null being the user.
 * @property {{ taskId: string, passed: boolean, problem: string, failed?: string[] }[]} [reviews] - what it says of the rows of `review`, each by its first task; what did not pass goes back to where it was done. `failed`: only these of its tasks did not, and the others passed.
 * @property {string} [concluded] - the lead's conclusion on the whole, for the user to look at.
 * @property {{ question: string, options: string[] }} [asks] - what the lead has the user decide; ready answers are none or two to four.
 */

/**
 * The partners' quick models, each in a session of its own per group.
 * @typedef {object} GroupVoice
 * @property {(partnerId: string) => string} account - the engine account its quick model runs on; requests are counted by it.
 * @property {(request: SpeakRequest) => Promise<Draft | null>} speak - a failure keeps the engine's code and names the `engine` (engine/failure.js): one of the
 *   account's rate limit is asked again later, one of its quota is not. Nothing it does before resolving may be visible to anybody.
 */

/**
 * The quick model that judges who answers.
 * @typedef {object} GroupJudge
 * @property {(groupId: string) => string} account
 * @property {(request: { groupId: string, system: string, prompt: string, maxTokens: number, signal: AbortSignal }) => Promise<string>} complete - as
 *   `Engine.completeText`; failures as in GroupVoice.
 */

/**
 * @typedef {object} WorkRequest
 * @property {string} workId - the same work never starts twice: a call that repeats an id yields the session it has.
 * @property {string} groupId
 * @property {string} partnerId
 * @property {string | null} projectId - a new conversation in this project; without one the work queues in the partner's own chat.
 * @property {string} title
 * @property {string} brief - what the partner itself wrote about it.
 * @property {string | null} assignedBy - the partner who asked for it; null when the user did.
 * @property {SourcedInput[]} inputs - the messages that asked for it, word for word.
 * @property {number} [returned] - it was done and came back, for the how manieth time (0: on the user's word); it goes on in `sessionId` while that is there.
 * @property {string | null} [sessionId]
 * @property {boolean} [checks] - it looks at what another partner did.
 * @property {import('../board/store.js').BoardRow[]} [faults] - the faults it mends or tries again.
 */

/**
 * How work stands, as its session knows it.
 * @typedef {{ state: 'running', done?: number | null, total?: number | null, now?: string } | { state: 'waiting', forId: string, text?: string }
 *   | { state: 'done' | 'failed' | 'stopped', text?: string, files?: object[] }} WorkStatus
 */

/**
 * The sessions work is done in. What happens in them comes back through GroupCoordinator.workProgress, workWaiting and workEnded.
 * @typedef {object} GroupWork
 * @property {(request: WorkRequest) => Promise<{ sessionId: string }>} start - resolves once the session holds the work; `sessionId` is a product session of the registry.
 * @property {(request: { workId: string, sessionId: string | null, groupId: string, partnerId: string, brief: string, inputs: SourcedInput[] }) => Promise<void>} resume -
 *   hands messages to work that waited, in the session it was done in; the same message is handed over once.
 * @property {(work: object) => Promise<WorkStatus | null>} inspect - asked after a restart; null when the session no longer works on it.
 */

/**
 * Who has their hands full, in whatever chat.
 * @typedef {object} GroupPresence
 * @property {(partnerId: string) => boolean} busy
 * @property {(listener: (partnerId: string) => void) => () => void} onIdle - told when a partner's work is over; returns how to stop being told.
 */

const PORTS = Object.freeze({ voice: ['account', 'speak'], judge: ['account', 'complete'], work: ['start', 'resume', 'inspect'], presence: ['busy', 'onIdle'] })

/** @param {{ voice: GroupVoice, judge: GroupJudge, work: GroupWork, presence: GroupPresence }} ports */
export function assertGroupPorts(ports) {
  for (const [port, methods] of Object.entries(PORTS)) for (const method of methods) if (typeof ports[port]?.[method] !== 'function') throw new TypeError(`group port ${port} lacks ${method}()`)
}
